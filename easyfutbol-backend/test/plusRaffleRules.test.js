import test from 'node:test';
import assert from 'node:assert/strict';
import { isRaffleDue, pickWinners, raffleForDate } from '../src/services/plusRaffleRules.js';

test('el sorteo es el 25 a las 16:00 de Madrid y entra quien era Plus 5 días antes', () => {
  const { month, drawAt, cutoff } = raffleForDate(new Date('2026-12-15T10:00:00Z'));
  assert.equal(month, '2026-12');
  assert.equal(drawAt.toISOString(), '2026-12-25T15:00:00.000Z'); // invierno: UTC+1
  assert.equal(cutoff.toISOString(), '2026-12-20T15:00:00.000Z');
  assert.equal(raffleForDate(new Date('2027-07-01T10:00:00Z')).drawAt.toISOString(), '2027-07-25T14:00:00.000Z'); // verano: UTC+2
});

test('no se sortea antes de las 16:00 del 25', () => {
  assert.equal(isRaffleDue(new Date('2026-12-25T14:59:59Z')), false);
  assert.equal(isRaffleDue(new Date('2026-12-25T15:00:00Z')), true);
  assert.equal(isRaffleDue(new Date('2026-12-31T22:00:00Z')), true);
  assert.equal(isRaffleDue(new Date('2027-01-01T00:30:00Z')), false); // ya es enero en Madrid
});

test('5 ganadores distintos, o todos si hay menos', () => {
  const ids = Array.from({ length: 40 }, (_, i) => i + 1);
  const w = pickWinners(ids);
  assert.equal(w.length, 5);
  assert.equal(new Set(w).size, 5);
  assert.ok(w.every((id) => ids.includes(id)));
  assert.deepEqual(pickWinners([3, 3, 7]).sort(), [3, 7]);
  assert.deepEqual(pickWinners([]), []);
});

test('reparto uniforme: cada uno gana más o menos las mismas veces', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const wins = Object.fromEntries(ids.map((id) => [id, 0]));
  for (let i = 0; i < 20000; i += 1) pickWinners(ids).forEach((id) => { wins[id] += 1; });
  // esperado 10000 cada uno (5 de 10 en 20000 sorteos)
  for (const id of ids) assert.ok(Math.abs(wins[id] - 10000) < 500, `${id}: ${wins[id]}`);
});
