import test from 'node:test';
import assert from 'node:assert/strict';
import { coversContinuously, isRaffleDue, pickWinners, raffleForDate } from '../src/services/plusRaffleRules.js';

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

test('un solo ganador del sorteo; pickWinners también sabe sacar varios distintos', () => {
  const ids = Array.from({ length: 40 }, (_, i) => i + 1);
  assert.equal(pickWinners(ids).length, 1);
  assert.ok(ids.includes(pickWinners(ids)[0]));
  const w = pickWinners(ids, 5);
  assert.equal(w.length, 5);
  assert.equal(new Set(w).size, 5);
  assert.ok(w.every((id) => ids.includes(id)));
  assert.deepEqual(pickWinners([3, 3, 7], 5).sort(), [3, 7]);
  assert.deepEqual(pickWinners([]), []);
});

test('reparto uniforme: cada uno gana más o menos las mismas veces', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const wins = Object.fromEntries(ids.map((id) => [id, 0]));
  for (let i = 0; i < 20000; i += 1) pickWinners(ids, 5).forEach((id) => { wins[id] += 1; });
  // esperado 10000 cada uno (5 de 10 en 20000 sorteos)
  for (const id of ids) assert.ok(Math.abs(wins[id] - 10000) < 500, `${id}: ${wins[id]}`);
});

test('solo entra quien ha sido Plus sin interrupción desde el corte hasta el sorteo', () => {
  const from = new Date('2026-12-20T15:00:00Z');
  const to = new Date('2026-12-25T15:00:00Z');
  const p = (start, end) => ({ start: new Date(start), end: end ? new Date(end) : null });
  assert.equal(coversContinuously([p('2026-11-01T10:00Z', '2027-01-01T10:00Z')], from, to), true);
  assert.equal(coversContinuously([p('2026-11-01T10:00Z', null)], from, to), true);
  // se hizo Plus el 22: tarde
  assert.equal(coversContinuously([p('2026-12-22T10:00Z', '2027-01-22T10:00Z')], from, to), false);
  // era Plus, lo dejó el 21 y volvió el 23: corte
  assert.equal(coversContinuously([p('2026-11-01T10:00Z', '2026-12-21T10:00Z'), p('2026-12-23T10:00Z', '2027-01-23T10:00Z')], from, to), false);
  // se le acaba antes del sorteo
  assert.equal(coversContinuously([p('2026-11-01T10:00Z', '2026-12-25T14:00Z')], from, to), false);
  // regalo que acaba a las 23:59:59 y otro que empieza a las 00:00:00: sin corte
  assert.equal(coversContinuously([p('2026-11-30T23:00:00Z', '2026-12-22T22:59:59Z'), p('2026-12-22T23:00:00Z', '2027-01-22T23:00:00Z')], from, to), true);
  // dos suscripciones que se solapan
  assert.equal(coversContinuously([p('2026-12-01T10:00Z', '2026-12-24T10:00Z'), p('2026-12-10T10:00Z', '2027-01-10T10:00Z')], from, to), true);
  assert.equal(coversContinuously([], from, to), false);
});
