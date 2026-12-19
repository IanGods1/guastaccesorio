// Capital por categoría. Hay dos formas de llevarlo (el administrador elige por categoría):
//  · POR CAPITAL ("bolsa", ej. Protectores, Case): no se cuentan piezas. Se anota el capital que tienes hoy y
//      capital = capital de hoy + compras − costo de lo que se vendió desde esa fecha
//    El costo de cada venta sale del CÓDIGO DE COSTO en letras que pone quien vende (ej. UI = Q15); si no lo
//    trae, del costo del producto, o de un % del precio de venta de la categoría (si no hay ninguno, la venta se
//    cuenta "sin costo" y se avisa).
//  · POR PRODUCTOS (todas las demás): capital = existencias × costo de cada producto (sale solo).
// Lógica pura. Solo el administrador usa esto (los costos son solo suyos).
import { CATEGORIES, NO_CATEGORY, sellerOf, CASE_ID } from './shop.js';
import { decodeCost } from './costcode.js';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Id del documento de capital de una categoría. */
export const capitalId = (category) => fold(category) || 'sin-categoria';
export const monthOf = (day) => String(day).slice(0, 7);

export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Costo por pieza después de una compra: promedio entre lo que ya había y lo nuevo. */
export function averageCost({ stock, cost, units, paid }) {
  const have = Math.max(0, stock);
  if (!(units > 0)) return cost;
  if (have > 0 && cost > 0) return round2((have * cost + paid) / (have + units));
  return round2(paid / units);
}

/**
 * @param {object} a
 * @param {Record<string,{name:string,category?:string}>} a.products
 * @param {Record<string,object>} a.moves movimientos (se usan las ventas)
 * @param {(productId:string)=>number} a.costOf costo de un producto (0 si no hay)
 * @param {Record<string,number>} a.stocks existencias por producto
 * @param {Record<string,{category:string,initial:number,since:string,pct?:number}>} a.capitals categorías POR CAPITAL
 * @param {Record<string,{category:string,amount:number,day:string}>} a.purchases
 * @param {string} a.month 'AAAA-MM' del resumen del mes
 */
export function capitalReport({ products, moves, costOf, stocks = {}, capitals, purchases, month }) {
  const cats = new Map();
  const get = (category) => {
    if (!cats.has(category)) {
      const cap = capitals[capitalId(category)];
      cats.set(category, {
        category, pool: !!cap, initial: cap?.initial ?? 0, since: cap?.since ?? '0000-00-00', pct: cap?.pct ?? 0,
        purchases: 0, cogs: 0, income: 0, stockValue: 0, products: 0, all: { qty: 0, income: 0, cogs: 0 },
        month: { income: 0, cogs: 0, purchases: 0, unknown: 0, sales: 0 }, unknownProducts: new Set(), byCode: new Map(), byCaja: {}, byWorker: new Map(),
      });
    }
    return cats.get(category);
  };
  for (const c of CATEGORIES) get(c);
  for (const cap of Object.values(capitals)) get(cap.category);
  for (const p of Object.values(products)) get(p.category || NO_CATEGORY);

  for (const [id, p] of Object.entries(products)) {
    const c = get(p.category || NO_CATEGORY);
    c.products++;
    c.stockValue += Math.max(0, stocks[id] ?? 0) * costOf(id);
  }
  for (const m of Object.values(moves)) {
    if (m.kind !== 'sale') continue;
    const p = products[m.productId];
    const c = get(p?.category || (m.productId === CASE_ID ? 'Case' : NO_CATEGORY)); // el Case rápido siempre cuenta en el capital de Case
    const coded = m.costCode ? decodeCost(m.costCode) : null;
    const unit = coded || costOf(m.productId) || (c.pool && c.pct ? (m.price * c.pct) / 100 : 0);
    const cogs = unit * m.qty;
    const income = m.price * m.qty;
    if (m.day >= c.since) (c.cogs += cogs, (c.income += income));
    (c.all.qty += m.qty, (c.all.income += income), (c.all.cogs += cogs)); // todo lo vendido desde siempre
    if (monthOf(m.day) === month) {
      c.month.income += income;
      c.month.cogs += cogs;
      c.month.sales += m.qty;
      const code = m.costCode ? String(m.costCode).toUpperCase() : '(sin código)';
      const bc = c.byCode.get(code) ?? { code, qty: 0, cost: 0, income: 0 };
      bc.qty += m.qty;
      bc.cost += cogs;
      bc.income += income;
      c.byCode.set(code, bc);
      const who = sellerOf(m);
      const bw = c.byWorker.get(who) ?? { name: who, qty: 0, cost: 0, income: 0 };
      bw.qty += m.qty;
      bw.cost += cogs;
      bw.income += income;
      c.byWorker.set(who, bw);
      const cj = (c.byCaja[m.caja] ??= { caja: m.caja, qty: 0, cost: 0, income: 0 });
      cj.qty += m.qty;
      cj.cost += cogs;
      cj.income += income;
      if (!unit) (c.month.unknown += m.qty, c.unknownProducts.add(m.productName ?? m.productId));
    }
  }
  for (const pu of Object.values(purchases)) {
    const c = get(pu.category || NO_CATEGORY);
    if (pu.day >= c.since) c.purchases += pu.amount;
    if (monthOf(pu.day) === month) c.month.purchases += pu.amount;
  }

  const list = [...cats.values()].map((c) => ({
    category: c.category,
    mode: c.pool ? 'pool' : 'items',
    sold: { qty: c.all.qty, income: round2(c.all.income), cogs: round2(c.all.cogs) },
    initial: round2(c.initial),
    since: c.since,
    pct: c.pct,
    purchases: round2(c.purchases),
    cogs: round2(c.cogs),
    income: round2(c.income),
    stockValue: round2(c.stockValue),
    products: c.products,
    // El capital NO baja con las ventas: es el capital que pones + lo que subes (compras). Las ventas no lo tocan.
    capital: round2(c.pool ? c.initial + c.purchases : c.stockValue),
    month: { income: round2(c.month.income), cogs: round2(c.month.cogs), profit: round2(c.month.income - c.month.cogs), purchases: round2(c.month.purchases), sales: c.month.sales, unknown: c.month.unknown },
    unknownProducts: [...c.unknownProducts],
    byCode: [...c.byCode.values()].map((x) => ({ ...x, cost: round2(x.cost), income: round2(x.income) })).sort((a, b) => b.cost - a.cost),
    byWorker: [...c.byWorker.values()].map((x) => ({ ...x, cost: round2(x.cost), income: round2(x.income) })).sort((a, b) => b.cost - a.cost),
    byCaja: Object.values(c.byCaja).map((x) => ({ ...x, cost: round2(x.cost), income: round2(x.income) })).sort((a, b) => a.caja.localeCompare(b.caja)),
  }));
  // Solo las categorías POR CAPITAL (Case, Protectores…): el capital de lo demás se ve en Inventario.
  const active = list.filter((c) => c.mode === 'pool');
  const sum = (f) => round2(active.reduce((s, c) => s + f(c), 0));
  return {
    categories: active.sort((a, b) => b.capital - a.capital || a.category.localeCompare(b.category, 'es')),
    totals: {
      capital: sum((c) => c.capital),
      month: { income: sum((c) => c.month.income), cogs: sum((c) => c.month.cogs), profit: sum((c) => c.month.profit), purchases: sum((c) => c.month.purchases), unknown: active.reduce((s, c) => s + c.month.unknown, 0) },
    },
  };
}
