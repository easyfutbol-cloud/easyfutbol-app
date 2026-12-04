import test from 'node:test';
import assert from 'node:assert/strict';
import { canReward, currentWeekStart, mondayOf, normalizeVideoUrl, normalizeWeekStart, summarizeAwards, weekLabel } from '../src/services/weeklyAwardsRules.js';

test('semana: solo lunes válidos', () => {
  assert.equal(normalizeWeekStart('2026-04-13'), '2026-04-13');
  assert.equal(normalizeWeekStart('2026-04-14'), null);
  assert.equal(normalizeWeekStart('2026-02-30'), null);
  assert.equal(normalizeWeekStart('nope'), null);
  assert.equal(mondayOf('2026-12-06'), '2026-11-30');
});

test('semana actual en Madrid', () => {
  // Domingo 6 dic 23:30 UTC = lunes 7 dic 00:30 en Madrid
  assert.equal(currentWeekStart(new Date('2026-12-06T23:30:00Z')), '2026-12-07');
  assert.equal(currentWeekStart(new Date('2026-12-04T10:00:00Z')), '2026-11-30');
});

test('premio solo desde la semana configurada', () => {
  assert.equal(canReward('2026-11-23'), false);
  assert.equal(canReward('2026-11-30'), true);
});

test('etiquetas y vídeo', () => {
  assert.equal(weekLabel('2026-04-13'), '13–19 abr');
  assert.equal(weekLabel('2026-04-27'), '27 abr – 3 may');
  assert.equal(normalizeVideoUrl(''), null);
  assert.equal(normalizeVideoUrl('javascript:alert(1)'), false);
  assert.equal(normalizeVideoUrl('https://instagram.com/p/x'), 'https://instagram.com/p/x');
});

test('resumen del perfil', () => {
  const s = summarizeAwards([
    { id: 1, category: 'goal', week_start: '2026-04-13' },
    { id: 2, category: 'save', week_start: '2026-05-04' },
    { id: 3, category: 'goal', week_start: '2026-05-04' },
  ]);
  assert.equal(s.goals, 2);
  assert.equal(s.saves, 1);
  assert.deepEqual(s.items.map((i) => i.id), [3, 2, 1]);
});
