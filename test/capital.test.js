import test from 'node:test';
import assert from 'node:assert/strict';
import { capitalReport, capitalId, shiftMonth, monthOf, averageCost } from '../src/core/capital.js';

const products = { p1: { name: 'Protector 9D', category: 'Protectores' }, p2: { name: 'Protector normal', category: 'Protectores' }, c1: { name: 'Cargador', category: 'Cargadores' } };
const sale = (productId, productName, qty, price, day) => ({ kind: 'sale', productId, productName, qty, price, day });
const POOL = { protectores: { category: 'Protectores', initial: 20000, since: '2026-11-01', mode: 'pool' } };

test('capital: el ejemplo de los protectores (capital 20,000 + compra 700; las ventas ya no lo bajan)', () => {
  const costs = { p1: 10, p2: 5 };
  const moves = { a: sale('p1', 'Protector 9D', 200, 20, '2026-11-05'), b: sale('p2', 'Protector normal', 200, 15, '2026-11-12') }; // vendido 7000, costo 3000
  const r = capitalReport({ products, moves, costOf: (id) => costs[id] ?? 0, capitals: POOL, purchases: { x: { category: 'Protectores', amount: 700, day: '2026-11-20' } }, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.mode, 'pool');
  assert.equal(p.capital, 20700);
  assert.deepEqual(p.month, { income: 7000, cogs: 3000, profit: 4000, purchases: 700, sales: 400, unknown: 0 });
  assert.equal(r.totals.capital, 20700);
});

test('capital: el costo sale del código en letras que pone quien vende (5 de UI y 3 de otro)', () => {
  const codedSale = (qty, price, costCode, day) => ({ kind: 'sale', productId: 'p1', productName: 'Case', qty, price, day, costCode, caja: '1' });
  const moves = {
    a: codedSale(5, 70, 'UI', '2026-11-05'), // costo 15 c/u
    b: codedSale(3, 40, 'MI', '2026-11-06'), // costo 25 c/u
    c: { ...codedSale(2, 60, 'AS', '2026-11-07'), caja: '2' }, // costo 70 c/u, otra caja
  };
  const r = capitalReport({ products, moves, costOf: () => 0, capitals: POOL, purchases: { x: { category: 'Protectores', amount: 3000, day: '2026-11-10' } }, month: '2026-11' });
  const p = r.categories[0];
  assert.equal(p.month.cogs, 5 * 15 + 3 * 25 + 2 * 70); // 75 + 75 + 140 = 290
  assert.equal(p.capital, 20000 + 3000); // lo vendido no baja el capital
  assert.equal(p.month.income, 5 * 70 + 3 * 40 + 2 * 60);
  assert.deepEqual(p.byCode.map((x) => [x.code, x.qty, x.cost]), [['AS', 2, 140], ['UI', 5, 75], ['MI', 3, 75]].sort((a, b) => b[2] - a[2] || 0));
  assert.deepEqual(p.byCaja.map((x) => [x.caja, x.qty, x.cost]), [['1', 8, 150], ['2', 2, 140]]);
  assert.equal(p.month.unknown, 0);
});

test('capital: solo se muestran las categorías por capital', () => {
  const moves = { a: sale('c1', 'Cargador', 1, 50, '2026-11-03') };
  const r = capitalReport({ products, moves, costOf: () => 30, stocks: { c1: 19 }, capitals: POOL, purchases: {}, month: '2026-11' });
  assert.deepEqual(r.categories.map((c) => c.category), ['Protectores']);
  assert.equal(r.totals.capital, 20000);
  assert.equal(r.totals.month.income, 0);
});

test('capital: lo anterior a la fecha del capital no cuenta; otro mes aparte', () => {
  const moves = { a: sale('p1', 'x', 10, 20, '2026-10-30'), b: sale('p1', 'x', 10, 20, '2026-11-02') };
  const r = capitalReport({ products, moves, costOf: () => 10, capitals: { protectores: { category: 'Protectores', initial: 1000, since: '2026-11-01' } }, purchases: { old: { category: 'Protectores', amount: 999, day: '2026-10-15' } }, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.capital, 1000); // las ventas no lo bajan; la compra de octubre (antes de la fecha del capital) no cuenta
  assert.equal(p.month.income, 200);
  const oct = capitalReport({ products, moves, costOf: () => 10, capitals: { protectores: { category: 'Protectores', initial: 1000, since: '2026-11-01' } }, purchases: {}, month: '2026-10' });
  assert.equal(oct.categories.find((c) => c.category === 'Protectores').month.income, 200);
});

test('capital: sin costo se usa el % de la bolsa; si tampoco, se avisa', () => {
  const moves = { a: sale('p1', 'Protector 9D', 10, 20, '2026-11-02'), b: sale('c1', 'Cargador', 3, 50, '2026-11-03') };
  const r = capitalReport({ products, moves, costOf: () => 0, capitals: { protectores: { category: 'Protectores', initial: 1000, since: '2026-11-01', pct: 35 } }, purchases: {}, month: '2026-11' });
  const p = r.categories.find((c) => c.category === 'Protectores');
  assert.equal(p.cogs, 70); // 10 × (20 × 35%)
  assert.equal(p.capital, 1000);
  assert.equal(p.month.unknown, 0);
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

test('capital: las ventas de Case no bajan el capital (solo se lleva lo vendido desde siempre)', async () => {
  const { capitalReport } = await import('../src/core/capital.js');
  const sale = (day, qty, price, costCode) => ({ kind: 'sale', productId: 'libre:case', productName: 'Case', qty, price, caja: '1', day, by: 'worker', at: 1, costCode });
  const r = capitalReport({
    products: {},
    moves: { a: sale('2026-10-01', 2, 30, 'UI'), b: sale('2026-12-02', 1, 40, 'UI') },
    costOf: () => 0,
    capitals: { case: { category: 'Case', initial: 1000, since: '2026-11-01' } },
    purchases: {},
    month: '2026-12',
  });
  const c = r.categories.find((x) => x.category === 'Case');
  assert.ok(c);
  assert.equal(c.sold.qty, 3); // todo lo vendido, aunque sea de antes del capital
  assert.equal(c.sold.income, 100);
  assert.equal(c.sold.cogs, 45); // UI = 15 c/u
  assert.equal(c.capital, 1000); // vender Case NO baja el capital
  const none = capitalReport({ products: {}, moves: { b: sale('2026-12-02', 1, 40, 'UI') }, costOf: () => 0, capitals: {}, purchases: {}, month: '2026-12' });
  assert.equal(none.categories.find((x) => x.category === 'Case'), undefined); // sin capital puesto, Case no aparece
});
