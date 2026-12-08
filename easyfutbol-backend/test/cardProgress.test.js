import assert from 'node:assert/strict';
import test from 'node:test';

import { applyMatch, buildCardProgress, computePlayerCard, nextStepHint, statsFromTotals } from '../src/services/playerCardService.js';

const totals = (over = {}) => ({ matches_played: 10, goals: 6, assists: 4, saves: 0, mvp_count: 1, wins: 5, losses: 4, draws: 1, ...over });
const card = (t, position = 'forward', defense = null) => computePlayerCard(statsFromTotals(t, defense), position);

test('statsFromTotals da lo mismo que getSeasonStats (win_rate redondeado)', () => {
  assert.equal(statsFromTotals(totals()).win_rate, 50);
  assert.equal(statsFromTotals({ matches_played: 0 }).win_rate, 0);
});

test('quitar y volver a poner un partido deja los totales igual', () => {
  const match = { goals: 2, assists: 1, saves: 0, is_mvp: true, result: 'win' };
  assert.deepEqual(applyMatch(applyMatch(totals(), match, -1), match, 1), totals());
});

test('un gran partido sube la media y lo marca como subida', () => {
  const match = { goals: 3, assists: 1, saves: 0, is_mvp: true, result: 'win' };
  const after = applyMatch(totals(), match);
  const progress = buildCardProgress({ totals: after, match, position: 'forward' });
  assert.equal(progress.went_up, true);
  assert.ok(progress.after.overall > progress.before.overall);
  assert.equal(progress.after.overall, card(after).overall);
  assert.equal(progress.before.overall, card(totals()).overall);
});

test('si la media baja, la app recibe "antes" igual a "después": nunca se enseña una bajada', () => {
  const match = { goals: 0, assists: 0, saves: 0, is_mvp: false, result: 'loss' };
  const after = applyMatch(totals(), match);
  assert.ok(card(after).overall < card(totals()).overall, 'el caso de prueba tiene que bajar de verdad');
  const progress = buildCardProgress({ totals: after, match, position: 'forward' });
  assert.equal(progress.went_up, false);
  assert.equal(progress.tier_up, false);
  assert.equal(progress.before.overall, progress.after.overall);
  assert.equal(progress.before.tier, progress.after.tier);
});

test('detecta la subida de rango', () => {
  // Buscamos un jugador justo por debajo de 72 (oro) al que un partidazo sube a oro.
  let found = null;
  for (let goals = 0; goals <= 30 && !found; goals += 1) {
    const base = totals({ goals, matches_played: 12, wins: 8, losses: 3, draws: 1, mvp_count: 2, assists: 6 });
    const match = { goals: 4, assists: 2, saves: 0, is_mvp: true, result: 'win' };
    const after = applyMatch(base, match);
    if (card(base).tier === 'silver' && card(after).tier === 'gold') found = { after, match };
  }
  assert.ok(found, 'hay un caso plata → oro');
  const progress = buildCardProgress({ totals: found.after, match: found.match, position: 'forward' });
  assert.equal(progress.tier_up, true);
  assert.equal(progress.before.tier, 'silver');
  assert.equal(progress.after.tier, 'gold');
});

test('al llegar a 3 partidos la carta se desbloquea (sin "subida", es la primera media)', () => {
  const match = { goals: 1, assists: 0, saves: 0, is_mvp: false, result: 'win' };
  const after = { matches_played: 3, goals: 2, assists: 1, saves: 0, mvp_count: 0, wins: 2, losses: 1, draws: 0 };
  const progress = buildCardProgress({ totals: after, match, position: 'forward' });
  assert.equal(progress.unlocked, true);
  assert.equal(progress.went_up, false);
  assert.equal(progress.matches_to_card, 0);
});

test('con la carta aún provisional dice cuántos partidos faltan y no da pistas', () => {
  const match = { goals: 1, assists: 0, saves: 0, is_mvp: false, result: 'win' };
  const progress = buildCardProgress({ totals: { matches_played: 1, goals: 1, wins: 1 }, match, position: 'forward' });
  assert.equal(progress.matches_to_card, 2);
  assert.equal(progress.hint, null);
  assert.equal(progress.next_tier, null);
});

test('la pista siempre sube la media y es la más sencilla posible', () => {
  for (const position of ['forward', 'midfielder', 'defender', 'goalkeeper', null]) {
    const t = totals();
    const current = card(t, position).overall;
    const hint = nextStepHint(t, null, position, current);
    assert.ok(hint, `hay pista para ${position}`);
    assert.ok(hint.overall > current);
    // Comprobación independiente: aplicar ese partido da exactamente esa media.
    assert.equal(hint.overall, card(applyMatch(t, { result: 'win', goals: 0, assists: 0, saves: 0, ...{} , ...scenarioOf(hint.key) }), position).overall);
  }
});

function scenarioOf(key) {
  return {
    win: {}, win_goal: { goals: 1 }, win_assist: { assists: 1 }, win_goal_assist: { goals: 1, assists: 1 },
    win_two_goals: { goals: 2 }, win_saves: { saves: 5 }, win_more_saves: { saves: 8 },
  }[key] || {};
}

test('progreso hacia el siguiente rango y hacia el siguiente punto', () => {
  const match = { goals: 1, assists: 0, saves: 0, is_mvp: false, result: 'win' };
  const progress = buildCardProgress({ totals: applyMatch(totals(), match), match, position: 'forward' });
  assert.ok(progress.point_progress >= 0 && progress.point_progress <= 1);
  if (progress.after.tier !== 'elite') {
    assert.equal(progress.next_tier.points, progress.next_tier.at - progress.after.overall);
    assert.ok(progress.next_tier.points > 0);
  }
});

test('un defensa: quitar el partido también quita sus goles encajados', () => {
  const defense = { matches: 5, conceded: 15, average: 5.5 };
  const match = { goals: 0, assists: 0, saves: 0, is_mvp: false, result: 'win' };
  const after = applyMatch(totals(), match);
  const progress = buildCardProgress({ totals: after, match, defense, concededThisMatch: 1, position: 'defender' });
  const expectedBefore = card(totals(), 'defender', { matches: 4, conceded: 14, average: 5.5 }).overall;
  if (progress.went_up) assert.equal(progress.before.overall, expectedBefore);
  assert.equal(progress.after.overall, card(after, 'defender', defense).overall);
});

test('perfil: qué le falta a la carta de ahora, sin partido', async () => {
  const { buildCardOutlook, computePlayerCard, statsFromTotals } = await import('../src/services/playerCardService.js');
  const totals = { matches_played: 10, goals: 6, assists: 4, saves: 0, mvp_count: 1, wins: 5, losses: 4, draws: 1 };
  const outlook = buildCardOutlook({ totals, position: 'forward' });
  const card = computePlayerCard(statsFromTotals(totals, null), 'forward');
  assert.equal(outlook.overall, card.overall);
  assert.equal(outlook.tier, card.tier);
  assert.ok(outlook.point_progress >= 0 && outlook.point_progress <= 1);
  assert.ok(outlook.hint && outlook.hint.overall > card.overall);
  assert.equal(outlook.matches_to_card, 0);
  const fresh = buildCardOutlook({ totals: { ...totals, matches_played: 1, wins: 1, losses: 0, draws: 0 }, position: 'forward' });
  assert.equal(fresh.provisional, true);
  assert.equal(fresh.matches_to_card, 2);
  assert.equal(fresh.hint, null);
});
