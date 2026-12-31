// Carta de quien aún no tiene media en la temporada: conserva el diseño puesto, con guiones.
const React = require('react');
const renderer = require('react-test-renderer');
const { cardWithoutRating } = require('../src/utils/weeklyCards');
const EquippedPlayerCard = require('../src/components/profile/EquippedPlayerCard').default;
const WeeklyCard = require('../src/components/profile/WeeklyCard').default;

const card = (extra = {}) => ({ overall: 45, tier: 'bronze', position: 'forward', matches_played: 1, provisional: true, attributes: ['gol', 'asi', 'par', 'vic', 'mvp', 'exp'].map((key) => ({ key, label: key.toUpperCase(), value: 45 })), ...extra });
const render = (props) => { let tree; renderer.act(() => { tree = renderer.create(<EquippedPlayerCard name="Ana" animated={false} {...props} />); }); return tree; };
const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [n.props.children].flat(9).join(''));

it('con media no cambia nada', () => {
  const rated = card({ provisional: false, overall: 78 });
  expect(cardWithoutRating(rated)).toBe(rated);
  expect(texts(render({ equippedKey: '2026-founders', card: rated }))).toContain('78');
});

it.each(['2026-founders', '2026-plus', '2026-club-goals-50', '2026-fin-de-ano'])('%s sigue puesta sin media y sin enseñar el 45', (key) => {
  const tree = render({ equippedKey: key, card: card() });
  expect(tree.root.findAllByType(WeeklyCard)).toHaveLength(1);
  expect(texts(tree)).toEqual(expect.arrayContaining(['–', 'EN JUEGO · 1/3']));
  expect(texts(tree)).not.toContain('45');
});

it.each(['2026-nicaragua', '2026-hall-of-fame'])('%s conserva su propio pie en lugar del contador', (key) => {
  const tree = render({ equippedKey: key, card: card() });
  expect(texts(tree)).toContain('–');
  expect(texts(tree)).not.toContain('EN JUEGO · 1/3');
});

it('sin diseño puesto, la clásica como siempre', () => {
  expect(texts(render({ equippedKey: null, card: card() })).join()).toContain('EN JUEGO · 1/3');
});
