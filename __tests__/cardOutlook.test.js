import React from 'react';
import { act, create } from 'react-test-renderer';
import CardOutlook, { outlookLines } from '../src/components/profile/CardOutlook';

const OUTLOOK = { overall: 68, tier: 'silver', provisional: false, point_progress: 0.4, next_tier: { tier: 'gold', label: 'Oro', at: 72, points: 4 }, matches_to_card: 0, hint: { key: 'win_goal', text: 'Gana y marca un gol', overall: 69 } };

test('en tu perfil: cuánto te falta para subir, solo en positivo', () => {
  expect(outlookLines(OUTLOOK).map((l) => l.text)).toEqual(['Gana y marca un gol y subes a 69', 'Te faltan 4 puntos para ORO']);
  expect(outlookLines({ ...OUTLOOK, provisional: true, matches_to_card: 1, hint: null, next_tier: null }).map((l) => l.text))
    .toEqual(['Juega 1 partido más para estrenar tu media']);
  expect(outlookLines(null)).toEqual([]);
});

const render = (el) => { let tree; act(() => { tree = create(el); }); return tree; };

test('pinta la barra hacia el siguiente punto', () => {
  const json = JSON.stringify(render(<CardOutlook outlook={OUTLOOK} />).toJSON());
  expect(json).toContain('Hacia el 69');
  expect(json).toContain('40%');
  expect(json).not.toMatch(/baja|pierdes/i);
  expect(render(<CardOutlook outlook={null} />).toJSON()).toBeNull();
});
