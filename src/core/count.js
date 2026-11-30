// Hacer inventario: una lista APARTE (no toca el inventario de la tienda). Cada renglón es un producto
// con su nombre, cuántos hay y su costo; lo del mismo nombre se suma. Al terminar se manda por WhatsApp.
// Lógica pura (sin pantalla).

export const emptyCount = () => ({ items: {}, order: [], extras: {}, startedAt: Date.now() });

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Id de un renglón: el nombre sin mayúsculas ni acentos ("Funda " y "funda" son el mismo). */
export const extraKey = (name) => `n:${fold(name)}`;
export const isExtra = (id) => String(id).startsWith('n:');

/**
 * Apunta un producto: nombre, cuántos hay y costo. Si ya lo apuntaste (mismo nombre) se suman las
 * cantidades; se conserva el nombre como se escribió primero y queda el último costo.
 */
export function addItem(count, { name, cost = 0, qty }) {
  const key = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  const extras = { ...(count.extras ?? {}), [key]: { name: count.extras?.[key]?.name ?? clean, price: round2(cost) } };
  const items = { ...count.items, [key]: (count.items[key] ?? 0) + qty };
  return { ...count, extras, items, order: [key, ...count.order.filter((x) => x !== key)] };
}

/** Cambia el nombre y el costo de un renglón (si el nombre ya existe en otro renglón, se unen). */
export function editItem(count, key, { name, cost }) {
  if (!count.extras?.[key]) return count;
  const nk = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  if (nk === key) return { ...count, extras: { ...count.extras, [key]: { name: clean, price: round2(cost) } } };
  const { [key]: _old, ...extras } = count.extras;
  const { [key]: qty, ...items } = count.items;
  return {
    ...count,
    extras: { ...extras, [nk]: { name: extras[nk]?.name ?? clean, price: round2(cost) } },
    items: { ...items, [nk]: (items[nk] ?? 0) + qty },
    order: [nk, ...count.order.filter((x) => x !== key && x !== nk)],
  };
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

/**
 * Conteos guardados con la versión anterior (que usaba productos de la tienda) se pasan a renglones
 * con nombre y costo. `products` = {id: {name}}, `costOf(id)` = costo conocido (0 si no hay).
 */
export function migrateLegacy(count, products, costOf = () => 0) {
  let c = { extras: {}, ...count };
  let changed = false;
  for (const id of [...c.order]) {
    if (isExtra(id) || !products[id]) continue;
    const qty = c.items[id];
    c = removeFromCount(c, id);
    c = addItem(c, { name: products[id].name, cost: costOf(id), qty });
    changed = true;
  }
  return changed ? c : count.extras ? count : c;
}

/** Renglones (el último apuntado va primero). */
export function countRows(count) {
  return count.order
    .filter((id) => count.items[id] > 0)
    .map((id) => {
      const e = count.extras?.[id];
      const cost = e?.price ?? 0;
      const counted = count.items[id];
      return { id, name: e?.name ?? '(producto)', cost, counted, subtotal: round2(counted * cost), legacy: !e };
    });
}

export function countTotals(rows) {
  return { products: rows.length, units: rows.reduce((s, r) => s + r.counted, 0), value: round2(rows.reduce((s, r) => s + r.subtotal, 0)) };
}

const q = (n) => `Q${round2(n).toFixed(2).replace(/\.00$/, '')}`;

/** Texto del resultado para WhatsApp (con *negritas* de WhatsApp). */
export function whatsappText({ rows, date = new Date(), title = 'Inventario' }) {
  const t = countTotals(rows);
  const when = date.toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const lines = [`*${title}* · Guastaccesorio`, when, '', `Productos: ${t.products} · Unidades: ${t.units}${t.value ? ` · Total: *${q(t.value)}*` : ''}`, ''];
  for (const r of [...rows].sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
    lines.push(`• ${r.name}: *${r.counted}*${r.cost ? ` × ${q(r.cost)} = ${q(r.subtotal)}` : ''}`);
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
