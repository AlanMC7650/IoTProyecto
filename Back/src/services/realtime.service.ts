import { Client } from "pg";
import { Response } from "express";
import { opcionesConexion } from "../config/data-source";

// Tiempo real (servidor -> dashboards)
//
// La base de datos avisa con LISTEN/NOTIFY de PostgreSQL:
//   * nueva_lectura: registrar_lecturas guardó una lectura (cada 5 s).
//   * estado_vivo:   pulso_dispositivo, el estado instantáneo del ESP32 (cada 1 s).
// Este servicio escucha esos canales con una conexión propia y reenvía cada
// aviso a los clientes que miran ese dispositivo:
//   * WebSocket (/api/ws): el dashboard web y la app móvil. Es bidireccional,
//     así que por el mismo socket también se mandan las órdenes de la válvula.
//   * Server-Sent Events (/api/stream): se mantiene por compatibilidad.
// Además el Back publica "estado" cuando el usuario cambia la válvula o el
// límite, para que todas las pantallas abiertas lo vean en el momento.

const CANAL_LECTURA = "nueva_lectura";
const CANAL_VIVO = "estado_vivo";
// Canal propio para comprobar que la escucha sigue viva (ver revisarConexion)
const CANAL_CONTROL = "aquacontrol_control";
const REINTENTO_MS = 5000;
const LATIDO_MS = 20_000;
const REVISION_MS = 30_000;
const ESPERA_CONTROL_MS = 10_000;

export type TipoEvento = "lectura" | "vivo" | "estado";

// Un cliente conectado (pestaña del navegador, app móvil) suscrito a un dispositivo
export interface Suscriptor {
  enviar(evento: TipoEvento | "conectado", datos: Record<string, unknown>): void;
}

const suscriptores = new Map<number, Set<Suscriptor>>();
let cliente: Client | null = null;
let controlPendiente: (() => void) | null = null;

function publicar(id_dispositivo: number, evento: TipoEvento, datos: Record<string, unknown>) {
  for (const s of suscriptores.get(id_dispositivo) ?? []) {
    try {
      s.enviar(evento, datos);
    } catch (error) {
      console.error("No se pudo enviar un mensaje de tiempo real:", (error as Error).message);
    }
  }
}

async function conectar() {
  // keepAlive: el sistema operativo detecta antes una conexión muerta
  const nuevo = new Client({ ...opcionesConexion(), keepAlive: true });
  nuevo.on("notification", (mensaje) => {
    if (mensaje.channel === CANAL_CONTROL) {
      controlPendiente?.();
      return;
    }
    if (!mensaje.payload) return;
    const evento: TipoEvento | null =
      mensaje.channel === CANAL_LECTURA ? "lectura" : mensaje.channel === CANAL_VIVO ? "vivo" : null;
    if (!evento) return;
    try {
      const datos = JSON.parse(mensaje.payload) as { id_dispositivo: number };
      publicar(datos.id_dispositivo, evento, datos);
    } catch (error) {
      console.error("Aviso de tiempo real con formato inesperado:", error);
    }
  });
  nuevo.on("error", (error) => {
    console.error("Se cortó la escucha en tiempo real:", error.message);
    reconectar(nuevo);
  });
  nuevo.on("end", () => reconectar(nuevo));

  try {
    await nuevo.connect();
    await nuevo.query(`LISTEN ${CANAL_LECTURA}`);
    await nuevo.query(`LISTEN ${CANAL_VIVO}`);
    await nuevo.query(`LISTEN ${CANAL_CONTROL}`);
    cliente = nuevo;
    console.log("Escuchando tiempo real (LISTEN nueva_lectura, estado_vivo)");
  } catch (error) {
    console.error("No se pudo escuchar el tiempo real:", (error as Error).message);
    reconectar(nuevo);
  }
}

function reconectar(anterior: Client) {
  if (cliente !== anterior && cliente !== null) return;
  cliente = null;
  anterior.removeAllListeners();
  anterior.end().catch(() => undefined);
  setTimeout(conectar, REINTENTO_MS);
}

// La red o el pooler de Supabase pueden cerrar la conexión de escucha sin
// avisar: no hay evento de error, simplemente dejan de llegar los avisos y el
// dashboard ya no se actualiza solo. Cada 30 s se manda un aviso a uno mismo
// por un canal de control; si no vuelve en 10 s, se reconecta.
async function revisarConexion() {
  const actual = cliente;
  if (!actual || controlPendiente) return;

  const volvio = new Promise<boolean>((resolver) => {
    const timer = setTimeout(() => resolver(false), ESPERA_CONTROL_MS);
    controlPendiente = () => {
      clearTimeout(timer);
      resolver(true);
    };
  });

  try {
    await actual.query(`SELECT pg_notify('${CANAL_CONTROL}', '')`);
  } catch {
    // Si la consulta falla, la espera de abajo termina en false
  }
  const ok = await volvio;
  controlPendiente = null;
  if (!ok && cliente === actual) {
    console.error("La escucha en tiempo real dejó de responder: reconectando");
    reconectar(actual);
  }
}

// Suscriptor por Server-Sent Events (GET /api/stream)
function suscriptorSse(res: Response): Suscriptor {
  return {
    enviar(evento, datos) {
      res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`);
    },
  };
}
const sse = new Set<Response>();

export const RealtimeService = {
  iniciar() {
    void conectar();
    setInterval(() => void revisarConexion(), REVISION_MS).unref();
    // Comentario SSE periódico: mantiene viva la conexión a través de ngrok y proxies
    setInterval(() => {
      for (const res of sse) res.write(": latido\n\n");
    }, LATIDO_MS).unref();
  },

  agregar(id_dispositivo: number, s: Suscriptor) {
    const conjunto = suscriptores.get(id_dispositivo) ?? new Set<Suscriptor>();
    conjunto.add(s);
    suscriptores.set(id_dispositivo, conjunto);
    s.enviar("conectado", { id_dispositivo });
  },

  quitar(id_dispositivo: number, s: Suscriptor) {
    const conjunto = suscriptores.get(id_dispositivo);
    if (!conjunto) return;
    conjunto.delete(s);
    if (conjunto.size === 0) suscriptores.delete(id_dispositivo);
  },

  // El Back cambió algo (válvula, límite, fuga confirmada): avisar a todas las pantallas
  publicarEstado(id_dispositivo: number, estado: unknown) {
    publicar(id_dispositivo, "estado", { id_dispositivo, estado });
  },

  suscribirSse(id_dispositivo: number, res: Response) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const s = suscriptorSse(res);
    sse.add(res);
    this.agregar(id_dispositivo, s);
    res.on("close", () => {
      sse.delete(res);
      this.quitar(id_dispositivo, s);
    });
  },
};
