import { useEffect, useRef, useState } from "react";

const prefiereMenosMovimiento = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function useFotogramas(activo: boolean, fps = 30) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return;
    const paso = 1000 / (prefiereMenosMovimiento() ? Math.min(fps, 2) : fps);
    let id = 0;
    let ultimo = 0;
    const bucle = (ts: number) => {
      if (ts - ultimo >= paso) {
        ultimo = ts;
        setAhora(Date.now());
      }
      id = requestAnimationFrame(bucle);
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
  }, [activo, fps]);
  return ahora;
}

export const suavizar = (k: number) => 1 - Math.pow(1 - Math.min(Math.max(k, 0), 1), 3);

export function useValorSuave(objetivo: number, duracion = 700) {
  const [valor, setValor] = useState(objetivo);
  const actual = useRef(objetivo);
  useEffect(() => {
    if (prefiereMenosMovimiento()) {
      actual.current = objetivo;
      setValor(objetivo);
      return;
    }
    const desde = actual.current;
    const inicio = performance.now();
    let id = 0;
    const paso = (ts: number) => {
      const k = suavizar((ts - inicio) / duracion);
      actual.current = desde + (objetivo - desde) * k;
      setValor(actual.current);
      if (k < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [objetivo, duracion]);
  return valor;
}

export function NumeroAnimado({ valor, decimales = 0, duracion = 700 }: { valor: number; decimales?: number; duracion?: number }) {
  const [mostrado, setMostrado] = useState(valor);
  const actual = useRef(valor);

  useEffect(() => {
    if (prefiereMenosMovimiento()) {
      actual.current = valor;
      setMostrado(valor);
      return;
    }
    const desde = actual.current;
    const inicio = performance.now();
    let id = 0;
    const paso = (ts: number) => {
      const k = suavizar((ts - inicio) / duracion);
      actual.current = desde + (valor - desde) * k;
      setMostrado(actual.current);
      if (k < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor, duracion]);

  return <>{mostrado.toLocaleString("es-BO", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}</>;
}
