import React from 'react';
import { act, create } from 'react-test-renderer';
import { NewPlayerFunnel } from '../src/screens/AdminBusinessKpisScreen';

const textsOf = (tree) => tree.root.findAll((node) => typeof node.props?.children === 'string').map((node) => node.props.children);

const funnel = {
  window_days: 60,
  overall: {
    registrations: 40, bought: 22, played_1: 30, played_2: 15, played_3: 9, played_without_buying: 8,
    rate_bought: 0.55, rate_played_1: 0.75, rate_played_2: 0.375, rate_played_3: 0.225, repeat_rate: 0.5,
    median_days_to_first: 4, median_days_first_to_second: 9,
  },
  monthly: [
    { month: '2026-09', registrations: 40, rate_played_1: 0.75, rate_played_2: 0.375, repeat_rate: 0.5 },
    { month: '2026-10', registrations: 0, rate_played_1: null, rate_played_2: null, repeat_rate: null },
  ],
};

test('pinta los pasos del embudo con sus porcentajes', async () => {
  let tree;
  await act(async () => { tree = create(<NewPlayerFunnel funnel={funnel} />); });
  const texts = textsOf(tree);
  expect(texts).toEqual(expect.arrayContaining(['Se registran', 'Juegan 2 partidos', '75%', '50%', 'Repiten tras el primero']));
});

test('sin cuentas con plazo cumplido lo dice en vez de enseñar ceros', async () => {
  let tree;
  await act(async () => {
    tree = create(<NewPlayerFunnel funnel={{ ...funnel, overall: { ...funnel.overall, registrations: 0 }, monthly: [] }} />);
  });
  expect(textsOf(tree).join(' ')).toContain('Aún no hay cuentas');
});

test('con un backend antiguo (sin embudo) no pinta nada', async () => {
  let tree;
  await act(async () => { tree = create(<NewPlayerFunnel funnel={undefined} />); });
  expect(tree.toJSON()).toBeNull();
});
