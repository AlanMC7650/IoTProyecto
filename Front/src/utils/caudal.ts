export const ML_S_POR_L_MIN = 1000 / 60;
export const VASO_ML = 250;

export const aMlS = (litrosPorMinuto: number) => litrosPorMinuto * ML_S_POR_L_MIN;

const num = (v: number, decimales = 0) =>
  v.toLocaleString("es-BO", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

export function textoVaso(mlPorSegundo: number, corto = false): string {
  if (mlPorSegundo < 1) return "No está pasando agua";
  const segundos = VASO_ML / mlPorSegundo;
  const cada = segundos > 120
    ? `${num(segundos / 60, 1)} min`
    : `${num(segundos, segundos < 10 ? 1 : 0)} s`;
  return corto ? `≈ 1 vaso cada ${cada}` : `≈ 1 vaso de agua (250 mL) cada ${cada}`;
}

export function formatoVolumen(litros: number): string {
  if (litros < 10) return `${num(litros * 1000)} mL`;
  return `${num(litros, 1)} L`;
}
