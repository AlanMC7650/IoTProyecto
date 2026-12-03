import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS_COLOR, COLOR_CAUDAL, COLOR_DESTACADO, GRID_COLOR, TEXT_MUTED } from "./palette";
import { conCortes, etiquetaTooltip, formatoEje } from "./ejeTiempo";
import type { PuntoLectura } from "./ejeTiempo";

// Gráficas estilo Power BI: cada una muestra sus valores como etiquetas sobre
// los datos (no hace falta pasar el mouse para leerlas).

const tick = { fill: TEXT_MUTED, fontSize: 11 };
const fmt1 = (v: number) => v.toLocaleString("es-BO", { maximumFractionDigits: 1 });

// --- Caudal en tiempo real: área + etiqueta del máximo y del último valor ---

export function GraficaCaudal({ puntos, alto = 260, umbral }: { puntos: PuntoLectura[]; alto?: number; umbral?: number }) {
  const datos = conCortes(puntos);
  const conValor = puntos.filter((p) => p.caudal !== null);
  const ultimo = conValor[conValor.length - 1];
  const maximo = conValor.reduce<PuntoLectura | null>((m, p) => (m === null || (p.caudal ?? 0) > (m.caudal ?? 0) ? p : m), null);
  const promedio = conValor.length ? conValor.reduce((s, p) => s + (p.caudal ?? 0), 0) / conValor.length : 0;

  return (
    <ResponsiveContainer width="100%" height={alto}>
      <AreaChart data={datos} margin={{ top: 26, right: 34, left: 0, bottom: 2 }}>
        <defs>
          <linearGradient id="relleno-caudal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLOR_CAUDAL} stopOpacity={0.35} />
            <stop offset="100%" stopColor={COLOR_CAUDAL} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID_COLOR} vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={formatoEje(puntos)} minTickGap={48} stroke={AXIS_COLOR} tick={tick} />
        <YAxis stroke={AXIS_COLOR} tick={tick} width={40} domain={[0, (max: number) => Math.max(2, Math.ceil(max * 1.15))]} unit="" />
        <Tooltip formatter={(v) => (v === null ? "—" : `${Number(v).toFixed(2)} L/min`)} labelFormatter={etiquetaTooltip} />
        {conValor.length > 1 && (
          <ReferenceLine y={promedio} stroke={TEXT_MUTED} strokeDasharray="4 4"
            label={{ value: `prom. ${fmt1(promedio)}`, fill: TEXT_MUTED, fontSize: 10, position: "insideBottomLeft" }} />
        )}
        {umbral !== undefined && (
          <ReferenceLine y={umbral} stroke={COLOR_DESTACADO} strokeDasharray="5 4"
            label={{ value: "caudal alto", fill: COLOR_DESTACADO, fontSize: 10, position: "insideTopLeft" }} />
        )}
        <Area type="monotone" dataKey="caudal" name="Caudal" stroke={COLOR_CAUDAL} strokeWidth={2.2} fill="url(#relleno-caudal)" dot={false} connectNulls={false} isAnimationActive={false} />
        {maximo && maximo !== ultimo && (maximo.caudal ?? 0) > 0 && (
          <ReferenceDot x={maximo.t} y={maximo.caudal!} r={4} fill="#fff" stroke={COLOR_DESTACADO} strokeWidth={2}
            label={{ value: `máx ${fmt1(maximo.caudal!)}`, position: "top", fill: COLOR_DESTACADO, fontSize: 11, fontWeight: 700 }} />
        )}
        {ultimo && (
          <ReferenceDot x={ultimo.t} y={ultimo.caudal!} r={5} fill={COLOR_CAUDAL} stroke="#fff" strokeWidth={2}
            label={{ value: fmt1(ultimo.caudal!), position: "top", fill: COLOR_CAUDAL, fontSize: 12, fontWeight: 800 }} />
        )}
      </AreaChart>
    </ResponsiveContainer>
  );
}

// --- Barras de consumo (por hora / por día) con el valor arriba de cada barra ---

export interface BarraConsumo {
  etiqueta: string;
  litros: number;
  // La barra actual (hora o día en curso) va en otro color
  actual?: boolean;
}

export function BarrasConsumo({ datos, alto = 230, etiquetas = true }: { datos: BarraConsumo[]; alto?: number; etiquetas?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} margin={{ top: 22, right: 8, left: 0, bottom: 2 }}>
        <CartesianGrid stroke={GRID_COLOR} vertical={false} />
        <XAxis dataKey="etiqueta" stroke={AXIS_COLOR} tick={tick} interval="preserveStartEnd" minTickGap={6} />
        <YAxis stroke={AXIS_COLOR} tick={tick} width={40} />
        <Tooltip formatter={(v) => [`${Number(v).toFixed(2)} L`, "Consumo"]} cursor={{ fill: "rgba(42,157,143,.06)" }} />
        <Bar dataKey="litros" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={38}>
          {datos.map((d) => (
            <Cell key={d.etiqueta} fill={d.actual ? COLOR_DESTACADO : COLOR_CAUDAL} />
          ))}
          {etiquetas && (
            <LabelList dataKey="litros" position="top" fill="#2B2D42" fontSize={10} fontWeight={700}
              formatter={(v: unknown) => (Number(v) > 0 ? fmt1(Number(v)) : "")} />
          )}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// --- Dona: porcentaje usado del límite diario (o tiempo con la válvula abierta) ---

export function Dona({ porcentaje, color, etiqueta, alto = 190 }: { porcentaje: number; color: string; etiqueta: string; alto?: number }) {
  const p = Math.max(0, Math.min(100, porcentaje));
  const datos = [
    { nombre: "usado", valor: p },
    { nombre: "resto", valor: 100 - p },
  ];
  return (
    <div className="dona" style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={datos} dataKey="valor" innerRadius="68%" outerRadius="92%" startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
            <Cell fill={color} />
            <Cell fill="#E5E9F0" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="dona-centro">
        <strong>{Math.round(p)}%</strong>
        <small>{etiqueta}</small>
      </div>
    </div>
  );
}
