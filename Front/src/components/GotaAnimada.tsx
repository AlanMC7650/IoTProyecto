import { useId } from "react";
import "../pages/LoginPage.css";

const FORMA_GOTA = "M12 1.5c-3.4 4.4-7 8.4-7 12.3a7 7 0 0 0 14 0c0-3.9-3.6-7.9-7-12.3Z";
const OLA = "M0 0q3-1.6 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0V14H0Z";

export function GotaAnimada({ className }: { className: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div className={`gota ${className}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <clipPath id={`clip-${id}`}><path d={FORMA_GOTA} /></clipPath>
          <linearGradient id={`agua-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7DF9FF" />
            <stop offset="1" stopColor="#0077B6" />
          </linearGradient>
        </defs>
        <path d={FORMA_GOTA} className="gota-vidrio" />
        <g clipPath={`url(#clip-${id})`}>
          <g className="gota-nivel">
            <g transform="translate(0 11)"><path d={OLA} className="gota-ola gota-ola-2" /></g>
            <g transform="translate(0 12.5)"><path d={OLA} fill={`url(#agua-${id})`} className="gota-ola gota-ola-1" /></g>
          </g>
          <circle cx="9" cy="16" r=".9" className="gota-burbuja b1" />
          <circle cx="14" cy="18" r=".6" className="gota-burbuja b2" />
          <circle cx="12" cy="17" r=".5" className="gota-burbuja b3" />
        </g>
        <path d={FORMA_GOTA} className="gota-borde" />
        <path d="M8.6 12.5c.2-1.6 1-3 2-4.4" className="gota-brillo" />
      </svg>
    </div>
  );
}
