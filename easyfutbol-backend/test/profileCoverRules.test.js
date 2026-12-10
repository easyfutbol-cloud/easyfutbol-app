import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_COVERS, evaluateCovers, isCoverUnlocked, publicCoverCode } from '../src/services/profileCoverRules.js';

test('las portadas libres están desbloqueadas para un jugador nuevo', () => {
  const covers = evaluateCovers({});
  const free = covers.filter((c) => c.free);
  assert.ok(free.length >= 4);
  assert.ok(free.every((c) => c.unlocked));
  assert.ok(covers.filter((c) => !c.free).every((c) => !c.unlocked && c.progress === 0));
});

test('una portada de reto se desbloquea al llegar al objetivo y el progreso no se pasa', () => {
  const byCode = (metrics) => Object.fromEntries(evaluateCovers(metrics).map((c) => [c.code, c]));
  assert.equal(byCode({ goals: 24 }).GOLEADOR.unlocked, false);
  assert.equal(byCode({ goals: 24 }).GOLEADOR.progress, 24);
  assert.equal(byCode({ goals: 25 }).GOLEADOR.unlocked, true);
  assert.equal(byCode({ goals: 90 }).GOLEADOR.progress, 25);
  assert.equal(byCode({ best_streak: 8 }).RACHA.unlocked, true);
  assert.equal(byCode({ lineup_wins: 1, weekly_awards: 1 }).EL8.unlocked, true);
  assert.equal(byCode({ lineup_wins: 1, weekly_awards: 1 }).PREMIO.unlocked, true);
});

test('solo se puede elegir lo desbloqueado y que existe', () => {
  assert.equal(isCoverUnlocked('CESPED', {}), true);
  assert.equal(isCoverUnlocked('VETERANO', { matches_played: 49 }), false);
  assert.equal(isCoverUnlocked('VETERANO', { matches_played: 50 }), true);
  assert.equal(isCoverUnlocked('NO_EXISTE', { matches_played: 999 }), false);
  assert.equal(publicCoverCode('NO_EXISTE'), 'CESPED');
  assert.equal(publicCoverCode(null), 'CESPED');
  assert.equal(publicCoverCode('MVP'), 'MVP');
});

test('los códigos son únicos y las de reto tienen regla completa', () => {
  assert.equal(new Set(PROFILE_COVERS.map((c) => c.code)).size, PROFILE_COVERS.length);
  for (const cover of PROFILE_COVERS.filter((c) => !c.free)) {
    assert.ok(cover.metric && cover.target > 0 && cover.requirement, cover.code);
  }
});

test('las cartas legendarias y de evento traen su portada; las temáticas no', () => {
  const covers = evaluateCovers({}, ['2026-fin-de-ano', '2027-w2', '2027-w6', '2027-w6']);
  const events = covers.filter((c) => c.event);
  assert.deepEqual(events.map((c) => c.code), ['CARD:2026-fin-de-ano', 'CARD:2027-w6']);
  assert.equal(events[0].name, 'Fin de año 2026');
  assert.equal(events[0].legendary, true);
  assert.equal(events[1].legendary, false);
  assert.ok(events.every((c) => c.unlocked));
});

test('solo se puede poner la portada de una carta que tienes', () => {
  assert.equal(isCoverUnlocked('CARD:2027-w1', {}, ['2027-w1']), true);
  assert.equal(isCoverUnlocked('CARD:2027-w1', {}, []), false);
  assert.equal(isCoverUnlocked('CARD:2027-w2', {}, ['2027-w2']), false); // temática: sin portada
  assert.equal(publicCoverCode('CARD:2027-w43'), 'CARD:2027-w43');
  assert.equal(publicCoverCode('CARD:2027-w2'), 'CESPED');
  assert.equal(publicCoverCode('CARD:'), 'CESPED');
});
