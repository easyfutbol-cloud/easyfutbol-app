jest.mock('../src/utils/featureUsage', () => ({ trackFeature: jest.fn() }));
const React = require('react');
const renderer = require('react-test-renderer');
const CardDuel = require('../src/components/profile/CardDuel').default;
const { trackFeature } = require('../src/utils/featureUsage');
const { buildCardDuel, canDuel, duelResultText } = require('../src/utils/cardDuel');

const card = (overall, values) => ({ overall, tier: 'gold', position: 'forward', provisional: false, matches_played: 12, attributes: Object.entries(values).map(([key, value]) => ({ key, label: key.toUpperCase(), value })) });
const A = card(80, { gol: 90, asi: 70, par: 45, vic: 75 });
const B = card(78, { gol: 80, asi: 85, par: 45, vic: 60 });

it('cada atributo es un asalto y la media el último', () => {
  const duel = buildCardDuel(A, B);
  expect(duel.rounds.map((r) => r.winner)).toEqual(['me', 'them', null, 'me', 'me']);
  expect(duel.rounds.at(-1)).toMatchObject({ key: 'overall', score: { me: 3, them: 1 } });
  expect(duel.winner).toBe('me');
  expect(buildCardDuel(B, A).winner).toBe('them');
});

it('contra un defensa solo se comparan los atributos que tienen los dos', () => {
  const defender = card(84, { gol: 60, asi: 60, def: 95, vic: 80 });
  expect(buildCardDuel(A, defender).rounds.map((r) => r.key)).toEqual(['gol', 'asi', 'vic', 'overall']);
});

it('si empatan a asaltos decide la media, y si es igual hay empate', () => {
  const close = buildCardDuel(card(80, { gol: 60, asi: 60 }), card(78, { gol: 70, asi: 70 }));
  expect(close).toMatchObject({ winner: 'them', byOverall: false });
  const tied = buildCardDuel(card(80, { gol: 60 }), card(78, { gol: 70 }));
  expect(tied).toMatchObject({ winner: 'me', byOverall: true });
  expect(duelResultText(tied, 'Ana').sub).toContain('decide la media');
  expect(duelResultText(buildCardDuel(A, A), 'Ana').title).toBe('¡EMPATE!');
});

it('sin media todavía no hay duelo', () => {
  expect(canDuel(A)).toBe(true);
  expect(canDuel({ ...A, provisional: true })).toBe(false);
  expect(canDuel(null)).toBe(false);
});

it('tocar la pantalla salta al resultado y se puede cerrar', async () => {
  const onClose = jest.fn();
  let tree;
  await renderer.act(async () => { tree = renderer.create(<CardDuel visible me={{ card: A, name: 'Rober' }} them={{ card: B, name: 'Ana Gil' }} onClose={onClose} />); });
  const texts = () => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
  expect(texts()).toContain('DUELO DE CARTAS');
  await renderer.act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === 'Saltar al resultado' && n.props.onPress)[0].props.onPress(); });
  expect(texts()).toEqual(expect.arrayContaining(['¡GANA TU CARTA!', 'Por 3-1 en asaltos', 'Repetir']));
  expect(trackFeature).not.toHaveBeenCalled();
  const share = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress && n.findAll((c) => c.type === 'Text' && c.props.children === 'Compartir').length)[0];
  await renderer.act(async () => { share.props.onPress(); });
  expect(trackFeature).toHaveBeenCalledWith('duel_shares');
  const close = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress && n.findAll((c) => c.type === 'Text' && c.props.children === 'Cerrar').length)[0];
  await renderer.act(async () => { close.props.onPress(); });
  renderer.act(() => tree.unmount());
  expect(onClose).toHaveBeenCalled();
});
