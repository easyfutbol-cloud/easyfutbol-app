const React = require('react');
const renderer = require('react-test-renderer');
const { pendingPacks } = require('../src/utils/cardPacks');
const { topBadge, partnerLinksText } = require('../src/components/profile/SeasonHighlights');
const { teamResultText } = require('../src/components/matches/TeamDuel');
const PackOpening = require('../src/components/profile/PackOpening').default;
const { api } = require('../src/api/client');

const stats = { overall: 80, tier: 'gold', position: 'forward', provisional: false, matches_played: 12, attributes: [{ key: 'gol', label: 'GOL', value: 90 }] };
const item = { key: '2026-fin-de-ano', via: 'welcome', earned_at: '2026-12-26T09:00:00.000Z', card: stats };
const NOW = Date.parse('2026-12-28T12:00:00Z');
// Con "Reducir movimiento" no hay animaciones que esperar: se prueba el recorrido.
jest.mock('../src/components/profile/legendMotion', () => ({ ...jest.requireActual('../src/components/profile/legendMotion'), useReduceMotion: () => true }));

describe('qué cartas salen como sobre', () => {
  it('solo las nuevas, conocidas y sin abrir, de más antigua a más nueva', () => {
    const cards = [
      { key: '2027-w1', earned_at: '2026-12-27T10:00:00Z' }, item,
      { key: '2026-founders', earned_at: '2026-12-10T10:00:00Z' },
      { key: 'carta-del-futuro', earned_at: '2026-12-27T10:00:00Z' },
    ];
    expect(pendingPacks(cards, [], NOW).map((c) => c.key)).toEqual(['2026-fin-de-ano', '2027-w1']);
    expect(pendingPacks(cards, ['2026-fin-de-ano'], NOW).map((c) => c.key)).toEqual(['2027-w1']);
  });
  it('al reinstalar no vuelven las de hace más de un mes; sin fecha, nunca', () => {
    expect(pendingPacks([item], [], Date.parse('2027-02-01T00:00:00Z'))).toEqual([]);
    expect(pendingPacks([{ key: '2027-w1' }], [], NOW)).toEqual([]);
    expect(pendingPacks(undefined, [], NOW)).toEqual([]);
  });
});

it('sobre → reverso → carta, y se puede poner en el perfil', async () => {
  api.put = jest.fn(() => Promise.resolve({ data: { ok: true } }));
  const onOpened = jest.fn(); const onEquipped = jest.fn(); const onNext = jest.fn();
  let tree;
  await renderer.act(async () => { tree = renderer.create(<PackOpening item={item} player={{ name: 'Rober' }} left={1} onOpened={onOpened} onEquipped={onEquipped} onNext={onNext} onLater={() => {}} />); });
  const texts = () => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
  const press = async (label) => renderer.act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress(); });
  const pressText = async (text) => renderer.act(async () => {
    tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress && n.findAll((c) => c.type === 'Text' && [].concat(c.props.children).join('') === text).length)[0].props.onPress();
  });
  expect(texts()).toContain('¡Tienes una carta nueva!');
  expect(texts().some((t) => t.includes('Fin de año'))).toBe(false);
  await press('Abrir el sobre');
  expect(onOpened).toHaveBeenCalledWith('2026-fin-de-ano');
  expect(texts()).toContain('Dale la vuelta');
  await press('Carta nueva boca abajo');
  expect(texts()).toEqual(expect.arrayContaining(['Fin de año 2026', 'Carta legendaria', 'Abrir el siguiente (1)']));
  await pressText('Ponérmela');
  expect(api.put).toHaveBeenCalledWith('/weekly-cards/me/equipped', { card_key: '2026-fin-de-ano' });
  expect(onEquipped).toHaveBeenCalled();
  expect(texts()).toContain('La llevas puesta');
  await pressText('Abrir el siguiente (1)');
  expect(onNext).toHaveBeenCalledTimes(1);
  renderer.act(() => tree.unmount());
});

it('textos de la temporada', () => {
  expect(topBadge({ position: 2, percent: 1 })).toBe('Nº 2');
  expect(topBadge({ position: 12, percent: 8 })).toBe('Top 8 %');
  expect(partnerLinksText({ to_me: 6, from_me: 4 })).toBe('Te ha dado 6 goles y le has dado 4');
  expect(partnerLinksText({ to_me: 0, from_me: 1 })).toBe('Le has dado 1 gol');
  expect(partnerLinksText(null)).toBeNull();
});

it('resultado del duelo de equipos según quién lo mira', () => {
  const sides = { me: 'black', them: 'white' };
  expect(teamResultText({ winner: 'me' }, sides, 'black').title).toBe('¡SOIS FAVORITOS!');
  expect(teamResultText({ winner: 'them' }, sides, 'black').title).toBe('FAVORITO: BLANCO');
  expect(teamResultText({ winner: 'me' }, sides, null).title).toBe('FAVORITO: NEGRO');
  expect(teamResultText({ winner: null }, sides, null).title).toBe('¡IGUALADOS!');
});
