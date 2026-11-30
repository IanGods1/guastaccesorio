// Hacer inventario: una lista APARTE (no toca el inventario de la tienda). Cada renglón es un producto
// con su nombre, cuántos hay y su costo; lo del mismo nombre se suma. Al terminar se manda por WhatsApp.
// Lógica pura (sin pantalla).

export const emptyCount = () => ({ items: {}, order: [], extras: {}, log: {}, startedAt: Date.now() });

/** Hora y minuto de un momento: 14:05 (24 horas). */
export const hhmm = (at) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const addLog = (count, key, entry) => ({ ...(count.log ?? {}), [key]: [...(count.log?.[key] ?? []), entry] });

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Id de un renglón: el nombre sin mayúsculas ni acentos ("Funda " y "funda" son el mismo). */
export const extraKey = (name) => `n:${fold(name)}`;
export const isExtra = (id) => String(id).startsWith('n:');

/**
 * Apunta un producto: nombre, cuántos hay y costo. Si ya lo apuntaste (mismo nombre) se suman las
 * cantidades y **cada cantidad conserva su propio costo** (5 a Q20 + 3 a Q22 = Q166); se conserva el
 * nombre como se escribió primero y el último costo queda como el "actual".
 */
/**
 * Lo que ya había contado de un producto, con el costo de cada cantidad. Si viene de un conteo hecho antes
 * (sin costo por cantidad, o sin historial), las piezas que ya estaban se quedan con el costo que tenía el renglón.
 */
function entriesOf(count, key) {
  const price = count.extras?.[key]?.price ?? 0;
  const list = (count.log?.[key] ?? []).map((e) => (typeof e.cost === 'number' ? e : { ...e, cost: price }));
  const missing = (count.items[key] ?? 0) - list.reduce((t, e) => t + e.q, 0);
  return missing > 0 ? [{ q: missing, at: count.startedAt ?? 0, cost: price, old: true }, ...list] : list;
}

export function addItem(count, { name, cost = 0, qty, at = Date.now() }) {
  const key = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  const extras = { ...(count.extras ?? {}), [key]: { name: count.extras?.[key]?.name ?? clean, price: round2(cost) } };
  const items = { ...count.items, [key]: (count.items[key] ?? 0) + qty };
  return { ...count, extras, items, log: { ...(count.log ?? {}), [key]: [...entriesOf(count, key), { q: qty, at, cost: round2(cost) }] }, order: [key, ...count.order.filter((x) => x !== key)] };
}

/**
 * Cambia el nombre de un renglón (si el nombre ya existe en otro renglón, se unen) y, si se da `cost`, el costo
 * de TODAS sus piezas. Sin `cost`, cada cantidad conserva el costo con que se agregó.
 */
export function editItem(count, key, { name, cost }) {
  if (!count.extras?.[key]) return count;
  const nk = extraKey(name);
  const clean = String(name).replace(/\s+/g, ' ').trim();
  const reprice = (list) => (cost === undefined ? list : list.map((e) => ({ ...e, cost: round2(cost) })));
  const price = cost === undefined ? count.extras[key].price : round2(cost);
  if (nk === key) return { ...count, extras: { ...count.extras, [key]: { name: clean, price } }, log: { ...(count.log ?? {}), [key]: reprice(count.log?.[key] ?? []) } };
  const { [key]: _old, ...extras } = count.extras;
  const { [key]: qty, ...items } = count.items;
  const { [key]: movedLog = [], ...restLog } = count.log ?? {};
  return {
    ...count,
    log: { ...restLog, [nk]: reprice([...(restLog[nk] ?? []), ...movedLog].sort((a, b) => a.at - b.at)) },
    extras: { ...extras, [nk]: { name: extras[nk]?.name ?? clean, price } },
    items: { ...items, [nk]: (items[nk] ?? 0) + qty },
    order: [nk, ...count.order.filter((x) => x !== key && x !== nk)],
  };
}

/** Pone una cantidad exacta (0 o menos = quitar de la lista). */
export function setCount(count, id, qty, at = Date.now()) {
  if (!(qty > 0)) return removeFromCount(count, id);
  const delta = qty - (count.items[id] ?? 0);
  return { ...count, items: { ...count.items, [id]: qty }, log: delta ? addLog(count, id, { q: delta, at, set: true, cost: count.extras?.[id]?.price ?? 0 }) : count.log, order: count.order.includes(id) ? count.order : [id, ...count.order] };
}

export function removeFromCount(count, id) {
  const { [id]: _gone, ...items } = count.items;
  const { [id]: _x, ...extras } = count.extras ?? {};
  const { [id]: _l, ...log } = count.log ?? {};
  return { ...count, items, extras, log, order: count.order.filter((x) => x !== id) };
}

/**
 * Borra UNA cantidad agregada (la n-ésima del historial de un renglón): se resta esa cantidad y su costo del
 * total. Si el renglón se queda sin piezas, se quita. Para equivocaciones ("agregué 25 y eran 2").
 */
export function removeEntry(count, key, index) {
  const list = entriesOf(count, key);
  const entry = list[index];
  if (!entry) return count;
  const rest = list.filter((_, i) => i !== index);
  const left = (count.items[key] ?? 0) - entry.q;
  if (!(left > 0)) return removeFromCount(count, key);
  const kept = rest.filter((e) => !e.old || e.q > 0);
  const lastCost = [...kept].reverse().find((e) => typeof e.cost === 'number')?.cost; // el costo actual pasa a ser el de la última cantidad que queda
  const extras = lastCost === undefined || !count.extras?.[key] ? count.extras : { ...count.extras, [key]: { ...count.extras[key], price: lastCost } };
  return { ...count, items: { ...count.items, [key]: left }, extras, log: { ...(count.log ?? {}), [key]: kept } };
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

/** Una línea por cada vez que se agregó algo (cantidad × costo), la más reciente primero. */
export function countLines(count) {
  const lines = [];
  for (const id of count.order.filter((k) => count.items[k] > 0)) {
    entriesOf(count, id).forEach((e, index) => lines.push({ id, index, name: count.extras?.[id]?.name ?? '(producto)', q: e.q, cost: e.cost ?? 0, sub: round2(e.q * (e.cost ?? 0)), at: e.at, old: !!e.old, seq: lines.length }));
  }
  return lines.sort((a, b) => (b.old ? 0 : b.at) - (a.old ? 0 : a.at) || b.seq - a.seq);
}

/** Corrige una sola línea (nombre, cantidad y/o costo) sin tocar las demás; conserva su hora. */
export function editLine(count, key, index, { name, q, cost }) {
  const entry = entriesOf(count, key)[index];
  if (!entry) return count;
  const oldName = count.extras?.[key]?.name ?? name;
  const next = removeEntry(count, key, index);
  return addItem(next, { name: name ?? oldName, cost: cost ?? entry.cost ?? 0, qty: q ?? entry.q, at: entry.at });
}

/** Renglones (el último apuntado va primero). */
export function countRows(count) {
  return count.order
    .filter((id) => count.items[id] > 0)
    .map((id) => {
      const e = count.extras?.[id];
      const cost = e?.price ?? 0;
      const counted = count.items[id];
      const adds = entriesOf(count, id); // incluye lo contado antes de que se guardara el historial (marcado old)
      // Cada cantidad con su costo; si el historial no cuadra (conteos viejos), cantidad × costo actual.
      const exact = adds.length > 0 && adds.every((a) => typeof a.cost === 'number') && adds.reduce((t, a) => t + a.q, 0) === counted;
      const subtotal = exact ? round2(adds.reduce((t, a) => t + a.q * a.cost, 0)) : round2(counted * cost);
      const costs = exact ? [...new Set(adds.map((a) => a.cost))] : [cost];
      const mixed = costs.length > 1;
      const groups = new Map();
      if (exact) for (const a of adds) groups.set(a.cost, (groups.get(a.cost) ?? 0) + a.q);
      return {
        id, name: e?.name ?? '(producto)', cost: mixed ? round2(subtotal / counted) : cost, counted, subtotal, mixed,
        costGroups: [...groups.entries()].filter(([, n]) => n !== 0).map(([c, n]) => ({ cost: c, qty: n })),
        legacy: !e, adds, lastAt: adds.filter((x) => !x.old).length ? adds.filter((x) => !x.old).slice(-1)[0].at : null,
      };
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
    const money = r.mixed ? ` = ${q(r.subtotal)} (${r.costGroups.map((g) => `${q(g.cost)}×${g.qty}`).join(' + ')})` : r.cost ? ` × ${q(r.cost)} = ${q(r.subtotal)}` : '';
    lines.push(`• ${r.name}: *${r.counted}*${money}${r.lastAt ? ` (${hhmm(r.lastAt)})` : ''}`);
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
