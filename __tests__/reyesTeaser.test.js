// Adelanto de la carta de Reyes: fechas (hora de Madrid), estado del jugador y pantalla.
jest.mock('../src/api/client', () => ({ api: { get: jest.fn() } }));
const React = require('react');
const renderer = require('react-test-renderer');
const { api } = require('../src/api/client');
const { REYES_CHALLENGES, REYES_END, REYES_START, reyesPhase, reyesStatus } = require('../src/components/profile/reyesTeaserDates');
const ReyesTeaser = require('../src/components/profile/ReyesTeaser').default;

const album = (extra = {}) => ({ position: 'forward', challenges: REYES_CHALLENGES, cards: [], current: null, ...extra });
const week = (extra = {}) => ({ week_start: '2027-01-04', earned: false, matches_played: 1, challenge: { position: 'forward' }, ...extra });
const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [n.props.children].flat(9).join('')).join(' | ');
const at = (iso) => jest.spyOn(Date, 'now').mockReturnValue(Date.parse(iso));
let tree;
const render = async (props) => { await renderer.act(async () => { tree = renderer.create(<ReyesTeaser name="Ana" onMatches={jest.fn()} onPosition={jest.fn()} {...props} />); }); return tree; };
const press = async (label) => renderer.act(async () => { tree.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel || '').startsWith(label))[0].props.onPress(); });

afterEach(async () => { await renderer.act(async () => tree?.unmount()); tree = null; jest.restoreAllMocks(); });

it('fases: antes, durante la semana y nada después', () => {
  expect(reyesPhase(REYES_START - 1)).toBe('soon');
  expect(reyesPhase(REYES_START)).toBe('live');
  expect(reyesPhase(REYES_END - 1)).toBe('live');
  expect(reyesPhase(REYES_END)).toBeNull();
});

it('los partidos de la semana anterior no cuentan para Reyes', () => {
  expect(reyesStatus(album({ current: { ...week({ matches_played: 2, earned: true }), week_start: '2026-12-28' } }))).toMatchObject({ played: 0, earned: false, position: 'forward' });
  expect(reyesStatus(album({ current: week() })).played).toBe(1);
  expect(reyesStatus(album({ cards: [{ key: '2027-w1' }] })).earned).toBe(true);
  expect(reyesStatus(null)).toMatchObject({ position: null, challenges: REYES_CHALLENGES });
});

it('al pulsar enseña cómo conseguirla, con tu reto marcado', async () => {
  at('2026-12-31T17:00:00Z');
  api.get.mockResolvedValue({ data: album() });
  await render();
  expect(api.get).not.toHaveBeenCalled();
  await press('Carta de Reyes');
  const shown = texts(tree);
  expect(shown).toContain('Juega 2 partidos esa semana');
  expect(shown).toContain('Delantero · tu reto');
  Object.values(REYES_CHALLENGES).forEach((text) => expect(shown).toContain(text));
  expect(shown).not.toContain('Llevas');
  expect(shown).not.toContain('Elige tu posición');
});

it('sin posición invita a elegirla; en su semana enseña el progreso', async () => {
  at('2027-01-05T17:00:00Z');
  await render({ album: album({ position: null, current: week({ challenge: null }) }) });
  await press('Carta de Reyes');
  expect(texts(tree)).toContain('Elige tu posición para tener reto');
  expect(texts(tree)).toContain('Llevas 1 de 2');
});

it('no sale si ya es tuya ni cuando acaba la semana', async () => {
  at('2027-01-06T17:00:00Z');
  await render({ album: album({ current: week({ earned: true }) }) });
  expect(tree.toJSON()).toBeNull();
  await renderer.act(async () => tree.unmount());
  at('2027-01-11T10:00:00Z');
  await render({ album: album() });
  expect(tree.toJSON()).toBeNull();
});
