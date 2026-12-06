import type { ReactNode } from "react";
import { GotaAnimada } from "./GotaAnimada";
import "../pages/LoginPage.css";

const FOTO_FONDO =
  "https://images.unsplash.com/photo-1438449805896-28a666819a20?auto=format&fit=crop&w=1600&q=80";

type Props = {
  titulo: ReactNode;
  descripcion: string;
  children: ReactNode;
};

export function AuthLayout({ titulo, descripcion, children }: Props) {
  return (
    <div className="lg-screen">
      <section className="lg-hero" style={{ backgroundImage: `url(${FOTO_FONDO})` }}>
        <div className="lg-hero-overlay" />
        <div className="lg-hero-content">
          <div className="lg-brand">
            <div className="lg-brand-logo"><GotaAnimada className="gota-sm" /></div>
            <span>AquaControl</span>
          </div>

          <div className="lg-hero-text">
            <span className="lg-badge"><span className="lg-dot" /> Sistema IoT en tiempo real</span>
            <h2>{titulo}</h2>
            <p>{descripcion}</p>

            <ul className="lg-features">
              <li><span className="lg-feat-icon"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg></span>Caudal en vivo cada segundo</li>
              <li><span className="lg-feat-icon"><svg viewBox="0 0 24 24"><rect x="3" y="10" width="18" height="4" rx="2" /><path d="M12 10V5M9 5h6" /></svg></span>Control remoto de la válvula</li>
              <li><span className="lg-feat-icon"><svg viewBox="0 0 24 24"><path d="M12 3 3 20h18L12 3Z" /><path d="M12 10v4M12 17h.01" /></svg></span>Límite diario y alertas de fugas</li>
            </ul>
          </div>

          <div className="lg-stats">
            <div><strong>~1 s</strong><span>respuesta</span></div>
            <div><strong>24/7</strong><span>monitoreo</span></div>
            <div><strong>TLS</strong><span>cifrado</span></div>
          </div>
        </div>

        <svg className="lg-waves" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true">
          <path className="lg-wave lg-wave-1" d="M0 80c120 30 240 30 360 0s240-30 360 0 240 30 360 0 240-30 360 0v80H0z" />
          <path className="lg-wave lg-wave-2" d="M0 100c120-25 240-25 360 0s240 25 360 0 240-25 360 0 240 25 360 0v60H0z" />
        </svg>
      </section>

      <section className="lg-panel">{children}</section>
    </div>
  );
}

export function AuthCardHead({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <div className="lg-card-head">
      <div className="lg-card-logo">
        <span className="lg-onda" /><span className="lg-onda lg-onda-2" />
        <GotaAnimada className="gota-lg" />
      </div>
      <h1>{titulo}</h1>
      <p>{subtitulo}</p>
    </div>
  );
}

export const Icono = {
  email: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>,
  candado: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>,
  persona: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
  tarjeta: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M15 10h3M15 13h3" /></svg>,
  escudo: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /></svg>,
};

export function BotonOjo({ visible, onClick, disabled }: { visible: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="lg-eye" onClick={onClick} disabled={disabled}
      aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}>
      {visible ? (
        <svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.2 4.1M6.6 6.6C4 8.3 2.5 12 2.5 12S6 19 12 19a9.6 9.6 0 0 0 5.4-1.6" /></svg>
      ) : (
        <svg viewBox="0 0 24 24"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></svg>
      )}
    </button>
  );
}
