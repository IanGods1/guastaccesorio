import test from 'node:test';
import assert from 'node:assert/strict';
import { capitalReport, capitalId, shiftMonth, monthOf, averageCost } from '../src/core/capital.js';

const products = { p1: { name: 'Protector 9D', category: 'Protectores' }, p2: { name: 'Protector normal', category: 'Protectores' }, c1: { name: 'Cargador', category: 'Cargadores' } };
const sale = (productId, productName, qty, price, day) => ({ kind: 'sale', productId, productName, qty, price, day });
const POOL = { protectores: { category: 'Protectores', initial: 20000, since: '2026-11-01', mode: 'pool' } };

test('capital: el ejemplo de los protectores (capital 20,000 + compra 700 − costo de lo vendido 3,000)', () => {
  const costs = { p1: 10, p2: 5 };
  const moves = { a: sale('p1', 'Protector 9D', 200, 20, '2026-11-05'), b: sale('p2', 'Protector normal', 200, 15, '2026-11-12') }; // vendido 7000, costo 3000
  const r = capitalReport({ products, moves, costOf: (id) => costs[id] ?? 0, capitals: POOL, purchases: { x: { category: 'Protectores', amount: 700, day: '2026-11-20' } }, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.mode, 'pool');
  assert.equal(p.capital, 17700);
  assert.deepEqual(p.month, { income: 7000, cogs: 3000, profit: 4000, purchases: 700, sales: 400, unknown: 0 });
  assert.equal(r.totals.capital, 17700);
});

test('capital: las categorías por productos valen existencias × costo, y se suman al total', () => {
  const costs = { c1: 30 };
  const moves = { a: sale('c1', 'Cargador', 1, 50, '2026-11-03') };
  const r = capitalReport({ products, moves, costOf: (id) => costs[id] ?? 0, stocks: { c1: 19 }, capitals: POOL, purchases: {}, month: '2026-11' });
  const c = r.categories.find((x) => x.category === 'Cargadores');
  assert.equal(c.mode, 'items');
  assert.equal(c.capital, 570); // 19 × 30 (20 cargadores = 600, se vendió 1)
  assert.deepEqual(c.month, { income: 50, cogs: 30, profit: 20, purchases: 0, sales: 1, unknown: 0 });
  assert.equal(r.totals.capital, 20570); // 20000 de la bolsa + 570
  assert.equal(r.totals.month.income, 50);
});

test('capital: lo anterior a la fecha del capital no cuenta; otro mes aparte', () => {
  const moves = { a: sale('p1', 'x', 10, 20, '2026-10-30'), b: sale('p1', 'x', 10, 20, '2026-11-02') };
  const r = capitalReport({ products, moves, costOf: () => 10, capitals: { protectores: { category: 'Protectores', initial: 1000, since: '2026-11-01' } }, purchases: { old: { category: 'Protectores', amount: 999, day: '2026-10-15' } }, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.capital, 900); // 1000 − 10×10; la venta y la compra de octubre no cuentan
  assert.equal(p.month.income, 200);
  const oct = capitalReport({ products, moves, costOf: () => 10, capitals: {}, purchases: {}, month: '2026-10' });
  assert.equal(oct.categories.find((c) => c.category === 'Protectores').month.income, 200);
});

test('capital: sin costo se usa el % de la bolsa; si tampoco, se avisa', () => {
  const moves = { a: sale('p1', 'Protector 9D', 10, 20, '2026-11-02'), b: sale('c1', 'Cargador', 3, 50, '2026-11-03') };
  const r = capitalReport({ products, moves, costOf: () => 0, capitals: { protectores: { category: 'Protectores', initial: 1000, since: '2026-11-01', pct: 35 } }, purchases: {}, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.cogs, 70); // 10 × (20 × 35%)
  assert.equal(p.capital, 930);
  const c = r.categories.find((x) => x.category === 'Cargadores');
  assert.equal(c.month.unknown, 3);
  assert.deepEqual(c.unknownProducts, ['Cargador']);
});

test('capital: costo promedio al comprar, ids y meses', () => {
  assert.equal(averageCost({ stock: 20, cost: 30, units: 10, paid: 320 }), 30.67); // (600+320)/30
  assert.equal(averageCost({ stock: 0, cost: 0, units: 10, paid: 320 }), 32);
  assert.equal(averageCost({ stock: -3, cost: 30, units: 10, paid: 300 }), 30); // sin existencias reales: solo lo nuevo
  assert.equal(capitalId('Accesorios para hombres'), 'accesorios-para-hombres');
  assert.equal(capitalId('Carros eléctricos'), 'carros-electricos');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(monthOf('2026-11-24'), '2026-11');
});
