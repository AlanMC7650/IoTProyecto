import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { DispositivosApi } from "../services/dispositivos.service";
import { LecturasApi } from "../services/lecturas.service";
import { escucharDispositivo } from "../services/tiempoReal";
import type { CanalTiempoReal } from "../services/tiempoReal";
import { mensajeError } from "../services/errors";
import type {
  Dispositivo,
  EstadoDispositivo,
  EstadoVivo,
  Evento,
  LecturaCaudal,
  ModoValvula,
  ResumenCaudal,
} from "../types/api";
import type { PuntoLectura } from "./charts/ejeTiempo";
import { BarrasConsumo, GraficaCaudal } from "./charts/GraficasBI";
import type { BarraConsumo } from "./charts/GraficasBI";
import { Kpi, PanelAgua, PanelLed, PanelLimite, PanelValvula } from "./PanelesComponentes";
import type { OrdenPendiente } from "./PanelesComponentes";
import { aguaPct } from "../utils/agua";
import { exportarLecturasCsv } from "../utils/exportLecturas";
import { aInputLocal, haceCuanto } from "../utils/tiempo";
import { aMlS, formatoVolumen, textoVaso } from "../utils/caudal";
import { NumeroAnimado } from "./charts/animacion";
import { TarjetaPlegable } from "./TarjetaPlegable";

type RangoId = "1m" | "10m" | "1h" | "24h" | "personalizado";

const RANGOS: { id: Exclude<RangoId, "personalizado">; label: string; ms: number }[] = [
  { id: "1m", label: "1 min", ms: 60 * 1000 },
  { id: "10m", label: "10 min", ms: 10 * 60 * 1000 },
  { id: "1h", label: "1 h", ms: 60 * 60 * 1000 },
  { id: "24h", label: "24 h", ms: 24 * 60 * 60 * 1000 },
];

// El ESP32 manda un pulso cada ~1 s y una lectura cada 5 s: en línea si lo
// último que llegó tiene menos de 15 s
const MS_EN_LINEA = 15_000;
// Resumen, eventos y consumo histórico se recalculan cada minuto
const REFRESCO_RESUMEN_MS = 60_000;
// Segundos entre lecturas guardadas, para sumar el tiempo con la válvula cerrada
const SEGUNDOS_POR_LECTURA = 5;
// Si el ESP32 no confirma una orden en este tiempo, se deja de mostrar "Abriendo…"
const MS_ORDEN_PENDIENTE = 12_000;
// Caudal a partir del cual el LED se pone rojo (igual que ESP32/main.py)
const CAUDAL_ALTO = 8;
// El sensor de agua T1592 todavía no está instalado: su panel queda oculto.
const MOSTRAR_SENSOR_AGUA = false;

const HORA_MS = 60 * 60 * 1000;
const DIAS_HISTORIAL = 7;
const TEXTO_RANGO: Record<Exclude<RangoId, "personalizado">, string> = {
  "1m": "el último minuto",
  "10m": "los últimos 10 min",
  "1h": "la última hora",
  "24h": "las últimas 24 h",
};

// Suma una lectura del tiempo real al resumen del rango, así se actualiza al
// instante sin pedirle nada al Back. Cada minuto se vuelve a pedir el resumen exacto.
function sumarLectura(r: ResumenCaudal, l: LecturaCaudal, pulsosPorLitro: number): ResumenCaudal {
  const caudal = Number(l.caudal_lmin);
  const cantidad = r.cantidad_lecturas + 1;
  const segundos_cerrada = r.segundos_valvula_cerrada + (l.valvula_abierta === false ? SEGUNDOS_POR_LECTURA : 0);
  return {
    ...r,
    cantidad_lecturas: cantidad,
    caudal_promedio: (r.caudal_promedio * r.cantidad_lecturas + caudal) / cantidad,
    caudal_maximo: Math.max(r.caudal_maximo, caudal),
    litros_consumidos: r.litros_consumidos + Number(l.pulsos) / pulsosPorLitro,
    nivel_agua_maximo: l.nivel_agua === null ? r.nivel_agua_maximo : Math.max(r.nivel_agua_maximo ?? 0, l.nivel_agua),
    lecturas_con_fuga: r.lecturas_con_fuga + (l.fuga ? 1 : 0),
    segundos_valvula_cerrada: segundos_cerrada,
    minutos_valvula_cerrada: Math.round(segundos_cerrada / 60),
  };
}

// Hasta 30 minutos se dibuja cada lectura. En rangos más largos el Back
// promedia por intervalos para no dibujar miles de puntos.
const SIN_AGRUPAR_HASTA_MS = 30 * 60 * 1000;
const MAX_PUNTOS = 400;
const INTERVALOS_S = [10, 30, 60, 120, 300, 600, 1800, 3600, 7200, 21600, 86400];

const TEXTO_EVENTO: Record<Evento["tipo"], string> = {
  FUGA: "Fuga",
  LIMITE: "Límite",
  FLUJO_CONTINUO: "Flujo continuo",
  VALVULA: "Válvula",
};

function intervaloPara(duracionMs: number): number | undefined {
  if (duracionMs <= SIN_AGRUPAR_HASTA_MS) return undefined;
  const segundos = duracionMs / 1000;
  return INTERVALOS_S.find((i) => segundos / i <= MAX_PUNTOS) ?? INTERVALOS_S[INTERVALOS_S.length - 1];
}

function aPunto(l: LecturaCaudal): PuntoLectura {
  return {
    t: new Date(l.fecha_medicion).getTime(),
    caudal: Number(l.caudal_lmin),
    volumen: Number(l.volumen_l),
    agua: aguaPct(l.nivel_agua),
    valvula: l.valvula_abierta === null ? null : l.valvula_abierta ? 1 : 0,
    ledBrillo: l.led_brillo,
    ledEstado: l.led_estado,
  };
}

function vivoAPunto(v: EstadoVivo): PuntoLectura {
  return {
    t: new Date(v.fecha).getTime(),
    caudal: Number(v.caudal_lmin),
    volumen: Number(v.volumen_l),
    agua: aguaPct(v.nivel_agua),
    valvula: v.valvula_abierta === null ? null : v.valvula_abierta ? 1 : 0,
    ledBrillo: v.led_brillo,
    ledEstado: v.led_estado,
  };
}

// Litros por hora de los últimos 7 días (un mapa: inicio de la hora -> litros)
type ConsumoPorHora = Map<number, number>;

function inicioHora(t: number) {
  return Math.floor(t / HORA_MS) * HORA_MS;
}

function barrasPorHora(consumo: ConsumoPorHora, ahora: number): BarraConsumo[] {
  const actual = inicioHora(ahora);
  return Array.from({ length: 24 }, (_, i) => {
    const t = actual - (23 - i) * HORA_MS;
    return {
      etiqueta: `${String(new Date(t).getHours()).padStart(2, "0")}h`,
      litros: consumo.get(t) ?? 0,
      actual: t === actual,
    };
  });
}

function barrasPorDia(consumo: ConsumoPorHora, ahora: number): BarraConsumo[] {
  const hoy = new Date(ahora);
  hoy.setHours(0, 0, 0, 0);
  const dias = Array.from({ length: DIAS_HISTORIAL }, (_, i) => {
    const d = new Date(hoy);
    d.setDate(d.getDate() - (DIAS_HISTORIAL - 1 - i));
    return d;
  });
  const fmt = new Intl.DateTimeFormat("es-BO", { weekday: "short", day: "2-digit" });
  return dias.map((d, i) => {
    const desde = d.getTime();
    const hasta = i === dias.length - 1 ? Infinity : dias[i + 1].getTime();
    let litros = 0;
    for (const [t, l] of consumo) if (t >= desde && t < hasta) litros += l;
    return { etiqueta: i === dias.length - 1 ? "Hoy" : fmt.format(d), litros, actual: i === dias.length - 1 };
  });
}

interface Props {
  dispositivo: Dispositivo;
  onActualizado?: (dispositivo: Dispositivo) => void;
  onDesvinculado?: (id_dispositivo: number) => void;
  // El superadmin mirando el dispositivo de otro usuario: ve y exporta, pero no
  // cambia la válvula, el límite ni la configuración
  soloLectura?: boolean;
}

export function DispositivoDashboard({ dispositivo, onActualizado, onDesvinculado, soloLectura = false }: Props) {
  const { id_dispositivo } = dispositivo;
  const pulsosPorLitro = Number(dispositivo.pulsos_por_litro);

  const [rangoId, setRangoId] = useState<RangoId>("1m");
  const [desdeInput, setDesdeInput] = useState(() => aInputLocal(new Date(Date.now() - 60 * 60 * 1000)));
  const [hastaInput, setHastaInput] = useState(() => aInputLocal(new Date()));
  const [personalizado, setPersonalizado] = useState<{ desde: string; hasta: string } | null>(null);

  const [puntos, setPuntos] = useState<PuntoLectura[]>([]);
  // Pulsos en vivo posteriores a la última lectura guardada (cola de la gráfica)
  const [puntosVivos, setPuntosVivos] = useState<PuntoLectura[]>([]);
  const [ultima, setUltima] = useState<LecturaCaudal | null>(null);
  const [vivo, setVivo] = useState<EstadoVivo | null>(null);
  const [estado, setEstado] = useState<EstadoDispositivo | null>(null);
  const [resumen, setResumen] = useState<ResumenCaudal | null>(null);
  const [consumo, setConsumo] = useState<ConsumoPorHora>(new Map());
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [pendiente, setPendiente] = useState<OrdenPendiente | null>(null);
  const [conectado, setConectado] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

  const [mostrarConfig, setMostrarConfig] = useState(false);
  const [nombre, setNombre] = useState(dispositivo.nombre);
  const [pplInput, setPplInput] = useState(String(pulsosPorLitro));
  const [guardando, setGuardando] = useState(false);

  const rangoVivo = RANGOS.find((r) => r.id === rangoId);
  const rangoVivoRef = useRef(rangoVivo);
  rangoVivoRef.current = rangoVivo;
  const recargarRef = useRef<() => void>(() => undefined);
  const pplRef = useRef(pulsosPorLitro);
  pplRef.current = pulsosPorLitro;
  const canalRef = useRef<CanalTiempoReal | null>(null);
  const valvulaAbiertaRef = useRef<boolean | null>(null);

  function ventanaActual(): { desde: Date; hasta: Date | null } | null {
    if (rangoVivo) return { desde: new Date(Date.now() - rangoVivo.ms), hasta: null };
    if (!personalizado) return null;
    return { desde: new Date(personalizado.desde), hasta: new Date(personalizado.hasta) };
  }

  async function cargarConsumo() {
    const desde = new Date(inicioHora(Date.now()) - DIAS_HISTORIAL * 24 * HORA_MS);
    const filas = await LecturasApi.listar(id_dispositivo, { desde: desde.toISOString(), agrupar_s: 3600 });
    const mapa: ConsumoPorHora = new Map();
    for (const f of filas) mapa.set(inicioHora(new Date(f.fecha_medicion).getTime()), Number(f.pulsos) / pplRef.current);
    setConsumo(mapa);
  }

  async function cargarResumenYEventos() {
    const ventana = ventanaActual();
    const [res, evs, est] = await Promise.all([
      ventana
        ? LecturasApi.resumen(id_dispositivo, { desde: ventana.desde.toISOString(), hasta: ventana.hasta?.toISOString() })
        : Promise.resolve(null),
      DispositivosApi.eventos(id_dispositivo, 8),
      DispositivosApi.estado(id_dispositivo),
      cargarConsumo(),
    ]);
    setResumen(res);
    setEventos(evs);
    setEstado(est);
  }

  // Carga completa del rango (al entrar, al cambiar de rango y al reconectar)
  async function recargar() {
    setError(null);
    try {
      const ventana = ventanaActual();
      const [ult] = await Promise.all([
        LecturasApi.ultima(id_dispositivo),
        cargarResumenYEventos(),
        (async () => {
          if (!ventana) return setPuntos([]);
          const duracion = (ventana.hasta?.getTime() ?? Date.now()) - ventana.desde.getTime();
          const lecturas = await LecturasApi.listar(id_dispositivo, {
            desde: ventana.desde.toISOString(),
            hasta: ventana.hasta?.toISOString(),
            agrupar_s: intervaloPara(duracion),
          });
          setPuntos(lecturas.map(aPunto));
        })(),
      ]);
      setUltima(ult);
    } catch (err) {
      setError(mensajeError(err, "No se pudieron cargar las lecturas"));
    } finally {
      setCargando(false);
    }
  }
  recargarRef.current = recargar;

  useEffect(() => {
    setCargando(true);
    setPuntos([]);
    setPuntosVivos([]);
    void recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id_dispositivo, rangoId, personalizado]);

  // Tiempo real por WebSocket
  useEffect(() => {
    let primera = true;
    const canal = escucharDispositivo(id_dispositivo, {
      onConectado: () => {
        setConectado(true);
        if (!primera) recargarRef.current();
        primera = false;
      },
      onDesconectado: () => setConectado(false),
      onVivo: (v, nuevoEstado) => {
        setVivo(v);
        setEstado(nuevoEstado);
        // El ESP32 ya hace lo que se le pidió: se termina la transición
        setPendiente((p) => (p && p.abrir !== null && v.valvula_abierta === p.abrir ? null : p));
        const rango = rangoVivoRef.current;
        if (rango && rango.ms <= SIN_AGRUPAR_HASTA_MS) {
          const punto = vivoAPunto(v);
          setPuntosVivos((prev) => [...prev.filter((p) => p.t < punto.t).slice(-180), punto]);
        }
      },
      onEstado: (nuevoEstado) => {
        setEstado(nuevoEstado);
        DispositivosApi.eventos(id_dispositivo, 8).then(setEventos).catch(() => undefined);
      },
      onLectura: ({ lectura, estado: nuevoEstado }) => {
        setUltima(lectura);
        setEstado((anterior) => {
          if (anterior?.motivo !== nuevoEstado.motivo || anterior?.fugas_pendientes !== nuevoEstado.fugas_pendientes) {
            DispositivosApi.eventos(id_dispositivo, 8).then(setEventos).catch(() => undefined);
          }
          return nuevoEstado;
        });
        // Consumo por hora: se suma al instante
        const litros = Number(lectura.pulsos) / pplRef.current;
        const hora = inicioHora(new Date(lectura.fecha_medicion).getTime());
        setConsumo((c) => new Map(c).set(hora, (c.get(hora) ?? 0) + litros));

        const rango = rangoVivoRef.current;
        if (!rango) return;
        setResumen((r) => (r ? sumarLectura(r, lectura, pplRef.current) : r));
        const punto = aPunto(lectura);
        setPuntos((prev) => {
          const minimo = Date.now() - rango.ms;
          return [...prev.filter((p) => p.t >= minimo && p.t < punto.t), punto];
        });
      },
    });
    canalRef.current = canal;
    return () => {
      canal.cerrar();
      canalRef.current = null;
    };
  }, [id_dispositivo]);

  // Reloj para "en línea", vencer la orden pendiente y refrescar el resumen
  useEffect(() => {
    const reloj = setInterval(() => {
      setAhora(Date.now());
      setPendiente((p) => (p && Date.now() - p.desde > MS_ORDEN_PENDIENTE ? null : p));
    }, 1000);
    const resumenTimer = setInterval(() => {
      if (document.visibilityState === "visible") cargarResumenYEventos().catch(() => undefined);
    }, REFRESCO_RESUMEN_MS);
    return () => {
      clearInterval(reloj);
      clearInterval(resumenTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id_dispositivo, rangoId, personalizado]);

  async function accion(fn: () => Promise<void>, mensaje: string) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(mensajeError(err, mensaje));
    }
  }

  function onAplicarPersonalizado(e: FormEvent) {
    e.preventDefault();
    const desde = new Date(desdeInput);
    const hasta = new Date(hastaInput);
    if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime()) || desde >= hasta) {
      setError("El rango personalizado necesita una fecha “desde” anterior a “hasta”");
      return;
    }
    setPersonalizado({ desde: desde.toISOString(), hasta: hasta.toISOString() });
  }

  async function onExportar() {
    const ventana = ventanaActual();
    if (!ventana) return;
    setExportando(true);
    await accion(async () => {
      const lecturas = await LecturasApi.listarTodas(
        id_dispositivo,
        ventana.desde.toISOString(),
        (ventana.hasta ?? new Date()).toISOString()
      );
      if (lecturas.length === 0) throw new Error();
      exportarLecturasCsv(dispositivo.nombre, lecturas);
    }, "No hay lecturas en el rango para exportar");
    setExportando(false);
  }

  async function onGuardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    await accion(async () => {
      onActualizado?.(await DispositivosApi.actualizar(id_dispositivo, { nombre, pulsos_por_litro: Number(pplInput) }));
    }, "No se pudo guardar el dispositivo");
    setGuardando(false);
  }

  const onGuardarLimite = (litros: number | null) =>
    accion(async () => {
      onActualizado?.(await DispositivosApi.actualizar(id_dispositivo, { limite_diario_l: litros }));
      setEstado(await DispositivosApi.estado(id_dispositivo));
    }, "No se pudo guardar el límite");

  // La orden va por el WebSocket (si está conectado) o por la API REST
  const onModo = (modo: ModoValvula) =>
    accion(async () => {
      setPendiente({ modo, desde: Date.now(), abrir: null });
      const canal = canalRef.current;
      const nuevo = canal?.conectado()
        ? await canal.valvula(modo)
        : await DispositivosApi.cambiarValvula(id_dispositivo, modo);
      setEstado(nuevo);
      const abrir = nuevo.valvula === "abrir";
      // Si el ESP32 ya está así (p. ej. "Automático" con la válvula abierta) no hay transición
      setPendiente(valvulaAbiertaRef.current === abrir ? null : { modo, desde: Date.now(), abrir });
    }, "No se pudo cambiar la válvula");

  const onConfirmarFuga = () =>
    accion(async () => {
      setEstado(await DispositivosApi.atenderFugas(id_dispositivo));
    }, "No se pudo confirmar la fuga");

  async function onDesvincular() {
    if (!window.confirm(`¿Desvincular “${dispositivo.nombre}”? Se borran todas sus lecturas y eventos. El ESP32 vuelve a mostrar su código para vincularlo de nuevo.`)) return;
    await accion(async () => {
      await DispositivosApi.desvincular(id_dispositivo);
      onDesvinculado?.(id_dispositivo);
    }, "No se pudo desvincular el dispositivo");
  }

  // --- Valores derivados ---
  const ultimaT = Math.max(ultima ? new Date(ultima.fecha_medicion).getTime() : 0, vivo ? new Date(vivo.fecha).getTime() : 0);
  const enVivo = ultimaT > 0 && ahora - ultimaT < MS_EN_LINEA;
  // Lo más reciente entre el pulso en vivo y la última lectura guardada
  const vivoMasNuevo = vivo !== null && (!ultima || new Date(vivo.fecha) >= new Date(ultima.fecha_medicion));
  const caudalAhora = vivoMasNuevo ? Number(vivo!.caudal_lmin) : ultima ? Number(ultima.caudal_lmin) : 0;
  const valvulaAbierta = vivoMasNuevo ? vivo!.valvula_abierta : ultima?.valvula_abierta ?? null;
  const ledEstado = vivoMasNuevo ? vivo!.led_estado : ultima?.led_estado ?? null;
  const ledBrillo = (vivoMasNuevo ? vivo!.led_brillo : ultima?.led_brillo) ?? 0;
  valvulaAbiertaRef.current = valvulaAbierta;
  const nivelAgua = vivoMasNuevo ? vivo!.nivel_agua : ultima?.nivel_agua ?? null;

  // Donde hay pulsos en vivo (uno por segundo) se usan esos; antes, las lecturas
  // guardadas (una cada 5 s). Así la línea no "salta" cuando llega una lectura.
  const puntosGrafica = useMemo(() => {
    if (puntosVivos.length === 0) return puntos;
    const desde = puntosVivos[0].t;
    return [...puntos.filter((p) => p.t < desde), ...puntosVivos];
  }, [puntos, puntosVivos]);
  const porHora = useMemo(() => barrasPorHora(consumo, ahora), [consumo, Math.floor(ahora / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const porDia = useMemo(() => barrasPorDia(consumo, ahora), [consumo, Math.floor(ahora / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const horasCompletas = porHora.filter((h) => !h.actual);
  const promedioHora = horasCompletas.length ? horasCompletas.reduce((s, h) => s + h.litros, 0) / horasCompletas.length : 0;
  const total24h = porHora.reduce((s, h) => s + h.litros, 0);
  const totalSemana = porDia.reduce((s, d) => s + d.litros, 0);
  const diasConConsumo = porDia.filter((d) => !d.actual && d.litros > 0);
  const promedioDiario = diasConConsumo.length ? diasConConsumo.reduce((s, d) => s + d.litros, 0) / diasConConsumo.length : 0;
  const consumoHoy = estado?.consumo_hoy_l ?? porDia[porDia.length - 1]?.litros ?? 0;
  const variacion = promedioDiario > 0 ? ((consumoHoy - promedioDiario) / promedioDiario) * 100 : null;
  const pendientesFuga = estado?.fugas_pendientes ?? 0;
  const caudalMlS = enVivo ? aMlS(caudalAhora) : 0;
  const mlAhora = caudalMlS;

  const faltaRango = rangoId === "personalizado" && !personalizado;
  const sinDatos = faltaRango
    ? "Elegí las fechas y tocá “Ver rango”."
    : cargando
      ? "Cargando..."
      : ultima
        ? "No hay lecturas en este rango."
        : "Todavía no llegaron lecturas. Cuando el ESP32 empiece a enviar, la gráfica se actualiza sola.";

  return (
    <section className="serie-dashboard">
      <header className="dispositivo-header">
        <div>
          <h2>{dispositivo.nombre}</h2>
          <p className="serie-descripcion">
            <span className={`chip-estado ${enVivo ? "ok" : ""}`}>
              <span className={`punto-estado ${enVivo ? "en-linea" : ""}`} />
              {enVivo ? "ESP32 en línea" : ultima ? `Desconectado · ${haceCuanto(ultima.fecha_medicion)}` : "Sin datos todavía"}
            </span>
            <span className={`chip-estado ${conectado ? "ok" : ""}`} title="Canal WebSocket entre el servidor y este navegador">
              {conectado ? "⚡ WebSocket activo" : "Reconectando WebSocket…"}
            </span>
            {vivo && enVivo && <span className="chip-estado">Actualizado {haceCuanto(vivo.fecha)}</span>}
          </p>
        </div>
        {soloLectura ? (
          <span className="etiqueta-solo-lectura">Vista de administrador · solo lectura</span>
        ) : (
          <button type="button" className="btn-secundario" onClick={() => setMostrarConfig((v) => !v)} aria-expanded={mostrarConfig}>
            {mostrarConfig ? "Cerrar configuración" : "⚙ Configuración"}
          </button>
        )}
      </header>

      {mostrarConfig && !soloLectura && (
        <div className="panel">
          <form className="generar-form" onSubmit={onGuardar}>
            <label>
              Nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={100} required />
            </label>
            <label>
              Pulsos por litro
              <input type="number" min={0.001} step="any" value={pplInput} onChange={(e) => setPplInput(e.target.value)} required />
            </label>
            <button type="submit" disabled={guardando}>{guardando ? "Guardando..." : "Guardar cambios"}</button>
          </form>
          <div className="panel-acciones">
            <button type="button" className="btn-peligro" onClick={onDesvincular}>Desvincular dispositivo</button>
          </div>
        </div>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}
      {pendientesFuga > 0 && (
        <p className="banner-alerta" role="alert">
          <strong>Fuga detectada.</strong> La válvula permanece cerrada hasta que confirmes que la revisaste.
          {!soloLectura && <button type="button" onClick={onConfirmarFuga}>Ya revisé la fuga</button>}
        </p>
      )}

      {/* Fila de KPIs */}
      <div className="kpis">
        <Kpi destacada titulo="Caudal ahora" icono="≈"
          valor={enVivo ? <NumeroAnimado valor={mlAhora} /> : "—"} unidad="mL/s"
          detalle={enVivo ? (caudalAhora > CAUDAL_ALTO ? "Caudal alto" : textoVaso(mlAhora, true)) : "Sin conexión"} />
        <Kpi titulo="Consumo de hoy" icono="💧" valor={<NumeroAnimado valor={consumoHoy} decimales={1} />} unidad="L"
          tendencia={variacion !== null && (
            <span className={`tendencia ${variacion > 0 ? "sube" : "baja"}`}>{variacion > 0 ? "▲" : "▼"} {Math.abs(variacion).toFixed(0)} %</span>
          )}
          detalle={variacion !== null ? "vs. promedio diario" : estado?.limite_diario_l ? `de ${estado.limite_diario_l} L` : "sin límite diario"} />
        <Kpi titulo="Últimos 7 días" icono="📅" valor={<NumeroAnimado valor={totalSemana} decimales={1} />} unidad="L"
          detalle={promedioDiario > 0 ? `prom. ${promedioDiario.toFixed(1)} L/día` : "acumulado"} />
        <Kpi titulo="Máximo del rango" icono="▲" valor={resumen ? <NumeroAnimado valor={aMlS(resumen.caudal_maximo)} /> : "—"} unidad="mL/s"
          detalle={resumen ? `promedio ${aMlS(resumen.caudal_promedio).toFixed(0)} mL/s` : " "} />
        <Kpi titulo="Válvula" icono="⏻"
          valor={<span className={`kpi-valvula ${valvulaAbierta === null ? "" : valvulaAbierta ? "abierta" : "cerrada"}`}>{valvulaAbierta === null ? "—" : valvulaAbierta ? "Abierta" : "Cerrada"}</span>}
          detalle={resumen ? `cerrada ${resumen.minutos_valvula_cerrada} min en el rango` : " "} />
      </div>

      <div className="bi-grid">
        {/* Caudal en tiempo real */}
        <article className="bi-card bi-ancha">
          <header className="bi-card-header">
            <div>
              <h3>Caudal en tiempo real <span className="etiqueta-sensor">YF-S201</span></h3>
              <p>{rangoVivo && rangoVivo.ms <= SIN_AGRUPAR_HASTA_MS ? "Se actualiza cada segundo" : "Promedios por intervalo"} · mililitros por segundo (mL/s)</p>
            </div>
            <div className="segmentado" role="group" aria-label="Rango de tiempo">
              {RANGOS.map((r) => (
                <button key={r.id} type="button" className={r.id === rangoId ? "activa" : ""} aria-pressed={r.id === rangoId} onClick={() => setRangoId(r.id)}>
                  {r.label}
                </button>
              ))}
              <button type="button" className={rangoId === "personalizado" ? "activa" : ""} aria-pressed={rangoId === "personalizado"} onClick={() => setRangoId("personalizado")}>
                Personalizado
              </button>
              <button type="button" className="btn-exportar" disabled={exportando || faltaRango} onClick={onExportar}>
                {exportando ? "Exportando..." : "⤓ CSV"}
              </button>
            </div>
          </header>
          {rangoId === "personalizado" && (
            <form className="generar-form rango-form" onSubmit={onAplicarPersonalizado}>
              <label>
                Desde
                <input type="datetime-local" value={desdeInput} onChange={(e) => setDesdeInput(e.target.value)} required />
              </label>
              <label>
                Hasta
                <input type="datetime-local" value={hastaInput} onChange={(e) => setHastaInput(e.target.value)} required />
              </label>
              <button type="submit">Ver rango</button>
            </form>
          )}
          {/* Lectura grande y fácil de entender */}
          <div className={`caudal-lectura ${enVivo && mlAhora >= 1 ? "corriendo" : ""}`}>
            <div className="caudal-lectura-valor">
              <span className="caudal-gota" aria-hidden="true" />
              <strong>{enVivo ? <NumeroAnimado valor={mlAhora} /> : "—"}</strong>
              <small>mL por segundo</small>
            </div>
            <span className="caudal-lectura-texto">{enVivo ? textoVaso(mlAhora) : "Esperando datos del ESP32"}</span>
            {resumen && (
              <span className="caudal-lectura-total">
                Usado en {rangoVivo ? TEXTO_RANGO[rangoVivo.id] : "el rango"}:{" "}
                <b>{formatoVolumen(resumen.litros_consumidos)}</b>
              </span>
            )}
          </div>
          <div className="panel-grafica">
            {puntosGrafica.length === 0
              ? <p className="muted">{sinDatos}</p>
              : <GraficaCaudal puntos={puntosGrafica} umbral={CAUDAL_ALTO} ventanaMs={rangoVivo?.ms} enVivo={enVivo} />}
          </div>
          {resumen && (
            <footer className="bi-pie">
              <span><b>{formatoVolumen(resumen.litros_consumidos)}</b> en el rango</span>
              <span><b>{aMlS(resumen.caudal_promedio).toFixed(0)} mL/s</b> promedio</span>
              <span><b>{resumen.cantidad_lecturas}</b> lecturas guardadas</span>
              {ultima && <span><b>{formatoVolumen(Number(ultima.volumen_l))}</b> desde que se encendió</span>}
            </footer>
          )}
        </article>

        <PanelLimite estado={estado} onGuardarLimite={soloLectura ? undefined : onGuardarLimite} />

        {/* Consumo por hora */}
        <TarjetaPlegable
          id="consumo-hora"
          className="bi-ancha"
          titulo="Consumo por hora"
          subtitulo={<>Litros en cada hora de las últimas 24 h · <span className="texto-destacado">■</span> hora actual</>}
          resumen={<>Total 24 h: <b>{formatoVolumen(total24h)}</b></>}
        >
          <BarrasConsumo datos={porHora} promedio={promedioHora} />
        </TarjetaPlegable>

        <PanelValvula
          abierta={valvulaAbierta} enVivo={enVivo} estado={estado} resumen={resumen} pendiente={pendiente}
          onModo={soloLectura ? undefined : onModo}
          onConfirmarFuga={soloLectura ? undefined : onConfirmarFuga}
          puntos={puntos} sinDatos={sinDatos}
        />

        {/* Consumo por día */}
        <TarjetaPlegable
          id="consumo-dia"
          className="bi-ancha"
          titulo="Consumo por día"
          subtitulo={`Últimos ${DIAS_HISTORIAL} días · litros`}
          resumen={<>Total 7 días: <b>{formatoVolumen(totalSemana)}</b></>}
        >
          <BarrasConsumo datos={porDia} alto={210} promedio={promedioDiario} />
        </TarjetaPlegable>

        <PanelLed estadoLed={ledEstado} brillo={ledBrillo} enVivo={enVivo} />

        {MOSTRAR_SENSOR_AGUA && (
          <PanelAgua pct={enVivo ? aguaPct(nivelAgua) : null} estado={estado} puntos={puntos} sinDatos={sinDatos}
            onConfirmarFuga={soloLectura ? undefined : onConfirmarFuga} />
        )}

        <article className="bi-card bi-completa eventos">
          <header>
            <h3>Eventos recientes</h3>
            <p>Fugas, límites alcanzados y cambios de válvula</p>
          </header>
          {eventos.length === 0 ? (
            <p className="muted">Sin eventos: no hubo fugas, límites alcanzados ni cambios de válvula.</p>
          ) : (
            <ul>
              {eventos.map((ev) => (
                <li key={ev.id_evento}>
                  <span className={`evento-tipo ${ev.tipo.toLowerCase()}`}>{TEXTO_EVENTO[ev.tipo]}</span>
                  <span>{ev.detalle}</span>
                  <span className="muted">
                    {haceCuanto(ev.fecha)}
                    {ev.tipo === "FUGA" && (ev.atendido ? " · confirmada" : " · sin confirmar")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}
