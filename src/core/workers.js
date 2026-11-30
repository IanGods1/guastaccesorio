// Trabajadores con usuario y contraseña propios (además de la contraseña general de trabajadores).
// El usuario es el id del documento en la nube: minúsculas, números, punto, guion y guion bajo.

export const MIN_USER = 3;
export const MAX_USER = 20;

/** "  Ana.López " → "ana.lopez" (sin acentos ni espacios). */
export function normalizeUsername(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
}

/** null si sirve; si no, el mensaje de error. */
export function validateUsername(raw) {
  const u = normalizeUsername(raw);
  if (u.length < MIN_USER) return `El usuario debe tener al menos ${MIN_USER} letras o números`;
  if (u.length > MAX_USER) return `El usuario puede tener hasta ${MAX_USER} caracteres`;
  if (!/^[a-z0-9]/.test(u)) return 'El usuario debe empezar con una letra o un número';
  if (['admin', 'administrador'].includes(u)) return 'Ese usuario no se puede usar';
  return null;
}

/** Nombre para mostrar: sin espacios de más y con límite. */
export const cleanName = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
