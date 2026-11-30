import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCost, decodeCost, looksLikeCode, COST_KEY } from '../src/core/costcode.js';

test('costcode: la tabla SUMEXICANO', () => {
  assert.equal(COST_KEY, 'SUMEXICANO');
  const letters = { 0: 'S', 1: 'U', 2: 'M', 3: 'E', 4: 'X', 5: 'I', 6: 'C', 7: 'A', 8: 'N', 9: 'O' };
  for (const [d, l] of Object.entries(letters)) assert.equal(encodeCost(Number(d) + 10), 'U' + l); // 10..19 → U + letra
  assert.equal(encodeCost(1234567890), 'UMEXICANOS');
});

test('costcode: ejemplos del negocio', () => {
  assert.equal(encodeCost(15), 'UI');
  assert.equal(encodeCost(70), 'AS');
  assert.equal(encodeCost(120), 'UMS');
  assert.equal(encodeCost(25), 'MI');
  assert.equal(encodeCost(49.5), 'XO.I');
  assert.equal(encodeCost(6.67), 'C.CA');
  assert.equal(encodeCost(0), '');
  assert.equal(encodeCost(-3), '');
  assert.equal(encodeCost('abc'), '');
});

test('costcode: se puede volver al número', () => {
  for (const n of [1, 9, 10, 15, 70, 120, 49.5, 6.67, 1999.99, 0.5]) assert.equal(decodeCost(encodeCost(n)), n);
  assert.equal(decodeCost(' ui '), 15);
  assert.equal(decodeCost('xo.i'), 49.5);
  assert.equal(decodeCost('UZ'), null);
  assert.equal(decodeCost('15'), null);
  assert.equal(decodeCost(''), null);
  assert.equal(looksLikeCode('UI'), true);
  assert.equal(looksLikeCode('15'), false);
  assert.equal(looksLikeCode('1U'), false);
});
