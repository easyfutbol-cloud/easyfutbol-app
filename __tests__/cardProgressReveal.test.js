import React from 'react';
import { act, create } from 'react-test-renderer';
import CardProgressReveal, { progressLines, revealKind } from '../src/components/profile/CardProgressReveal';

const attrs = [{ key: 'gol', label: 'GOL', value: 70 }, { key: 'asi', label: 'ASI', value: 60 }];
const after = (overall, tier, extra = {}) => ({ overall, tier, provisional: false, matches_played: 12, position: 'forward', attributes: attrs, ...extra });

const UP = { before: { overall: 66, tier: 'silver', provisional: false }, after: after(68, 'silver'), went_up: true, tier_up: false, unlocked: false, point_progress: 0.4, next_tier: { tier: 'gold', label: 'Oro', at: 72, points: 4 }, matches_to_card: 0, hint: { key: 'win_goal', text: 'Gana y marca un gol', overall: 69 } };
const TIER_UP = { ...UP, before: { overall: 71, tier: 'silver', provisional: false }, after: after(73, 'gold'), tier_up: true, next_tier: { tier: 'elite', label: 'Élite', at: 84, points: 11 } };
const STATIC = { ...UP, before: { overall: 66, tier: 'silver', provisional: false }, after: after(66, 'silver'), went_up: false };
const PROVISIONAL = { ...STATIC, after: after(55, 'bronze', { provisional: true, matches_played: 1 }), before: { overall: 55, tier: 'bronze', provisional: true }, matches_to_card: 2, hint: null, next_tier: null, point_progress: null };

const texts = (tree) => tree.root.findAll((n) => typeof n.props?.children === 'string' || typeof n.props?.children === 'number').map((n) => String(n.props.children));
const allText = (tree) => JSON.stringify(tree.toJSON());

async function play(progress, ms = 8000) {
  jest.useFakeTimers();
  let tree;
  await act(async () => { tree = create(<CardProgressReveal visible progress={progress} name="Ana" onClose={() => {}} />); });
  for (let t = 0; t < ms; t += 50) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { jest.advanceTimersByTime(50); });
  }
  return tree;
}

afterEach(() => jest.useRealTimers());

test('elige la secuencia correcta', () => {
  expect(revealKind(UP)).toBe('up');
  expect(revealKind(TIER_UP)).toBe('tier_up');
  expect(revealKind(STATIC)).toBe('static');
  expect(revealKind({ ...UP, unlocked: true })).toBe('unlocked');
  expect(revealKind(null)).toBeNull();
});

test('lo que falta: pista y rango, siempre en positivo', () => {
  const lines = progressLines(UP).map((l) => l.text);
  expect(lines).toEqual(['Gana y marca un gol y subes a 69', 'Te faltan 4 puntos para ORO']);
  expect(progressLines(PROVISIONAL).map((l) => l.text)).toEqual(['Juega 2 partidos más para estrenar tu media']);
  expect(progressLines({ ...STATIC, hint: null, next_tier: null, after: after(90, 'elite') })[0].text).toMatch(/Élite/);
  const everything = [UP, TIER_UP, STATIC, PROVISIONAL].flatMap(progressLines).map((l) => l.text).join(' ');
  expect(everything).not.toMatch(/baja|bajar|pierdes|perder/i);
});

test('si sube, el número cuenta de 66 a 68 y sale el +2', async () => {
  const tree = await play(UP);
  const t = texts(tree);
  expect(t).toContain('68');
  expect(t).toContain('+2');
  expect(t).toContain('¡Tu media sube!');
  expect(allText(tree)).not.toContain('SUBES A');
  await act(async () => tree.unmount());
});

test('si sube de rango, la carta acaba en oro y sale "¡SUBES A ORO!"', async () => {
  const tree = await play(TIER_UP);
  expect(texts(tree)).toContain('¡SUBES A ORO!');
  expect(texts(tree)).toContain('73');
  // El borde de la carta ya es el del nuevo rango (el pie dice ORO).
  expect(allText(tree)).toContain('ORO · 12 PJ');
  await act(async () => tree.unmount());
});

test('si no sube no hay animación de subida ni ningún "-"', async () => {
  const tree = await play(STATIC);
  const t = texts(tree);
  expect(t).toContain('Tu carta');
  expect(t.some((x) => /^[+-]\d/.test(x))).toBe(false);
  expect(t).toContain('66');
  await act(async () => tree.unmount());
});

test('con la carta provisional dice cuántos partidos faltan', async () => {
  const tree = await play(PROVISIONAL, 2000);
  expect(allText(tree)).toContain('Juega 2 partidos más');
  await act(async () => tree.unmount());
});

test('compartir: titular solo cuando sube, y botón solo entonces', async () => {
  const { ratingShareHeadline } = require('../src/components/profile/RatingShareCard');
  expect(ratingShareHeadline(UP)).toBe('¡MI MEDIA SUBE!');
  expect(ratingShareHeadline(TIER_UP)).toBe('¡SUBO A ORO!');
  expect(ratingShareHeadline({ ...UP, unlocked: true })).toBe('¡ESTRENO MEDIA!');
  expect(ratingShareHeadline(STATIC)).toBeNull();
  const up = await play(UP);
  expect(allText(up)).toContain('Compartir en Instagram');
  await act(async () => up.unmount());
  const flat = await play(STATIC);
  expect(allText(flat)).not.toContain('Compartir en Instagram');
  await act(async () => flat.unmount());
});
