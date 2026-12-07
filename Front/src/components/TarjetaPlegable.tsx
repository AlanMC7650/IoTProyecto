import { useId, useState } from "react";
import type { ReactNode } from "react";

export function TarjetaPlegable({
  id, titulo, subtitulo, resumen, className = "", children,
}: {
  id: string;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  resumen?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const clave = `tarjeta-plegada:${id}`;
  const idCuerpo = useId();
  const [abierta, setAbierta] = useState(() => {
    try { return localStorage.getItem(clave) !== "1"; } catch { return true; }
  });

  function alternar() {
    setAbierta((a) => {
      try { localStorage.setItem(clave, a ? "1" : "0"); } catch { /* sin almacenamiento */ }
      return !a;
    });
  }

  return (
    <article className={`bi-card plegable ${abierta ? "abierta" : "plegada"} ${className}`}>
      <header className="bi-card-header plegable-cabecera" onClick={alternar}>
        <div>
          <h3>
            <button type="button" className="plegable-boton" aria-expanded={abierta} aria-controls={idCuerpo}>
              {titulo}
            </button>
          </h3>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        <div className="plegable-derecha">
          {resumen && <span className="plegable-resumen">{resumen}</span>}
          <span className="plegable-flecha" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </div>
      </header>
      <div className="plegable-cuerpo" id={idCuerpo}>
        <div className="plegable-interior">{children}</div>
      </div>
    </article>
  );
}
