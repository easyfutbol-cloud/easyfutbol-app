const React = require('react');
const renderer = require('react-test-renderer');
const { Text } = require('react-native');
const { default: FlipCard, settleAngle } = require('../src/components/profile/FlipCard');
const CardBack = require('../src/components/profile/CardBack').default;
const { albumCardBack, profileCardBack } = require('../src/utils/cardBack');
const { CARD_BY_KEY } = require('../src/utils/weeklyCards');

const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));

it('al soltar se queda en la cara más cercana y nunca da más de media vuelta', () => {
  expect(settleAngle(0, 40, 0)).toBe(0);
  expect(settleAngle(0, 170, 0)).toBe(180);
  expect(settleAngle(0, -170, 0)).toBe(-180);
  expect(settleAngle(0, 60, 1.2)).toBe(180); // corto pero rápido
  expect(settleAngle(180, 900, 5)).toBe(360);
});

it('el reverso no se monta hasta que se toca la carta', () => {
  const onFlip = jest.fn();
  let tree;
  renderer.act(() => { tree = renderer.create(<FlipCard back={<Text>REVERSO</Text>} onFlip={onFlip}><Text>ANVERSO</Text></FlipCard>); });
  expect(texts(tree)).toEqual(['ANVERSO']);
  const button = () => tree.root.find((n) => n.props.accessibilityRole === 'button' && n.props.onPress);
  renderer.act(() => button().props.onPress());
  expect(texts(tree)).toContain('REVERSO');
  expect(onFlip).toHaveBeenLastCalledWith(true);
  renderer.act(() => button().props.onPress());
  expect(onFlip).toHaveBeenLastCalledWith(false);
  renderer.act(() => tree.unmount());
});

it('el reverso del perfil enseña lo visible y deja fuera lo oculto y los ceros', () => {
  const card = { matches_played: 12, position: 'forward' };
  const full = profileCardBack({ card, back: { member_since: '2026-04-10T10:00:00Z', matches: 12, goals: 9, assists: null, saves: 0, mvps: 1, best_streak: 5 } });
  expect(full.rows.map((r) => `${r.value} ${r.label}`)).toEqual(['12 partidos', '9 goles', '5 semanas seguidas', '1 MVP']);
  expect(full.line).toBe('Miembro desde abril de 2026');
  expect(profileCardBack({ card }).rows).toEqual([{ value: 12, label: 'partidos' }]);
  expect(profileCardBack({ card: { ...card, position: 'goalkeeper' }, back: { matches: 1, saves: 30, goals: 1 } }).rows[1]).toEqual({ value: 30, label: 'paradas' });
});

it.each(Object.keys(CARD_BY_KEY))('reverso de %s', (key) => {
  const theme = CARD_BY_KEY[key];
  const card = { overall: 80, tier: 'gold', matches_played: 10, attributes: [{ key: 'gol', label: 'GOL', value: 77 }, { key: 'asi', label: 'ASI', value: 81 }] };
  const back = albumCardBack({ card, theme });
  expect(back.rows[2]).toEqual({ value: 81, label: 'Asistencia' });
  let tree;
  renderer.act(() => { tree = renderer.create(<CardBack theme={theme} card={card} name="Rober" back={back} />); });
  expect(texts(tree)).toEqual(expect.arrayContaining(['ROBER', '80', theme.title]));
  renderer.act(() => tree.unmount());
});
