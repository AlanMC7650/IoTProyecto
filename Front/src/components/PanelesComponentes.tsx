import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { EstadoDispositivo, EstadoLed, ModoValvula, ResumenCaudal } from "../types/api";
import type { PuntoLectura } from "./charts/ejeTiempo";
import { SerieTiempoChart } from "./charts/SerieTiempoChart";
import { Dona } from "./charts/GraficasBI";
import { COLOR_AGUA, COLOR_CAUDAL, COLOR_DESTACADO, COLOR_LED, COLOR_UMBRAL, COLOR_VALVULA } from "./charts/palette";
import { UMBRAL_FUGA_PCT } from "../utils/agua";

const TEXTO_LED: Record<string, string> = {
  apagado: "Apagado",
  verde: "Verde",
  amarillo: "Amarillo",
  rojo: "Rojo",
  limite: "Rojo (respiración)",
  fuga: "Rojo / azul parpadeando",
  vinculando: "Azul parpadeando",
};

const SIGNIFICADO_LED: Record<string, string> = {
  apagado: "No está pasando agua",
  verde: "Caudal bajo (hasta 67 mL/s)",
  amarillo: "Caudal medio (67 a 133 mL/s)",
  rojo: "Caudal alto: pasa mucha agua",
  limite: "Se alcanzó el límite diario",
  fuga: "Hay agua en el piso",
  vinculando: "Esperando que lo vinculen",
};

const TEXTO_MOTIVO: Record<string, string> = {
  fuga: "Cerrada por una fuga sin confirmar",
  manual: "Cerrada manualmente desde el dashboard",
  limite: "Cerrada: se alcanzó el límite diario",
};

// --- Tarjeta KPI (fila superior, como las tarjetas de Power BI) -------------

export function Kpi({
  titulo, valor, unidad, detalle, destacada = false, icono, tendencia,
}: {
  titulo: string;
  valor: ReactNode;
  unidad?: string;
  detalle?: ReactNode;
  destacada?: boolean;
  icono?: ReactNode;
  tendencia?: ReactNode;
}) {
  return (
    <article className={`kpi ${destacada ? "kpi-destacada" : ""}`}>
      <header>
        <h3>{titulo}</h3>
        {icono && <span className="kpi-icono" aria-hidden="true">{icono}</span>}
      </header>
      <p className="kpi-valor">
        {valor}
        {unidad && <small> {unidad}</small>}
      </p>
      {(detalle || tendencia) && (
        <footer>
          {tendencia}
          {detalle && <span>{detalle}</span>}
        </footer>
      )}
    </article>
  );
}

// --- Límite diario: dona con el % usado ----------------------------------

export function PanelLimite({
  estado, onGuardarLimite,
}: {
  estado: EstadoDispositivo | null;
  onGuardarLimite?: (litros: number | null) => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const [limite, setLimite] = useState("");
  const limiteActual = estado?.limite_diario_l ?? null;
  const consumo = estado?.consumo_hoy_l ?? 0;
  const porcentaje = limiteActual ? (consumo / limiteActual) * 100 : 0;
  const color = porcentaje >= 100 ? COLOR_UMBRAL : porcentaje >= 80 ? COLOR_DESTACADO : COLOR_CAUDAL;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await onGuardarLimite?.(limite.trim() === "" ? null : Number(limite));
    setEditando(false);
  }

  return (
    <article className="bi-card">
      <header>
        <h3>Límite diario</h3>
        <p>Consumo de hoy respecto al límite</p>
      </header>
      {limiteActual ? (
        <Dona porcentaje={porcentaje} color={color} etiqueta="del límite" />
      ) : (
        <div className="dona-vacia"><strong>Sin límite</strong><small>El agua nunca se corta por consumo</small></div>
      )}
      <dl className="leyenda-bi">
        <div><dt><i style={{ background: color }} />Consumido hoy</dt><dd>{consumo.toFixed(1)} L</dd></div>
        <div><dt><i style={{ background: "rgba(125,249,255,0.12)" }} />Disponible</dt><dd>{limiteActual ? `${Math.max(0, limiteActual - consumo).toFixed(1)} L` : "—"}</dd></div>
        <div><dt><i style={{ background: "transparent", border: "1px solid #6F90A0" }} />Límite</dt><dd>{limiteActual ? `${limiteActual} L` : "—"}</dd></div>
      </dl>
      {!onGuardarLimite ? null : editando ? (
        <form className="limite-form" onSubmit={onSubmit}>
          <input type="number" min={0.1} step="any" value={limite} onChange={(e) => setLimite(e.target.value)} placeholder="Litros (vacío = sin límite)" aria-label="Límite diario en litros" autoFocus />
          <button type="submit">Guardar</button>
          <button type="button" className="btn-link" onClick={() => setEditando(false)}>Cancelar</button>
        </form>
      ) : (
        <button type="button" className="btn-pildora" onClick={() => { setLimite(limiteActual ? String(limiteActual) : ""); setEditando(true); }}>
          {limiteActual ? "Cambiar límite" : "Definir límite"}
        </button>
      )}
    </article>
  );
}

// --- Electroválvula --------------------------------------------------------

export interface OrdenPendiente {
  modo: ModoValvula;
  desde: number;
  // Lo que tiene que reportar el ESP32 para dar la orden por cumplida
  // (null mientras el servidor no respondió)
  abrir: boolean | null;
}

export function PanelValvula({
  abierta, enVivo, estado, resumen, pendiente, onModo, onConfirmarFuga, puntos, sinDatos,
}: {
  // Lo que reporta el ESP32 en vivo (null si no hay datos)
  abierta: boolean | null;
  enVivo: boolean;
  estado: EstadoDispositivo | null;
  resumen: ResumenCaudal | null;
  // Orden enviada que el ESP32 todavía no confirmó
  pendiente: OrdenPendiente | null;
  onModo?: (modo: ModoValvula) => Promise<void>;
  onConfirmarFuga?: () => Promise<void>;
  puntos: PuntoLectura[];
  sinDatos: ReactNode;
}) {
  const fugasPendientes = estado?.fugas_pendientes ?? 0;
  const modo = estado?.modo ?? "auto";
  // Mientras el ESP32 no confirma, se muestra "Abriendo…/Cerrando…" en vez del
  // estado viejo (antes parecía que la válvula hacía lo contrario de lo pedido)
  const debeAbrir = pendiente
    ? pendiente.abrir ?? (pendiente.modo === "abierta" ? true : pendiente.modo === "cerrada" ? false : abierta)
    : null;
  const transicion = enVivo && abierta !== null && debeAbrir !== null && abierta !== debeAbrir;
  const texto = abierta === null ? "SIN DATOS" : transicion ? (debeAbrir ? "ABRIENDO…" : "CERRANDO…") : abierta ? "ABIERTA" : "CERRADA";
  const clase = abierta === null ? "" : transicion ? "transicion" : abierta ? "abierta" : "cerrada";
  const motivo = estado?.motivo ? TEXTO_MOTIVO[estado.motivo] : abierta === false && enVivo ? "Cerrada por el ESP32 (fuga detectada localmente)" : null;

  return (
    <article className="bi-card">
      <header>
        <h3>Electroválvula <span className="etiqueta-actuador">actuador</span></h3>
        <p>Control remoto en tiempo real</p>
      </header>
      <div className="valvula-estado">
        <div className={`pastilla ${clase}`} role="status" aria-live="polite">{texto}</div>
        <span className="panel-detalle">{motivo ?? (modo === "abierta" ? "Abierta manualmente" : "Modo automático")}</span>
      </div>
      {onModo && (
        <div className="botones-modo" role="group" aria-label="Modo de la válvula">
          {(["abierta", "cerrada", "auto"] as ModoValvula[]).map((m) => (
            <button key={m} type="button" className={m === modo ? "activa" : ""} aria-pressed={m === modo} onClick={() => onModo(m)}>
              {m === "abierta" ? "Abrir" : m === "cerrada" ? "Cerrar" : "Automático"}
            </button>
          ))}
        </div>
      )}
      {fugasPendientes > 0 && onConfirmarFuga && (
        <div className="alerta-fuga">
          <span>Hay una fuga sin confirmar: la válvula no se abre hasta que la confirmes.</span>
          <button type="button" onClick={onConfirmarFuga}>Ya revisé la fuga</button>
        </div>
      )}
      <p className="panel-detalle">
        {transicion && "Orden enviada por WebSocket · el ESP32 la aplica en ~1 s"}
        {!transicion && resumen && `En el rango estuvo cerrada ${resumen.minutos_valvula_cerrada} min`}
        {!enVivo && " · La orden llega al ESP32 cuando vuelva a conectarse"}
      </p>
      <div className="panel-grafica mini">
        {puntos.length === 0 ? <p className="muted">{sinDatos}</p> : (
          <SerieTiempoChart puntos={puntos} campo="valvula" tipo="escalon" color={COLOR_VALVULA} unidad="" dominioY={[0, 1]} alto={110}
            formatoValor={(v) => (v >= 0.5 ? "abierta" : "cerrada")} />
        )}
      </div>
    </article>
  );
}

// --- LED RGB (gemelo digital) -----------------------------------------------

export function PanelLed({ estadoLed, brillo, enVivo }: { estadoLed: EstadoLed | null; brillo: number; enVivo: boolean }) {
  const e = enVivo ? estadoLed ?? "apagado" : "apagado";
  const b = enVivo ? brillo : 0;
  const color = COLOR_LED[e] ?? COLOR_LED.apagado;
  const parpadea = e === "fuga" || e === "vinculando" || e === "limite";

  return (
    <article className="bi-card">
      <header>
        <h3>LED RGB <span className="etiqueta-actuador">actuador</span></h3>
        <p>Gemelo digital del LED físico</p>
      </header>
      <div className="led-fila">
        <div
          className={`led-virtual ${parpadea ? "parpadea" : ""} ${e === "fuga" ? "fuga" : ""}`}
          style={{ ["--color" as string]: color, ["--brillo" as string]: `${Math.max(b, e === "apagado" ? 0 : 20) / 100}` }}
        />
        <div>
          <div className="estado-texto" style={{ color: e === "apagado" ? "var(--text-muted)" : color }}>
            {enVivo ? `${TEXTO_LED[e] ?? e} · ${b} %` : "Sin datos"}
          </div>
          <span className="panel-detalle">{enVivo ? SIGNIFICADO_LED[e] : "El dispositivo no está enviando datos"}</span>
        </div>
      </div>
      <div className="leyenda-led">
        {(["verde", "amarillo", "rojo", "fuga"] as const).map((k) => (
          <span key={k}><i style={{ background: COLOR_LED[k] }} />{k}</span>
        ))}
      </div>
    </article>
  );
}

// --- Sensor de agua T1592 (oculto hasta que se instale) ---------------------

export function PanelAgua({
  pct, estado, puntos, sinDatos, onConfirmarFuga,
}: {
  pct: number | null;
  estado: EstadoDispositivo | null;
  puntos: PuntoLectura[];
  sinDatos: ReactNode;
  onConfirmarFuga?: () => Promise<void>;
}) {
  const pendientes = estado?.fugas_pendientes ?? 0;
  const mojado = pct !== null && pct >= UMBRAL_FUGA_PCT;
  const texto = pct === null ? "Sin datos" : mojado ? "FUGA" : pct > 10 ? "HÚMEDO" : "SECO";
  const color = pct === null ? "var(--text-muted)" : mojado ? COLOR_UMBRAL : pct > 10 ? "#F4A300" : "#2CA02C";

  return (
    <article className="bi-card">
      <header>
        <h3>Sensor de agua T1592</h3>
        <p>Detección de agua en el piso</p>
      </header>
      <div className="led-fila">
        <div className="medidor" style={{ ["--pct" as string]: `${pct ?? 0}`, ["--color" as string]: color }}>
          <div className="medidor-arco" />
          <div className="medidor-umbral" style={{ transform: `rotate(${(UMBRAL_FUGA_PCT / 100) * 180 - 90}deg)` }} />
          <strong>{pct === null ? "—" : `${pct} %`}</strong>
        </div>
        <div>
          <div className="estado-texto" style={{ color }}>{texto}</div>
          <span className="panel-detalle">Umbral de fuga: {UMBRAL_FUGA_PCT} %</span>
          {pendientes > 0 && onConfirmarFuga && (
            <div className="alerta-fuga">
              <span>Fuga sin confirmar: la válvula sigue cerrada.</span>
              <button type="button" onClick={onConfirmarFuga}>Ya revisé la fuga</button>
            </div>
          )}
        </div>
      </div>
      <div className="panel-grafica mini">
        {puntos.length === 0 ? <p className="muted">{sinDatos}</p> : (
          <SerieTiempoChart puntos={puntos} campo="agua" tipo="area" color={COLOR_AGUA} unidad="%" dominioY={[0, 100]} alto={120}
            umbral={{ valor: UMBRAL_FUGA_PCT, etiqueta: "umbral de fuga", color: COLOR_UMBRAL }}
            formatoValor={(v) => `${Math.round(v)} % mojado`} />
        )}
      </div>
    </article>
  );
}
