import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyCount, addItem, editItem, setCount, removeFromCount, countRows, countTotals, migrateLegacy, extraKey, isExtra, whatsappText, whatsappUrl, normalizePhone } from '../src/core/count.js';

test('count: cada producto lleva nombre, cuántos hay y costo; el mismo nombre se suma', () => {
  let c = emptyCount();
  c = addItem(c, { name: 'Funda', cost: 20, qty: 5 });
  c = addItem(c, { name: 'Cargador', cost: 50, qty: 2 });
  c = addItem(c, { name: '  funda ', cost: 22.5, qty: 3 }); // mismo nombre (otra mayúscula/espacios): se suma
  assert.equal(c.items[extraKey('Funda')], 8);
  assert.equal(c.extras[extraKey('Funda')].name, 'Funda'); // conserva cómo se escribió primero
  assert.equal(c.extras[extraKey('Funda')].price, 22.5); // y queda el último costo
  assert.deepEqual(c.order, [extraKey('Funda'), extraKey('Cargador')]); // el último apuntado primero
  assert.ok(isExtra(extraKey('x')));
  const rows = countRows(c);
  assert.deepEqual(rows.map((r) => [r.name, r.counted, r.cost, r.subtotal]), [['Funda', 8, 22.5, 180], ['Cargador', 2, 50, 100]]);
  assert.deepEqual(countTotals(rows), { products: 2, units: 10, value: 280 });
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
  assert.match(text, /• Cargador: \*2\* × Q49\.50 = Q99\n/);
  assert.match(text, /• Funda: \*5\* × Q20 = Q100/);
  assert.equal(normalizePhone('+502 5555-1234'), '50255551234');
  assert.equal(normalizePhone('123'), '');
  assert.match(whatsappUrl('hola ñ', '+502 5555-1234'), /^https:\/\/wa\.me\/50255551234\?text=hola%20%C3%B1$/);
  assert.match(whatsappUrl('x'), /^https:\/\/wa\.me\/\?text=x$/);
});
