// Modo simulación: dispositivo ESP32 virtual dentro del servidor.
import crypto from "crypto";
import { AppDataSource } from "../config/data-source";

const PREFIJO_MAC = "5E:1A:00";
const NOMBRE = "Simulador ESP32";
const LIMITE_DIARIO_L = 400;
const FACTOR_K = 7.5;
const PULSOS_POR_LITRO = 450;
const INTERVALO_LECTURA_S = 5;

interface Simulado {
  id_cliente: number;
  id_dispositivo: number;
  token: string;
  segundos: number;
  desfase: number;
  totalPulsos: number;
  pulsosIntervalo: number;
  caudalActual: number;
  valvulaAbierta: boolean;
  enviando: boolean;
  cola: { t: number; datos: Record<string, unknown> }[];
}

let activa = false;
let reloj: NodeJS.Timeout | null = null;
const simulados = new Map<number, Simulado>();
const descartados = new Set<number>();
const creando = new Map<number, Promise<void>>();

export const simulacionPermitida = () => process.env.PERMITIR_SIMULACION !== "false";

function macDe(id_cliente: number) {
  const hex = id_cliente.toString(16).toUpperCase().padStart(6, "0").slice(-6);
  return `${PREFIJO_MAC}:${hex.slice(0, 2)}:${hex.slice(2, 4)}:${hex.slice(4, 6)}`;
}

function caudalDeseado(t: number): number {
  const ciclo = t % 100;
  if (ciclo >= 70) return 0;
  const base = 6 + 3 * Math.sin((t / 12) * Math.PI);
  return Math.max(0.5, base + (Math.random() - 0.5) * 0.8);
}

function led(caudal: number) {
  if (caudal < 0.1) return { led_estado: "apagado", led_brillo: 0 };
  const led_brillo = Math.round(15 + 85 * Math.min(caudal / 8, 1));
  return { led_estado: caudal > 8 ? "rojo" : caudal > 4 ? "amarillo" : "verde", led_brillo };
}

async function sembrarHistorial(id_dispositivo: number) {
  await AppDataSource.query(
    `INSERT INTO lectura_caudal (id_dispositivo, caudal_lmin, volumen_l, pulsos, nivel_agua, fuga,
                                 valvula_abierta, led_estado, led_brillo, fecha_medicion)
     SELECT $1, c, 0, round(c * random() * 0.8 * ${PULSOS_POR_LITRO})::int, 150 + (random() * 60)::int,
            false, true,
            CASE WHEN c = 0 THEN 'apagado' WHEN c > 8 THEN 'rojo' WHEN c > 4 THEN 'amarillo' ELSE 'verde' END,
            CASE WHEN c = 0 THEN 0 ELSE 70 END, t
       FROM (SELECT t,
                    CASE WHEN random() < 0.6 * CASE
                           WHEN h BETWEEN 6 AND 8 THEN 1
                           WHEN h BETWEEN 12 AND 13 THEN 0.6
                           WHEN h BETWEEN 18 AND 21 THEN 0.9
                           ELSE 0.08 END
                         THEN round((3 + random() * 6)::numeric, 2) ELSE 0 END AS c
               FROM (SELECT t, extract(hour FROM t AT TIME ZONE 'America/La_Paz') AS h
                       FROM generate_series(now() - interval '7 days', now() - interval '2 minutes',
                                            interval '5 minutes') AS t) horas) x`,
    [id_dispositivo]
  );
}

async function crearPara(id_cliente: number): Promise<Simulado> {
  const token = crypto.randomBytes(24).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const [fila] = await AppDataSource.query(
    `INSERT INTO dispositivo (id_cliente, nombre, mac, estado, token_hash, limite_diario_l, ultima_conexion)
     VALUES ($1, $2, $3, 'vinculado', $4, $5, now())
     ON CONFLICT (mac) DO UPDATE SET token_hash = EXCLUDED.token_hash, id_cliente = EXCLUDED.id_cliente,
                                     estado = 'vinculado'
     RETURNING id_dispositivo, (xmax = 0) AS nuevo`,
    [id_cliente, NOMBRE, macDe(id_cliente), hash, LIMITE_DIARIO_L]
  );
  if (fila.nuevo) await sembrarHistorial(fila.id_dispositivo);

  return {
    id_cliente, id_dispositivo: fila.id_dispositivo, token,
    segundos: 0, desfase: Math.floor(Math.random() * 60),
    totalPulsos: 0, pulsosIntervalo: 0, caudalActual: 0,
    valvulaAbierta: false, enviando: false, cola: [],
  };
}

function aplicarEstado(s: Simulado, estado: { valvula: string }) {
  s.valvulaAbierta = estado.valvula === "abrir";
}

async function enviar(s: Simulado) {
  if (s.enviando) return;
  s.enviando = true;
  try {
    if (s.cola.length === 0) {
      const [r] = await AppDataSource.query("SELECT pulso_dispositivo($1, $2::jsonb) AS estado", [
        s.token,
        JSON.stringify({
          caudal_lmin: Number(s.caudalActual.toFixed(3)),
          volumen_l: Number((s.totalPulsos / PULSOS_POR_LITRO).toFixed(3)),
          nivel_agua: 150 + Math.round(Math.random() * 60),
          fuga: false,
          valvula_abierta: s.valvulaAbierta,
          ...led(s.caudalActual),
        }),
      ]);
      aplicarEstado(s, r.estado);
      return;
    }

    const ahora = Date.now();
    const lote = s.cola.splice(0, s.cola.length);
    const [r] = await AppDataSource.query("SELECT registrar_lecturas($1, $2::jsonb) AS estado", [
      s.token,
      JSON.stringify(lote.map((l) => ({ ...l.datos, ms_atras: ahora - l.t }))),
    ]);
    aplicarEstado(s, r.estado);
  } catch (error) {
    const mensaje = (error as Error).message;
    if (mensaje.includes("token")) {
      simulados.delete(s.id_cliente);
      descartados.add(s.id_cliente);
    } else {
      console.error("[simulación]", mensaje);
    }
  } finally {
    s.enviando = false;
  }
}

function tic() {
  for (const s of simulados.values()) {
    s.segundos++;
    const pulsos = s.valvulaAbierta ? Math.round(caudalDeseado(s.segundos + s.desfase) * FACTOR_K) : 0;
    s.pulsosIntervalo += pulsos;
    s.totalPulsos += pulsos;
    s.caudalActual = pulsos / FACTOR_K;

    if (s.segundos % INTERVALO_LECTURA_S === 0) {
      const caudal = s.pulsosIntervalo / INTERVALO_LECTURA_S / FACTOR_K;
      s.cola.push({
        t: Date.now(),
        datos: {
          caudal_lmin: Number(caudal.toFixed(3)),
          volumen_l: Number((s.totalPulsos / PULSOS_POR_LITRO).toFixed(3)),
          pulsos: s.pulsosIntervalo,
          nivel_agua: 150 + Math.round(Math.random() * 60),
          fuga: false,
          valvula_abierta: s.valvulaAbierta,
          ...led(caudal),
        },
      });
      s.pulsosIntervalo = 0;
    }
    void enviar(s);
  }
}

async function borrarSimulados() {
  await AppDataSource.query("DELETE FROM dispositivo WHERE mac LIKE $1", [`${PREFIJO_MAC}:%`]);
}

export const SimulacionService = {
  estado() {
    return { activa, permitida: simulacionPermitida(), dispositivos: simulados.size };
  },

  async activar() {
    if (activa) return this.estado();
    activa = true;
    descartados.clear();
    reloj = setInterval(tic, 1000);
    console.log("[simulación] ACTIVADA: cada usuario que entre tendrá un ESP32 virtual");
    return this.estado();
  },

  async desactivar() {
    activa = false;
    if (reloj) clearInterval(reloj);
    reloj = null;
    simulados.clear();
    await borrarSimulados();
    console.log("[simulación] DESACTIVADA: se borraron los dispositivos simulados");
    return this.estado();
  },

  async asegurarPara(id_cliente: number) {
    if (!activa || simulados.has(id_cliente) || descartados.has(id_cliente)) return;
    if (!creando.has(id_cliente)) {
      creando.set(id_cliente, crearPara(id_cliente)
        .then((s) => { if (activa) simulados.set(id_cliente, s); })
        .finally(() => creando.delete(id_cliente)));
    }
    await creando.get(id_cliente);
  },

  async limpiarAlIniciar() {
    await borrarSimulados();
    if (process.env.SIMULACION_AL_INICIAR === "true" && simulacionPermitida()) await this.activar();
  },
};
