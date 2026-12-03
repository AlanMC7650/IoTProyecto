import { api } from "./api";
import type { EstadoDispositivo, EstadoVivo, ModoValvula, MensajeTiempoReal } from "../types/api";

const REINTENTO_MS = 3000;
const ESPERA_RESPUESTA_MS = 8000;

interface Opciones {
  // Lectura guardada en la base (cada 5 s): alimenta gráficas y resumen
  onLectura: (mensaje: MensajeTiempoReal) => void;
  // Estado instantáneo del ESP32 (cada ~1 s): caudal, válvula y LED en vivo
  onVivo: (vivo: EstadoVivo, estado: EstadoDispositivo) => void;
  // Alguien (esta u otra pantalla) cambió la válvula, el límite o confirmó una fuga
  onEstado: (estado: EstadoDispositivo) => void;
  // Al conectar (y al reconectar) conviene recargar para traer lo que faltó
  onConectado: () => void;
  onDesconectado: () => void;
}

export interface CanalTiempoReal {
  cerrar: () => void;
  // Manda la orden por el mismo WebSocket; resuelve con el estado nuevo
  valvula: (modo: ModoValvula) => Promise<EstadoDispositivo>;
  conectado: () => boolean;
}

function urlWebSocket(): string {
  const base = api.defaults.baseURL ?? "/api";
  const url = new URL(`${base.replace(/\/+$/, "")}/ws`, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

// WebSocket con el Back (/api/ws). El token JWT va en el primer mensaje, no en
// la URL. Si se corta, se reconecta solo.
export function escucharDispositivo(id_dispositivo: number, opciones: Opciones): CanalTiempoReal {
  let cerrado = false;
  let ws: WebSocket | null = null;
  let listo = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ref = 0;
  const pendientes = new Map<number, { ok: (e: EstadoDispositivo) => void; error: (e: Error) => void }>();

  function conectar() {
    if (cerrado) return;
    const socket = new WebSocket(urlWebSocket());
    ws = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ tipo: "auth", token: localStorage.getItem("token") }));
    };

    socket.onmessage = (evento) => {
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(String(evento.data));
      } catch {
        return;
      }
      switch (m.tipo) {
        case "listo":
          socket.send(JSON.stringify({ tipo: "suscribir", id_dispositivo }));
          break;
        case "conectado":
          listo = true;
          opciones.onConectado();
          break;
        case "lectura":
          opciones.onLectura(m as unknown as MensajeTiempoReal);
          break;
        case "vivo":
          opciones.onVivo(m.vivo as EstadoVivo, m.estado as EstadoDispositivo);
          break;
        case "estado":
          opciones.onEstado(m.estado as EstadoDispositivo);
          break;
        case "respuesta": {
          const p = pendientes.get(Number(m.ref));
          if (!p) break;
          pendientes.delete(Number(m.ref));
          if (m.ok) p.ok(m.estado as EstadoDispositivo);
          else p.error(new Error(String(m.mensaje ?? "No se pudo cambiar la válvula")));
          break;
        }
      }
    };

    socket.onclose = () => {
      const estaba = listo;
      listo = false;
      for (const p of pendientes.values()) p.error(new Error("Se cortó la conexión de tiempo real"));
      pendientes.clear();
      if (cerrado) return;
      if (estaba) opciones.onDesconectado();
      timer = setTimeout(conectar, REINTENTO_MS);
    };
  }

  conectar();

  return {
    cerrar() {
      cerrado = true;
      clearTimeout(timer);
      ws?.close();
    },
    conectado: () => listo,
    valvula(modo) {
      return new Promise((ok, error) => {
        if (!ws || !listo) return error(new Error("Tiempo real desconectado"));
        const id = ++ref;
        pendientes.set(id, { ok, error });
        ws.send(JSON.stringify({ tipo: "valvula", id_dispositivo, modo, ref: id }));
        setTimeout(() => {
          if (pendientes.delete(id)) error(new Error("El servidor no respondió a tiempo"));
        }, ESPERA_RESPUESTA_MS);
      });
    },
  };
}
