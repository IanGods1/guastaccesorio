// Puente con la app de Android (APK): dentro de ella los archivos no se descargan como en el navegador,
// así que se guardan en Descargas o se comparten con otra app (por ejemplo Labelife).
const bridge = () => (typeof window !== 'undefined' ? window.GuastBridge : undefined);

export const isNativeApp = () => !!bridge();

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Guarda un archivo (Blob/File). En la app de Android va a Descargas; en el navegador, descarga normal. */
export async function saveFile(blob, filename) {
  const b = bridge();
  if (b) {
    b.saveFile(filename, blob.type || 'application/octet-stream', await toBase64(blob));
    return true;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return false;
}

/** Comparte un archivo con otra app (solo en la app de Android). true si se abrió el menú de compartir. */
export async function shareFileNative(blob, filename) {
  const b = bridge();
  if (!b) return false;
  b.shareFile(filename, blob.type || 'application/octet-stream', await toBase64(blob));
  return true;
}
