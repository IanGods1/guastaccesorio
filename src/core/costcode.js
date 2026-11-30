// Código de costo: el precio de costo se muestra con letras para que quien no conoce la clave no lo entienda.
// Cada letra de SUMEXICANO vale un número (posición 0 a 9):
//   S=0 U=1 M=2 E=3 X=4 I=5 C=6 A=7 N=8 O=9
// Es solo una forma de disimular el costo, no una protección fuerte: el costo en número sigue guardado aparte,
// solo para el administrador.
export const COST_KEY = 'SUMEXICANO';

const toLetter = Object.fromEntries([...COST_KEY].map((l, i) => [String(i), l]));
const toDigit = Object.fromEntries([...COST_KEY].map((l, i) => [l, String(i)]));

/** 15 → "UI"; 49.5 → "XO.I"; 0, vacío o inválido → "". Se redondea a centavos. */
export function encodeCost(n) {
  const v = Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(v) || v <= 0) return '';
  return String(v).replace(/\d/g, (d) => toLetter[d]);
}

/** "UI" → 15; "xo.i" → 49.5; si no es un código válido → null. */
export function decodeCost(code) {
  const s = String(code ?? '').toUpperCase().replace(/\s+/g, '');
  if (!/^[SUMEXICANO]+(\.[SUMEXICANO]{1,2})?$/.test(s)) return null;
  const n = Number(s.replace(/[A-Z]/g, (l) => toDigit[l]));
  return Number.isFinite(n) ? n : null;
}

/** ¿Lo escrito parece un código de letras (y no un número)? */
export const looksLikeCode = (text) => /^[SUMEXICANO\s.]+$/i.test(String(text ?? '').trim()) && /[A-Za-z]/.test(String(text));
