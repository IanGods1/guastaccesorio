import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUsername, validateUsername, cleanName } from '../src/core/workers.js';

test('workers: el usuario se normaliza y se valida', () => {
  assert.equal(normalizeUsername('  Ana López '), 'analopez');
  assert.equal(normalizeUsername('JOSÉ.pérez_01'), 'jose.perez_01');
  assert.equal(normalizeUsername('a/b?c'), 'abc');
  assert.equal(validateUsername('ana'), null);
  assert.match(validateUsername('ab'), /al menos 3/);
  assert.match(validateUsername('x'.repeat(21)), /hasta 20/);
  assert.match(validateUsername('._ab'), /empezar/);
  assert.match(validateUsername('Admin'), /no se puede usar/);
  assert.equal(cleanName('  Ana   López  '), 'Ana López');
});
