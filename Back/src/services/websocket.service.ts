import { Server } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { ClienteRepository } from "../repositories/cliente.repository";
import { AppError } from "../utils/AppError";
import { TokenPayload, verificarToken } from "../utils/jwt";
import { DispositivoService } from "./dispositivo.service";
import { RealtimeService, Suscriptor } from "./realtime.service";
import { ModoValvula } from "../entities/Dispositivo";

// WebSocket (RFC 6455) en /api/ws: canal bidireccional entre el Back y el
// dashboard web / la app móvil. Con ngrok o en producción va cifrado (wss://).
//
// Protocolo (mensajes JSON):
//   cliente -> servidor
//     { "tipo": "auth", "token": "<JWT>" }                 primer mensaje, obligatorio
//     { "tipo": "suscribir", "id_dispositivo": 3 }          empezar a recibir ese dispositivo
//     { "tipo": "valvula", "id_dispositivo": 3, "modo": "abierta" | "cerrada" | "auto", "ref": 7 }
//   servidor -> cliente
//     { "tipo": "listo" }                                    token válido
//     { "tipo": "conectado", "id_dispositivo": 3 }           suscripción aceptada
//     { "tipo": "vivo", "id_dispositivo", "vivo", "estado" }       cada ~1 s (pulso del ESP32)
//     { "tipo": "lectura", "id_dispositivo", "lectura", "estado" } cada 5 s (lectura guardada)
//     { "tipo": "estado", "id_dispositivo", "estado" }       alguien cambió la válvula/límite
//     { "tipo": "respuesta", "ref": 7, "ok": true, "estado" }  resultado de una orden
//     { "tipo": "error", "mensaje": "..." }
//
// Seguridad: el token va en el primer mensaje (no en la URL, donde quedaría
// en los registros de ngrok y del proxy); si no llega en 10 s se cierra. Cada
// suscripción y cada orden se validan igual que en la API REST: el dueño
// puede mirar y mandar órdenes; el superadmin solo mirar.

const RUTA = "/api/ws";
const ESPERA_AUTH_MS = 10_000;
const LATIDO_MS = 25_000;
const MAX_MENSAJE_BYTES = 4096;
const MAX_SUSCRIPCIONES = 20;

interface Conexion {
  ws: WebSocket;
  cliente: TokenPayload | null;
  suscripciones: Map<number, Suscriptor>;
  vivo: boolean;
}

function mandar(ws: WebSocket, datos: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(datos));
}

async function autenticar(token: unknown): Promise<TokenPayload> {
  if (typeof token !== "string") throw new AppError("Token no provisto", 401);
  let payload: TokenPayload;
  try {
    payload = verificarToken(token);
  } catch {
    throw new AppError("Token inválido o expirado", 401);
  }
  // Igual que authMiddleware: el rol y si está activo se leen de la BD
  const cliente = await ClienteRepository.buscarPorId(payload.id_cliente);
  if (!cliente) throw new AppError("Token inválido o expirado", 401);
  if (!cliente.activo) throw new AppError("Tu cuenta está suspendida", 403);
  return { id_cliente: cliente.id_cliente, identificador: cliente.identificador, rol: cliente.rol };
}

async function procesar(c: Conexion, mensaje: Record<string, unknown>) {
  if (mensaje.tipo === "auth") {
    c.cliente = await autenticar(mensaje.token);
    mandar(c.ws, { tipo: "listo" });
    return;
  }
  if (!c.cliente) throw new AppError("Primero hay que mandar { tipo: 'auth', token }", 401);

  const id_dispositivo = Number(mensaje.id_dispositivo);

  if (mensaje.tipo === "suscribir") {
    if (c.suscripciones.has(id_dispositivo)) return;
    if (c.suscripciones.size >= MAX_SUSCRIPCIONES) throw new AppError("Demasiadas suscripciones", 400);
    await DispositivoService.obtenerParaVer(id_dispositivo, c.cliente);
    const s: Suscriptor = {
      enviar: (tipo, datos) => mandar(c.ws, { tipo, ...datos }),
    };
    c.suscripciones.set(id_dispositivo, s);
    RealtimeService.agregar(id_dispositivo, s);
    return;
  }

  if (mensaje.tipo === "desuscribir") {
    const s = c.suscripciones.get(id_dispositivo);
    if (s) RealtimeService.quitar(id_dispositivo, s);
    c.suscripciones.delete(id_dispositivo);
    return;
  }

  if (mensaje.tipo === "valvula") {
    // Solo el dueño (obtenerPropio adentro de cambiarValvula)
    const estado = await DispositivoService.cambiarValvula(id_dispositivo, c.cliente.id_cliente, {
      modo: mensaje.modo as ModoValvula,
    });
    mandar(c.ws, { tipo: "respuesta", ref: mensaje.ref ?? null, ok: true, estado });
    return;
  }

  throw new AppError("Tipo de mensaje desconocido", 400);
}

export const WebSocketService = {
  iniciar(servidor: Server) {
    const wss = new WebSocketServer({ server: servidor, path: RUTA, maxPayload: MAX_MENSAJE_BYTES });
    const conexiones = new Set<Conexion>();

    wss.on("connection", (ws) => {
      const c: Conexion = { ws, cliente: null, suscripciones: new Map(), vivo: true };
      conexiones.add(c);
      const sinAuth = setTimeout(() => {
        if (!c.cliente) ws.close(4401, "Sin autenticación");
      }, ESPERA_AUTH_MS);

      ws.on("pong", () => {
        c.vivo = true;
      });

      ws.on("message", (bruto) => {
        let mensaje: Record<string, unknown>;
        try {
          mensaje = JSON.parse(bruto.toString());
          if (typeof mensaje !== "object" || mensaje === null) throw new Error();
        } catch {
          mandar(ws, { tipo: "error", mensaje: "El mensaje debe ser JSON" });
          return;
        }
        procesar(c, mensaje).catch((error) => {
          const texto = error instanceof AppError ? error.message : "Error interno del servidor";
          if (!(error instanceof AppError)) console.error(error);
          mandar(ws, { tipo: mensaje.tipo === "valvula" ? "respuesta" : "error", ref: mensaje.ref ?? null, ok: false, mensaje: texto });
          // Token inválido: se cierra para que el cliente no siga intentando con él
          if (mensaje.tipo === "auth") ws.close(4401, texto);
        });
      });

      ws.on("close", () => {
        clearTimeout(sinAuth);
        conexiones.delete(c);
        for (const [id, s] of c.suscripciones) RealtimeService.quitar(id, s);
        c.suscripciones.clear();
      });
    });

    // Ping/pong: detecta conexiones muertas (Wi-Fi caído, celular bloqueado)
    // y mantiene abierto el túnel de ngrok
    const latido = setInterval(() => {
      for (const c of conexiones) {
        if (!c.vivo) {
          c.ws.terminate();
          continue;
        }
        c.vivo = false;
        c.ws.ping();
      }
    }, LATIDO_MS);
    latido.unref();

    console.log(`WebSocket de tiempo real en ${RUTA}`);
  },
};
