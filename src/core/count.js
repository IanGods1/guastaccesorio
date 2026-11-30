// Conteo de inventario: lo que se cuenta se va sumando por producto; al terminar se compara con el
// sistema y se puede mandar el resultado por WhatsApp. Lógica pura (sin pantalla).

export const emptyCount = () => ({ items: {}, order: [], extras: {}, startedAt: Date.now() });

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Id de un producto que todavía no está registrado (se cuenta aparte, con su nombre y precio). */
export const extraKey = (name) => `n:${fold(name)}`;
export const isExtra = (id) => String(id).startsWith('n:');

/**
 * Apunta un producto NO registrado: nombre, precio y cuántos hay. Si ya lo apuntaste (mismo nombre),
 * se suman las cantidades y queda el último precio.
 */
export function addExtra(count, { name, price, qty }) {
  const key = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  const extras = { ...(count.extras ?? {}), [key]: { name: count.extras?.[key]?.name ?? clean, price } }; // se conserva el nombre como se escribió primero
  const items = { ...count.items, [key]: (count.items[key] ?? 0) + qty };
  return { ...count, extras, items, order: [key, ...count.order.filter((x) => x !== key)] };
}

/** Cambia el nombre y el precio de un producto no registrado ya apuntado (la cantidad se cambia con setCount). */
export function editExtra(count, key, { name, price }) {
  if (!count.extras?.[key]) return count;
  const nk = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  if (nk === key) return { ...count, extras: { ...count.extras, [key]: { name: clean, price } } };
  // cambió el nombre: se une con otro que ya tenía ese nombre, si existe
  const { [key]: _old, ...extras } = count.extras;
  const { [key]: qty, ...items } = count.items;
  const merged = { ...count, extras: { ...extras, [nk]: { name: clean, price } }, items: { ...items, [nk]: (items[nk] ?? 0) + qty } };
  merged.order = [nk, ...count.order.filter((x) => x !== key && x !== nk)];
  return merged;
}

/** Suma `qty` a lo ya contado de ese producto (la segunda vez que cuentas el mismo, se suma). */
export function addToCount(count, id, qty) {
  const items = { ...count.items, [id]: (count.items[id] ?? 0) + qty };
  return { ...count, items, order: [id, ...count.order.filter((x) => x !== id)] };
}

/** Pone una cantidad exacta (0 o menos = quitar de la lista). */
export function setCount(count, id, qty) {
  if (!(qty > 0)) return removeFromCount(count, id);
  return { ...count, items: { ...count.items, [id]: qty }, order: count.order.includes(id) ? count.order : [id, ...count.order] };
}

export function removeFromCount(count, id) {
  const { [id]: _gone, ...items } = count.items;
  const { [id]: _x, ...extras } = count.extras ?? {};
  return { ...count, items, extras, order: count.order.filter((x) => x !== id) };
}

/** Filas del conteo (más reciente primero) comparadas con las existencias del sistema. */
export function countRows(count, products, stocks) {
  return count.order
    .filter((id) => count.items[id] > 0)
    .map((id) => {
      if (isExtra(id)) {
        const e = count.extras?.[id] ?? { name: id.slice(2), price: 0 };
        return { id, name: e.name, price: e.price, category: '', counted: count.items[id], system: null, diff: 0, isNew: true };
      }
      const p = products[id];
      const system = stocks[id] ?? 0;
      return { id, name: p?.name ?? '(producto eliminado)', category: p?.category ?? '', counted: count.items[id], system, diff: count.items[id] - system, gone: !p };
    });
}

export function countTotals(rows) {
  return { products: rows.length, units: rows.reduce((s, r) => s + r.counted, 0), different: rows.filter((r) => r.diff !== 0).length, news: rows.filter((r) => r.isNew).length };
}

/** Productos con existencias en el sistema que no se contaron. */
export function uncountedProducts(count, productList, stocks) {
  return productList.filter((p) => !(count.items[p.id] > 0) && (stocks[p.id] ?? 0) > 0);
}

const sign = (n) => (n > 0 ? `+${n}` : String(n));

/** Texto del resultado para WhatsApp (con *negritas* de WhatsApp). */
export function whatsappText({ rows, uncounted = [], date = new Date(), title = 'Inventario' }) {
  const t = countTotals(rows);
  const when = date.toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const lines = [`*${title}* · Guastaccesorio`, when, '', `Contados: ${t.products} producto${t.products === 1 ? '' : 's'} · ${t.units} unidad${t.units === 1 ? '' : 'es'}`];
  if (t.different) lines.push(`Con diferencia: ${t.different}`);
  if (t.news) lines.push(`Productos nuevos (sin registrar): ${t.news}`);
  lines.push('');
  for (const r of [...rows].sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
    lines.push(r.isNew ? `• ${r.name}: *${r.counted}* — NUEVO, sin registrar${r.price ? ` · Q${r.price}` : ''}` : `• ${r.name}: *${r.counted}*${r.diff !== 0 ? ` (sistema ${r.system}, ${sign(r.diff)})` : ''}`);
  }
  if (uncounted.length) {
    lines.push('', `Sin contar (${uncounted.length}): ${uncounted.slice(0, 40).map((p) => p.name).join(', ')}${uncounted.length > 40 ? '…' : ''}`);
  }
  return lines.join('\n');
}

/** Número de WhatsApp solo con dígitos (con código de país); '' si no sirve. */
export function normalizePhone(text) {
  const d = String(text ?? '').replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : '';
}

/** Enlace de WhatsApp: con número, abre ese chat; sin número, deja elegir a quién. */
export function whatsappUrl(text, number = '') {
  const n = normalizePhone(number);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
