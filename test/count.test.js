import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyCount, addToCount, setCount, removeFromCount, countRows, countTotals, uncountedProducts, whatsappText, whatsappUrl, normalizePhone } from '../src/core/count.js';

const products = { a: { name: 'Cargador', category: 'Cargadores' }, b: { name: 'Bocina', category: 'Bocinas' }, c: { name: 'Gorra' } };
const stocks = { a: 19, b: 5, c: 3 };

test('count: lo contado se suma por producto y lo último contado va primero', () => {
  let c = emptyCount();
  c = addToCount(c, 'a', 5);
  c = addToCount(c, 'b', 2);
  c = addToCount(c, 'a', 15); // el mismo producto: se suma
  assert.equal(c.items.a, 20);
  assert.deepEqual(c.order, ['a', 'b']);
  c = setCount(c, 'b', 7);
  assert.equal(c.items.b, 7);
  c = setCount(c, 'b', 0); // cantidad 0 = quitar
  assert.deepEqual(Object.keys(c.items), ['a']);
  assert.deepEqual(removeFromCount(c, 'a').order, []);
});

test('count: filas, diferencias y productos sin contar', () => {
  let c = emptyCount();
  c = addToCount(c, 'a', 20);
  c = addToCount(c, 'b', 5);
  const rows = countRows(c, products, stocks);
  assert.deepEqual(rows.map((r) => [r.name, r.counted, r.system, r.diff]), [['Bocina', 5, 5, 0], ['Cargador', 20, 19, 1]]);
  assert.deepEqual(countTotals(rows), { products: 2, units: 25, different: 1, news: 0 });
  const list = Object.entries(products).map(([id, p]) => ({ id, ...p }));
  assert.deepEqual(uncountedProducts(c, list, stocks).map((p) => p.name), ['Gorra']);
  assert.equal(countRows(addToCount(emptyCount(), 'zzz', 1), products, stocks)[0].gone, true);
});

test('count: texto y enlace de WhatsApp', () => {
  let c = addToCount(addToCount(emptyCount(), 'a', 20), 'b', 5);
  const rows = countRows(c, products, stocks);
  const text = whatsappText({ rows, uncounted: [{ name: 'Gorra' }], date: new Date(2026, 10, 24, 15, 40) });
  assert.match(text, /^\*Inventario\* · Guastaccesorio/);
  assert.match(text, /Contados: 2 productos · 25 unidades/);
  assert.match(text, /• Bocina: \*5\*\n/);
  assert.match(text, /• Cargador: \*20\* \(sistema 19, \+1\)/);
  assert.match(text, /Sin contar \(1\): Gorra/);
  assert.equal(normalizePhone('+502 5555-1234'), '50255551234');
  assert.equal(normalizePhone('123'), '');
  assert.match(whatsappUrl('hola ñ', '+502 5555-1234'), /^https:\/\/wa\.me\/50255551234\?text=hola%20%C3%B1$/);
  assert.match(whatsappUrl('x'), /^https:\/\/wa\.me\/\?text=x$/);
});

import { addExtra, editExtra, extraKey, isExtra } from '../src/core/count.js';

test('count: productos que no están registrados (nombre, precio y cantidad; se suman)', () => {
  let c = emptyCount();
  c = addExtra(c, { name: 'Audífonos Pro', price: 80, qty: 3 });
  c = addExtra(c, { name: '  audifonos   pro ', price: 85, qty: 2 }); // mismo nombre (sin acentos/mayúsculas): se suma
  const key = extraKey('Audífonos Pro');
  assert.equal(c.items[key], 5);
  assert.equal(c.extras[key].price, 85); // queda el último precio
  assert.deepEqual(c.order, [key]);
  assert.ok(isExtra(key));
  c = addToCount(c, 'a', 4);
  const rows = countRows(c, products, stocks);
  assert.deepEqual(rows.map((r) => [r.name, r.counted, r.isNew ?? false, r.price ?? null]), [['Cargador', 4, false, null], ['Audífonos Pro', 5, true, 85]]);
  assert.deepEqual(countTotals(rows), { products: 2, units: 9, different: 1, news: 1 });
  const text = whatsappText({ rows });
  assert.match(text, /Productos nuevos \(sin registrar\): 1/);
  assert.match(text, /• Audífonos Pro: \*5\* — NUEVO, sin registrar · Q85/);
  // editar el nombre y el precio; si el nombre ya existe, se unen
  c = editExtra(c, key, { name: 'Audífonos Max', price: 90 });
  assert.equal(c.items[extraKey('Audífonos Max')], 5);
  assert.equal(key in c.items, false);
  c = addExtra(c, { name: 'Funda', price: 20, qty: 1 });
  c = editExtra(c, extraKey('Funda'), { name: 'audifonos max', price: 91 });
  assert.equal(c.items[extraKey('Audífonos Max')], 6);
  assert.equal(c.extras[extraKey('Audífonos Max')].price, 91);
  // quitar un producto nuevo borra también sus datos
  c = removeFromCount(c, extraKey('Audífonos Max'));
  assert.equal(extraKey('Audífonos Max') in c.extras, false);
  // los conteos guardados antes (sin "extras") siguen funcionando
  assert.equal(countRows({ items: { a: 1 }, order: ['a'] }, products, stocks).length, 1);
});
