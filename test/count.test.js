import test from 'node:test';
import assert from 'node:assert/strict';
import { hhmm, emptyCount, addItem, editItem, setCount, removeFromCount, countRows, countTotals, migrateLegacy, extraKey, isExtra, whatsappText, whatsappUrl, normalizePhone } from '../src/core/count.js';

test('count: cada producto lleva nombre, cuántos hay y costo; el mismo nombre se suma', () => {
  let c = emptyCount();
  c = addItem(c, { name: 'Funda', cost: 20, qty: 5 });
  c = addItem(c, { name: 'Cargador', cost: 50, qty: 2 });
  c = addItem(c, { name: '  funda ', cost: 22.5, qty: 3 }); // mismo nombre (otra mayúscula/espacios): se suma
  assert.equal(c.items[extraKey('Funda')], 8);
  assert.equal(c.extras[extraKey('Funda')].name, 'Funda'); // conserva cómo se escribió primero
  assert.equal(c.extras[extraKey('Funda')].price, 22.5); // y el último costo queda como el "actual"
  assert.deepEqual(c.order, [extraKey('Funda'), extraKey('Cargador')]); // el último apuntado primero
  assert.ok(isExtra(extraKey('x')));
  const rows = countRows(c);
  // Funda: 5 a Q20 + 3 a Q22.50 = Q167.50 (cada cantidad con su costo); costo por pieza promedio Q20.94
  assert.deepEqual(rows.map((r) => [r.name, r.counted, r.cost, r.subtotal, r.mixed]), [['Funda', 8, 20.94, 167.5, true], ['Cargador', 2, 50, 100, false]]);
  assert.deepEqual(rows[0].costGroups, [{ cost: 20, qty: 5 }, { cost: 22.5, qty: 3 }]);
  assert.deepEqual(countTotals(rows), { products: 2, units: 10, value: 267.5 });
});

test('count: acentos, cantidades exactas, editar y quitar', () => {
  let c = addItem(emptyCount(), { name: 'Audífonos', cost: 80, qty: 1 });
  c = addItem(c, { name: 'audifonos', cost: 80, qty: 1 });
  assert.equal(c.items[extraKey('Audífonos')], 2);
  c = setCount(c, extraKey('Audífonos'), 7);
  assert.equal(c.items[extraKey('Audífonos')], 7);
  c = addItem(c, { name: 'Gorra', cost: 30, qty: 1 });
  c = editItem(c, extraKey('Gorra'), { name: 'Gorra azul', cost: 35 });
  assert.equal(c.items[extraKey('Gorra azul')], 1);
  assert.equal(extraKey('Gorra') in c.items, false);
  c = editItem(c, extraKey('Gorra azul'), { name: 'audifonos', cost: 81 }); // el nombre ya existía: se unen
  assert.equal(c.items[extraKey('Audífonos')], 8);
  assert.equal(c.extras[extraKey('Audífonos')].price, 81);
  c = setCount(c, extraKey('Audífonos'), 0);
  assert.deepEqual(c.order, []);
  assert.deepEqual(removeFromCount(addItem(emptyCount(), { name: 'x', qty: 1 }), extraKey('x')).extras, {});
});

test('count: un conteo de la versión anterior (con productos de la tienda) se convierte', () => {
  const old = { items: { a: 4, b: 2 }, order: ['a', 'b'], startedAt: 1 };
  const out = migrateLegacy(old, { a: { name: 'Cargador' }, b: { name: 'Bocina' } }, (id) => (id === 'a' ? 30 : 0));
  assert.deepEqual(countRows(out).map((r) => [r.name, r.counted, r.cost]), [['Bocina', 2, 0], ['Cargador', 4, 30]]);
  // si el producto todavía no cargó, se deja como está
  assert.equal(countRows(migrateLegacy(old, {})).length, 2);
});

test('count: texto y enlace de WhatsApp', () => {
  let c = addItem(addItem(emptyCount(), { name: 'Funda', cost: 20, qty: 5 }), { name: 'Cargador', cost: 49.5, qty: 2 });
  const text = whatsappText({ rows: countRows(c), date: new Date(2026, 10, 24, 15, 40) });
  assert.match(text, /^\*Inventario\* · Guastaccesorio/);
  assert.match(text, /Productos: 2 · Unidades: 7 · Total: \*Q199\*/);
  assert.match(text, /• Cargador: \*2\* × Q49\.50 = Q99 \(\d\d:\d\d\)\n/);
  assert.match(text, /• Funda: \*5\* × Q20 = Q100 \(\d\d:\d\d\)/);
  assert.equal(normalizePhone('+502 5555-1234'), '50255551234');
  assert.equal(normalizePhone('123'), '');
  assert.match(whatsappUrl('hola ñ', '+502 5555-1234'), /^https:\/\/wa\.me\/50255551234\?text=hola%20%C3%B1$/);
  assert.match(whatsappUrl('x'), /^https:\/\/wa\.me\/\?text=x$/);
});

test('count: cada cantidad que se agrega guarda la hora y el minuto', () => {
  const t = (h, m) => new Date(2026, 10, 24, h, m).getTime();
  let c = emptyCount();
  c = addItem(c, { name: 'Case', cost: 20, qty: 5, at: t(12, 10) });
  c = addItem(c, { name: 'case', cost: 20, qty: 3, at: t(12, 14) });
  c = addItem(c, { name: 'Funda', cost: 15, qty: 2, at: t(9, 5) });
  const rows = countRows(c);
  const caseRow = rows.find((r) => r.name === 'Case');
  assert.deepEqual(caseRow.adds.map((a) => [a.q, hhmm(a.at)]), [[5, '12:10'], [3, '12:14']]);
  assert.equal(hhmm(caseRow.lastAt), '12:14');
  assert.equal(hhmm(rows.find((r) => r.name === 'Funda').lastAt), '09:05'); // con cero a la izquierda
  // cantidad exacta: queda anotado el cambio
  c = setCount(c, extraKey('Case'), 10, t(13, 0));
  const after = countRows(c).find((r) => r.name === 'Case');
  assert.deepEqual(after.adds.slice(-1)[0], { q: 2, at: t(13, 0), set: true, cost: 20 });
  // cambiar el nombre une los historiales; quitar los borra
  c = editItem(c, extraKey('Funda'), { name: 'case', cost: 20 });
  assert.equal(countRows(c).find((r) => r.name === 'Case').adds.length, 4);
  c = removeFromCount(c, extraKey('Case'));
  assert.equal(extraKey('Case') in c.log, false);
  // un conteo guardado antes (sin historial) sigue funcionando
  assert.equal(countRows({ items: { 'n:x': 1 }, order: ['n:x'], extras: { 'n:x': { name: 'X', price: 1 } } })[0].lastAt, null);
});

test('count: agregar otro costo a un producto y corregir costos', () => {
  const t = (h, m) => new Date(2026, 10, 24, h, m).getTime();
  let c = addItem(emptyCount(), { name: 'Case', cost: 20, qty: 5, at: t(12, 0) });
  c = addItem(c, { name: 'Case', cost: 35, qty: 1, at: t(12, 5) }); // un costo nuevo, una pieza (sin escribir cantidad)
  const row = countRows(c)[0];
  assert.equal(row.counted, 6);
  assert.equal(row.subtotal, 135); // 5 × 20 + 1 × 35
  assert.equal(row.mixed, true);
  const text = whatsappText({ rows: [row], date: new Date(2026, 10, 24, 12, 6) });
  assert.match(text, /• Case: \*6\* = Q135 \(Q20×5 \+ Q35×1\) \(12:05\)/);
  // cambiar solo el nombre NO cambia los costos de cada cantidad
  let c2 = editItem(c, extraKey('Case'), { name: 'Case azul' });
  assert.equal(countRows(c2)[0].subtotal, 135);
  // dar un costo nuevo cambia el de todas las piezas
  c2 = editItem(c, extraKey('Case'), { name: 'Case', cost: 10 });
  assert.equal(countRows(c2)[0].subtotal, 60);
  assert.equal(countRows(c2)[0].mixed, false);
  // cantidad exacta menor: queda como un movimiento negativo con el costo actual
  let c3 = setCount(c, extraKey('Case'), 4, t(13, 0));
  assert.equal(countRows(c3)[0].counted, 4);
  assert.equal(countRows(c3)[0].subtotal, 135 - 2 * 35);
});

test('count: un renglón de un conteo anterior (sin costo por cantidad) conserva su total al agregar otro costo', () => {
  // 19 piezas a Q30 contadas antes de que cada cantidad guardara su costo: sin historial...
  const sinHistorial = { items: { 'n:case': 19 }, order: ['n:case'], extras: { 'n:case': { name: 'Case', price: 30 } }, startedAt: 1 };
  let c = addItem(sinHistorial, { name: 'Case', cost: 2, qty: 25 });
  let row = countRows(c)[0];
  assert.equal(row.counted, 44);
  assert.equal(row.subtotal, 620); // 19 × 30 + 25 × 2 (no 44 × 2)
  assert.deepEqual(row.costGroups, [{ cost: 30, qty: 19 }, { cost: 2, qty: 25 }]);
  // ...o con historial pero sin costo en cada entrada
  const conHoraSinCosto = { items: { 'n:case': 19 }, order: ['n:case'], extras: { 'n:case': { name: 'Case', price: 30 } }, log: { 'n:case': [{ q: 10, at: 5 }, { q: 9, at: 6 }] }, startedAt: 1 };
  c = addItem(conHoraSinCosto, { name: 'Case', cost: 2, qty: 25 });
  row = countRows(c)[0];
  assert.equal(row.subtotal, 620);
  assert.equal(row.counted, 44);
  // y si el renglón no cambia de costo, sigue igual de exacto
  c = addItem(sinHistorial, { name: 'Case', cost: 30, qty: 1 });
  assert.equal(countRows(c)[0].subtotal, 600);
  assert.equal(countRows(c)[0].mixed, false);
});

test('count: el ejemplo del Case (10 a Q10 = Q100; se olvidó uno y se agrega solo su costo Q10 → Q110)', () => {
  let c = addItem(emptyCount(), { name: 'Case', cost: 10, qty: 10 });
  assert.equal(countRows(c)[0].subtotal, 100);
  c = addItem(c, { name: 'Case', cost: 10, qty: 5 }); // otra tanda de Case: sigue siendo UN solo renglón
  assert.equal(countRows(c).length, 1);
  assert.equal(countRows(c)[0].subtotal, 150);
  c = addItem(c, { name: 'Case', cost: 10, qty: 1 }); // se olvidó uno: solo su costo (cuenta como 1 pieza)
  const row = countRows(c)[0];
  assert.equal(countRows(c).length, 1);
  assert.equal(row.counted, 16);
  assert.equal(row.subtotal, 160);
  assert.equal(row.mixed, false);
  assert.equal(countTotals(countRows(c)).value, 160);
});

import { removeEntry } from '../src/core/count.js';

test('count: borrar una cantidad que no estaba bien', () => {
  const t = (h, m) => new Date(2026, 10, 24, h, m).getTime();
  let c = addItem(emptyCount(), { name: 'Case', cost: 10, qty: 10, at: t(12, 0) });
  c = addItem(c, { name: 'Case', cost: 2, qty: 25, at: t(12, 5) }); // se equivocó: eran 2
  assert.equal(countRows(c)[0].subtotal, 150);
  c = removeEntry(c, extraKey('Case'), 1); // borra solo "+25 a Q2"
  const row = countRows(c)[0];
  assert.equal(row.counted, 10);
  assert.equal(row.subtotal, 100);
  assert.equal(row.adds.length, 1);
  assert.equal(row.mixed, false);
  // borrar la única cantidad quita el renglón
  c = removeEntry(c, extraKey('Case'), 0);
  assert.equal(countRows(c).length, 0);
  assert.equal(extraKey('Case') in c.items, false);
  // un índice que no existe no cambia nada
  const d = addItem(emptyCount(), { name: 'Funda', cost: 5, qty: 1 });
  assert.deepEqual(removeEntry(d, extraKey('Funda'), 7), d);
});

test('count: una línea por cada cantidad agregada y se corrige solo una', async () => {
  const { countLines, editLine } = await import('../src/core/count.js');
  let c = emptyCount();
  c = addItem(c, { name: 'Case', cost: 29, qty: 9, at: 1000 });
  c = addItem(c, { name: 'Case', cost: 30, qty: 5, at: 2000 });
  c = addItem(c, { name: 'Case', cost: 5, qty: 5, at: 3000 });
  const lines = countLines(c);
  assert.deepEqual(lines.map((l) => [l.q, l.cost, l.sub]), [[5, 5, 25], [5, 30, 150], [9, 29, 261]]); // la más reciente primero
  c = editLine(c, 'case', lines[1].index, { q: 4 });
  assert.deepEqual(countLines(c).map((l) => [l.q, l.cost]), [[5, 5], [4, 30], [9, 29]]);
  assert.equal(c.items.case ?? c.items[Object.keys(c.items)[0]], 18);
});
