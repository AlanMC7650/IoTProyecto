import { useEffect, useState } from "react";
import { GotaAnimada } from "./GotaAnimada";
import "./InstalarApp.css";

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Plataforma = "android" | "ios";

const CLAVE_DESCARTE = "instalar-app:descartado";
const DIAS_SIN_PREGUNTAR = 7;
const EVENTO_ABRIR = "abrir-instalador";

let eventoGuardado: EventoInstalar | null = null;
const avisar = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    eventoGuardado = e as EventoInstalar;
    avisar.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    eventoGuardado = null;
    avisar.forEach((f) => f());
  });
}

const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
const esIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const esAndroid = /Android/i.test(ua);
const esSafariIOS = esIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);

export function yaInstalada() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function descartadaHacePoco() {
  try {
    const t = Number(localStorage.getItem(CLAVE_DESCARTE));
    return t > 0 && Date.now() - t < DIAS_SIN_PREGUNTAR * 86_400_000;
  } catch {
    return false;
  }
}

export const abrirInstalador = () => window.dispatchEvent(new Event(EVENTO_ABRIR));

const IconoCompartir = () => (
  <svg viewBox="0 0 24 24" className="ia-icono-inline" aria-label="Compartir">
    <path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);

const IconoMas = () => (
  <svg viewBox="0 0 24 24" className="ia-icono-inline" aria-label="Agregar">
    <rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" />
  </svg>
);

const IconoMenu = () => (
  <svg viewBox="0 0 24 24" className="ia-icono-inline" aria-label="Menú">
    <circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" />
  </svg>
);

export function InstalarApp() {
  const [abierta, setAbierta] = useState(false);
  const [plataforma, setPlataforma] = useState<Plataforma>(esIOS ? "ios" : "android");
  const [puedeInstalar, setPuedeInstalar] = useState(!!eventoGuardado);
  const [instalando, setInstalando] = useState(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const actualizar = () => setPuedeInstalar(!!eventoGuardado);
    avisar.add(actualizar);
    const abrir = () => setAbierta(true);
    window.addEventListener(EVENTO_ABRIR, abrir);

    let temporizador: ReturnType<typeof setTimeout> | undefined;
    if ((esIOS || esAndroid) && !yaInstalada() && !descartadaHacePoco()) {
      temporizador = setTimeout(() => setAbierta(true), 1200);
    }
    return () => {
      avisar.delete(actualizar);
      window.removeEventListener(EVENTO_ABRIR, abrir);
      clearTimeout(temporizador);
    };
  }, []);

  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && ahoraNo();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierta]);

  function ahoraNo() {
    try { localStorage.setItem(CLAVE_DESCARTE, String(Date.now())); } catch { /* sin almacenamiento */ }
    setAbierta(false);
  }

  async function instalar() {
    if (!eventoGuardado) return;
    setInstalando(true);
    try {
      await eventoGuardado.prompt();
      const { outcome } = await eventoGuardado.userChoice;
      eventoGuardado = null;
      setPuedeInstalar(false);
      if (outcome === "accepted") setListo(true);
    } finally {
      setInstalando(false);
    }
  }

  if (!abierta) return null;

  const seguro = window.isSecureContext;

  return (
    <div className="ia-fondo" onClick={ahoraNo}>
      <div className="ia-ventana" role="dialog" aria-modal="true" aria-labelledby="ia-titulo" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ia-cerrar" onClick={ahoraNo} aria-label="Cerrar">×</button>

        <div className="ia-cabecera">
          <div className="ia-logo"><GotaAnimada className="gota-lg" /></div>
          <h2 id="ia-titulo">{listo ? "¡Listo! Ya está instalada" : "¿Instalar AquaControl en tu celular?"}</h2>
          <p>
            {listo
              ? "Buscala en tu pantalla de inicio con el ícono de la gota."
              : "Abrila desde la pantalla de inicio, a pantalla completa y sin barra del navegador, como cualquier app."}
          </p>
        </div>

        {!listo && (
          <>
            <div className="ia-pestanas" role="tablist">
              <button type="button" role="tab" aria-selected={plataforma === "android"}
                className={plataforma === "android" ? "activa" : ""} onClick={() => setPlataforma("android")}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9h10v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9Z" /><path d="M7 8a5 5 0 0 1 10 0M9.5 5 8 3M14.5 5 16 3M4.5 10v5M19.5 10v5M10 18v3M14 18v3" /></svg>
                Android
              </button>
              <button type="button" role="tab" aria-selected={plataforma === "ios"}
                className={plataforma === "ios" ? "activa" : ""} onClick={() => setPlataforma("ios")}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3c-1 .1-2.2.8-2.8 1.6-.6.7-1 1.8-.9 2.8 1.1 0 2.2-.6 2.8-1.4.6-.8 1-1.9.9-3Z" /><path d="M19 16.5c-.6 1.4-1 2-1.8 3.2-1.1 1.6-2.4 1.6-3.2 1.2-.9-.4-1.6-.4-2.6 0-.9.4-2 .4-3.1-1.2C5.5 16.8 5 12.6 6.9 10.2c1-1.3 2.3-1.8 3.5-1.8 1.1 0 1.8.6 2.8.6s1.6-.6 1.6-.6c1 0 2.2.5 3 1.5-2.7 1.5-2.2 5.3-.1 6.6Z" /></svg>
                iPhone
              </button>
            </div>

            {plataforma === "android" ? (
              <div className="ia-contenido">
                {puedeInstalar ? (
                  <button type="button" className="ia-instalar" onClick={instalar} disabled={instalando}>
                    {instalando ? "Instalando..." : "Instalar ahora"}
                  </button>
                ) : (
                  <ol className="ia-pasos">
                    <li><span>1</span>Abrí esta página en <b>Chrome</b>.</li>
                    <li><span>2</span>Tocá el menú <IconoMenu /> arriba a la derecha.</li>
                    <li><span>3</span>Elegí <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.</li>
                  </ol>
                )}
              </div>
            ) : (
              <div className="ia-contenido">
                <ol className="ia-pasos">
                  {!esSafariIOS && <li><span>1</span>Abrí esta página en <b>Safari</b>.</li>}
                  <li><span>{esSafariIOS ? 1 : 2}</span>Tocá <b>Compartir</b> <IconoCompartir /> en la barra de abajo.</li>
                  <li><span>{esSafariIOS ? 2 : 3}</span>Bajá y elegí <b>“Agregar a pantalla de inicio”</b> <IconoMas />.</li>
                  <li><span>{esSafariIOS ? 3 : 4}</span>Tocá <b>“Agregar”</b> arriba a la derecha.</li>
                </ol>
                {esSafariIOS && <div className="ia-flecha-abajo" aria-hidden="true">↓</div>}
              </div>
            )}

            {!seguro && (
              <p className="ia-aviso">
                Para instalarla, la página tiene que abrirse con <b>https://</b>. Con una dirección <code>http://192.168…</code> el celular no lo permite.
              </p>
            )}
          </>
        )}

        <button type="button" className="ia-ahora-no" onClick={listo ? () => setAbierta(false) : ahoraNo}>
          {listo ? "Cerrar" : "Ahora no"}
        </button>
      </div>
    </div>
  );
}

export function BotonInstalarApp({ className = "" }: { className?: string }) {
  const [visible, setVisible] = useState(() => typeof window !== "undefined" && !yaInstalada());
  useEffect(() => {
    const ocultar = () => setVisible(false);
    window.addEventListener("appinstalled", ocultar);
    return () => window.removeEventListener("appinstalled", ocultar);
  }, []);
  if (!visible) return null;
  return (
    <button type="button" className={`ia-boton ${className}`} onClick={abrirInstalador}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M12 7v7M9 11l3 3 3-3M11 18h2" /></svg>
      Instalar la app en tu celular
    </button>
  );
}
