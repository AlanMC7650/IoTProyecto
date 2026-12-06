import { useEffect, useId, useMemo, useRef } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart,
  ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AXIS_COLOR, COLOR_CAUDAL, COLOR_DESTACADO, GRID_COLOR, TEXT_MUTED } from "./palette";
import { conCortes, etiquetaTooltip, formatoEje } from "./ejeTiempo";
import type { PuntoLectura } from "./ejeTiempo";
import { suavizar, useFotogramas, useValorSuave } from "./animacion";
import { aMlS, formatoVolumen } from "../../utils/caudal";

const tick = { fill: TEXT_MUTED, fontSize: 11 };
const fmt0 = (v: number) => v.toLocaleString("es-BO", { maximumFractionDigits: 0 });
const fmt1 = (v: number) => v.toLocaleString("es-BO", { maximumFractionDigits: 1 });

interface Dato { t: number; v: number | null }
const MS_SIN_DATOS = 4000;

function FormaCabeza(props: { cx?: number; cy?: number }) {
  const { cx = 0, cy = 0 } = props;
  return <g><circle cx={cx} cy={cy} r={14} className="cabeza-onda" /><circle cx={cx} cy={cy} r={5.5} fill={COLOR_CAUDAL} stroke="#061520" strokeWidth={2} /></g>;
}

export function GraficaCaudal({ puntos, alto = 270, umbral, ventanaMs, enVivo = false }: {
  puntos: PuntoLectura[]; alto?: number; umbral?: number; ventanaMs?: number; enVivo?: boolean;
}) {
  const idGrad = useId().replace(/:/g, "");
  const vivo = ventanaMs !== undefined;
  const datos: Dato[] = useMemo(() => conCortes(puntos).map((p) => ({ t: p.t, v: p.caudal === null ? null : aMlS(p.caudal) })), [puntos]);
  const conValor = datos.filter((d): d is { t: number; v: number } => d.v !== null);
  const ultimo = conValor[conValor.length - 1];
  const desfase = useRef<number | null>(null);
  const transicion = useRef({ desde: 0, hasta: 0, inicio: 0 });
  const valorCabeza = (ts: number) => {
    const { desde, hasta, inicio } = transicion.current;
    return desde + (hasta - desde) * suavizar((ts - inicio) / 700);
  };

  useEffect(() => {
    if (!ultimo) return;
    const candidato = ultimo.t - Date.now();
    desfase.current = desfase.current === null ? candidato : desfase.current * 0.8 + candidato * 0.2;
    const ahora = performance.now();
    const primero = transicion.current.inicio === 0;
    transicion.current = { desde: primero ? ultimo.v : valorCabeza(ahora), hasta: ultimo.v, inicio: ahora };
  }, [ultimo?.t, ultimo?.v]);

  const reloj = useFotogramas(vivo && conValor.length > 0, ventanaMs && ventanaMs <= 10 * 60_000 ? 30 : 4);
  const ahoraServidor = Math.max(reloj + (desfase.current ?? 0), ultimo?.t ?? 0);
  const derecha = vivo ? ahoraServidor : datos[datos.length - 1]?.t ?? 0;
  const izquierda = vivo ? derecha - ventanaMs! : datos[0]?.t ?? 0;
  const cabezaActiva = vivo && enVivo && !!ultimo && ahoraServidor - ultimo.t < MS_SIN_DATOS;
  const valorFinal = cabezaActiva ? valorCabeza(performance.now()) : ultimo?.v ?? 0;
  const visibles = datos.filter((d) => d.t >= izquierda - (vivo ? ventanaMs! * 0.05 : 0));
  const dibujo: Dato[] = cabezaActiva ? [...visibles.slice(0, -1), { t: ahoraServidor, v: valorFinal }] : visibles;
  const valoresVisibles = dibujo.filter((d): d is { t: number; v: number } => d.v !== null && d.t >= izquierda);
  const maximo = valoresVisibles.reduce<{ t: number; v: number } | null>((m, d) => (!m || d.v > m.v ? d : m), null);
  const promedio = valoresVisibles.length ? valoresVisibles.reduce((s, d) => s + d.v, 0) / valoresVisibles.length : 0;

  const umbralMl = umbral !== undefined ? aMlS(umbral) : undefined;
  const objetivoY = Math.ceil(Math.max(maximo?.v ?? 0, umbralMl ? umbralMl * 0.5 : 0) * 1.2 / 25) * 25 || 25;
  const topeRef = useRef(objetivoY);
  topeRef.current = vivo ? topeRef.current + (objetivoY - topeRef.current) * 0.12 : objetivoY;
  const tope = topeRef.current;
  const marcasY = Array.from({ length: Math.floor(tope / 25) + 1 }, (_, i) => i * 25);

  const paso = vivo ? (ventanaMs! <= 60_000 ? 10_000 : ventanaMs! <= 10 * 60_000 ? 120_000 : 600_000) : 0;
  const relativas = vivo && ventanaMs! <= 10 * 60_000;
  const marcasX = vivo
    ? relativas
      ? Array.from({ length: Math.floor(ventanaMs! / paso) + 1 }, (_, i) => derecha - i * paso).reverse()
      : undefined
    : undefined;
  const formatoX = relativas
    ? (t: number) => t === derecha ? "ahora" : `hace ${Math.round((derecha - t) / 1000)} s`
    : vivo
      ? (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : formatoEje(puntos);
  const ultimoDibujado = cabezaActiva ? { t: ahoraServidor, v: valorFinal } : ultimo;

  return (
    <div className="grafica-vivo">
      <ResponsiveContainer width="100%" height={alto}>
        <AreaChart data={dibujo} margin={{ top: 30, right: 64, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id={`relleno-${idGrad}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLOR_CAUDAL} stopOpacity={0.45} />
              <stop offset="100%" stopColor={COLOR_CAUDAL} stopOpacity={0} />
            </linearGradient>
            <linearGradient id={`linea-${idGrad}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1f8fb0" /><stop offset="100%" stopColor="#7DF9FF" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={[izquierda, derecha]} allowDataOverflow ticks={marcasX} tickFormatter={formatoX} minTickGap={24} stroke={AXIS_COLOR} tick={tick} />
          <YAxis stroke={AXIS_COLOR} tick={tick} width={44} domain={[0, tope]} allowDataOverflow ticks={marcasY.filter((m) => m <= tope)} />
          <Tooltip formatter={(v) => (v === null ? "—" : [`${fmt0(Number(v))} mL/s`, "Caudal"])} labelFormatter={etiquetaTooltip} isAnimationActive={false} />
          {valoresVisibles.length > 1 && <ReferenceLine y={promedio} stroke={TEXT_MUTED} strokeDasharray="4 4" label={{ value: `promedio ${fmt0(promedio)}`, fill: TEXT_MUTED, fontSize: 10, position: "insideBottomLeft" }} />}
          {umbralMl !== undefined && umbralMl <= tope && <ReferenceLine y={umbralMl} stroke={COLOR_DESTACADO} strokeDasharray="5 4" label={{ value: "caudal alto", fill: COLOR_DESTACADO, fontSize: 10, position: "insideTopLeft" }} />}
          <Area type="monotone" dataKey="v" name="Caudal" stroke={`url(#linea-${idGrad})`} strokeWidth={2.6} fill={`url(#relleno-${idGrad})`} dot={false} activeDot={{ r: 4, fill: COLOR_CAUDAL }} connectNulls={false} isAnimationActive={false} />
          {maximo && maximo.v > 0 && ultimoDibujado && maximo.t !== ultimoDibujado.t && <ReferenceDot x={maximo.t} y={maximo.v} r={4} fill="#061520" stroke={COLOR_DESTACADO} strokeWidth={2} label={{ value: `máx ${fmt0(maximo.v)}`, position: "top", fill: COLOR_DESTACADO, fontSize: 11, fontWeight: 700 }} />}
          {ultimoDibujado && <ReferenceDot x={ultimoDibujado.t} y={ultimoDibujado.v} shape={cabezaActiva ? <FormaCabeza /> : undefined} r={5} fill={COLOR_CAUDAL} stroke="#061520" strokeWidth={2} ifOverflow="visible" label={{ value: `${fmt0(ultimoDibujado.v)} mL/s`, position: "top", offset: 14, fill: "#7DF9FF", fontSize: 12, fontWeight: 800 }} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface BarraConsumo { etiqueta: string; litros: number; actual?: boolean; }

export function BarrasConsumo({ datos, alto = 230, etiquetas = true, promedio }: { datos: BarraConsumo[]; alto?: number; etiquetas?: boolean; promedio?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <div className="barras-crecen">
      <ResponsiveContainer width="100%" height={alto}>
        <BarChart data={datos} margin={{ top: 24, right: 10, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={`barra-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5EE6D5" /><stop offset="100%" stopColor="#1C8C9E" stopOpacity={0.85} /></linearGradient>
            <linearGradient id={`barra-actual-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FFC58A" /><stop offset="100%" stopColor="#E8853A" stopOpacity={0.9} /></linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey="etiqueta" stroke={AXIS_COLOR} tick={tick} interval="preserveStartEnd" minTickGap={6} />
          <YAxis stroke={AXIS_COLOR} tick={tick} width={40} />
          <Tooltip formatter={(v) => [formatoVolumen(Number(v)), "Consumo"]} cursor={{ fill: "rgba(72,202,228,.08)", radius: 6 }} />
          {promedio !== undefined && promedio > 0 && <ReferenceLine y={promedio} stroke="#A9C6D3" strokeDasharray="4 4" label={{ value: `promedio ${fmt1(promedio)} L`, fill: "#A9C6D3", fontSize: 10, position: "insideTopLeft" }} />}
          <Bar dataKey="litros" radius={[6, 6, 2, 2]} maxBarSize={38} isAnimationActive={false}>
            {datos.map((d) => <Cell key={d.etiqueta} fill={d.actual ? `url(#barra-actual-${id})` : `url(#barra-${id})`} />)}
            {etiquetas && <LabelList dataKey="litros" position="top" fill="#CFE8F2" fontSize={10} fontWeight={700} formatter={(v: unknown) => (Number(v) > 0 ? fmt1(Number(v)) : "")} />}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Dona({ porcentaje, color, etiqueta, alto = 190 }: { porcentaje: number; color: string; etiqueta: string; alto?: number }) {
  const objetivo = Math.max(0, Math.min(100, porcentaje));
  const p = useValorSuave(objetivo, 900);
  const datos = [{ nombre: "usado", valor: p }, { nombre: "resto", valor: 100 - p }];
  return (
    <div className="dona" style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart><Pie data={datos} dataKey="valor" innerRadius="70%" outerRadius="92%" startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}><Cell fill={color} /><Cell fill="rgba(125,249,255,0.10)" /></Pie></PieChart>
      </ResponsiveContainer>
      <div className="dona-centro"><strong>{Math.round(p)}%</strong><small>{etiqueta}</small></div>
    </div>
  );
}
