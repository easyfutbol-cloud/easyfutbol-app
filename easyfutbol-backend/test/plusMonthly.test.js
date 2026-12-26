import test from 'node:test';
import assert from 'node:assert/strict';
import { MONTHLY_PIECES, monthEnd, monthlyView, monthsToCheck, pieceOfMonth, playedInMonth } from '../src/services/plusMonthlyRules.js';
import { FRAMES, PAINTS, PLATES, parseLook } from '../src/services/plusLookRules.js';

const at = (day) => new Date(`${day}T12:00:00Z`);
const states = (view) => view.collection.map((item) => item.state);

test('cada pieza existe en el vestuario', () => {
  for (const piece of MONTHLY_PIECES) {
    assert.ok((piece.kind === 'plate' ? PLATES : FRAMES).includes(piece.code));
    assert.ok(PAINTS.includes(piece.paint));
  }
});

test('pieceOfMonth: nada antes de diciembre de 2026 ni en meses sin pieza', () => {
  assert.equal(pieceOfMonth('2026-11'), null);
  assert.equal(pieceOfMonth('2026-12').code, 'guirnalda');
  assert.equal(pieceOfMonth('2027-12').code, 'guirnalda');
  assert.equal(pieceOfMonth('2026-05'), null);
  assert.equal(pieceOfMonth('2027-01').code, 'escarcha');
  assert.equal(pieceOfMonth('2027-07'), null);
  assert.equal(pieceOfMonth('2028-02').code, 'serpentina');
});

test('playedInMonth usa la hora de Madrid', () => {
  // 23:30 UTC del 31 de enero ya es 1 de febrero en Madrid
  const matches = [{ starts_at: '2027-01-31T23:30:00Z' }, { starts_at: '2027-01-31T20:00:00Z' }, { starts_at: '2027-01-02T20:00:00Z' }];
  assert.equal(playedInMonth(matches, '2027-01'), 2);
  assert.equal(playedInMonth(matches, '2027-02'), 1);
});

test('monthlyView antes de empezar, en mitad y al año siguiente', () => {
  const before = monthlyView({ now: at('2026-11-26'), played: 3 });
  assert.equal(before.current, null);
  assert.deepEqual([before.next.code, before.next.month, before.next.state], ['guirnalda', '2026-12', 'upcoming']);
  assert.ok(states(before).every((state) => state === 'upcoming'));

  const december = monthlyView({ now: at('2026-12-26'), played: 1 });
  assert.deepEqual([december.current.code, december.current.played, december.current.ends_on], ['guirnalda', 1, '2026-12-31']);
  assert.deepEqual([december.next.code, december.next.month], ['escarcha', '2027-01']);

  const march = monthlyView({ now: at('2027-03-10'), owned: ['escarcha'], played: 5 });
  assert.deepEqual([march.current.code, march.current.played, march.current.owned, march.current.ends_on], ['vendaval', 2, false, '2027-03-31']);
  assert.deepEqual(states(march), ['missed', 'won', 'missed', 'current', 'upcoming', 'upcoming', 'upcoming']);
  assert.equal(march.collection[2].month, '2028-02');
  assert.equal(march.next.code, 'aniversario');

  const july = monthlyView({ now: at('2027-07-02'), owned: ['escarcha', 'vendaval'] });
  assert.equal(july.current, null);
  assert.deepEqual([july.next.code, july.next.month, july.next.state], ['guirnalda', '2027-12', 'missed']);
  assert.equal(monthlyView({ now: at('2027-07-02'), owned: MONTHLY_PIECES.map((p) => p.code) }).next, null);
  assert.equal(monthlyView({ now: at('2028-01-05') }).current.code, 'escarcha');
});

test('meses que se revisan y límite para haber sido Plus', () => {
  assert.deepEqual(monthsToCheck(at('2027-01-03')), ['2027-01', '2026-12']);
  assert.equal(monthEnd('2027-12'), '2028-01-01 00:00:00');
});

test('parseLook no deja ponerse una pieza sin ganar', () => {
  assert.equal(parseLook({ plate: 'escarcha' }, []).status, 403);
  assert.equal(parseLook({ frame: 'campeon' }, [], ['escarcha']).status, 403);
  assert.equal(parseLook({ plate: 'escarcha' }, [], ['escarcha']).look.plate, 'escarcha');
});
