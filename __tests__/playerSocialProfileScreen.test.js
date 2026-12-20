// El perfil público se ve como el Perfil privado: la carta va sobre la portada
// (si es pública) y, si no, la foto redonda con el dorsal.
/* eslint-disable react/display-name */
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (effect) => React.useEffect(effect, []),
  };
});
jest.mock('../src/components/profile/EquippedPlayerCard', () => (props) => require('react').createElement('EquippedPlayerCard', props));
jest.mock('../src/components/profile/ProfileCover', () => {
  const React = require('react');
  const ProfileCover = (props) => React.createElement('ProfileCover', props);
  return { __esModule: true, default: ProfileCover, CoverArt: (props) => React.createElement('CoverArt', props), DEFAULT_COVER: 'CESPED', hasCoverArt: () => true };
});
jest.mock('../src/components/hallOfFame/HallOfFamePlaques', () => () => null);
jest.mock('../src/components/weeklyAwards/WeeklyAwardsCard', () => () => null);
jest.mock('../src/components/profile/EvolutionChart', () => () => null);

const React = require('react');
const renderer = require('react-test-renderer');
const { api } = require('../src/api/client');
const PlayerSocialProfileScreen = require('../src/screens/PlayerSocialProfileScreen').default;

const STATS = { user: { id: 7, name: 'Lucía', avatar_url: null, primary_position: 'forward' }, friendship: { status: 'none' }, reputation: {} };
const CARD = { overall: 81, tier: 'gold', position: 'forward', matches_played: 9, attributes: [] };
let publicData;

beforeEach(() => {
  publicData = {
    is_owner: false,
    user: { cover_code: 'CESPED', nickname: 'La Pulga', shirt_number: 9, equipped_card_key: '2026-founders', profile_accent: 'orange' },
    card: CARD,
    sections: ['card', 'stats'],
    visible_stats: ['goals'],
    stats: { goals: 5 },
    streak: { current: 3 },
  };
  api.get.mockImplementation((url) => {
    if (url === '/social/users/7/stats') return Promise.resolve({ data: STATS });
    if (url === '/player-profile/7') return Promise.resolve({ data: publicData });
    return Promise.reject(new Error('Sin red en tests'));
  });
});

const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
const render = async () => {
  const navigation = { navigate: jest.fn(), push: jest.fn(), setParams: jest.fn() };
  let tree;
  await renderer.act(async () => {
    tree = renderer.create(React.createElement(PlayerSocialProfileScreen, { navigation, route: { params: { userId: 7 } } }));
  });
  await renderer.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { tree, navigation };
};

it('pone la carta pública sobre la portada, sin repetirla abajo', async () => {
  const { tree, navigation } = await render();
  const cards = tree.root.findAllByType('EquippedPlayerCard');
  expect(cards).toHaveLength(1);
  expect(cards[0].props.width).toBe(230);
  const all = texts(tree);
  expect(all).not.toContain('CARTA DE JUGADOR');
  expect(all).toContain('3 semanas');
  expect(all).toContain('«La Pulga»');

  // El álbum se abre desde su botón; tocar la carta la gira y enseña sus números
  const pressable = (label) => tree.root.findAll((n) => n.props?.onPress && n.props.accessibilityRole === 'button' && JSON.stringify(texts({ root: n })).includes(label))[0];
  renderer.act(() => pressable('Su álbum').props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('WeeklyCardsAlbum', expect.objectContaining({ userId: 7 }));
  tree.unmount();
});

it('sin carta pública enseña la foto redonda', async () => {
  publicData = { ...publicData, card: null, sections: ['stats'] };
  const { tree } = await render();
  expect(tree.root.findAllByType('EquippedPlayerCard')).toHaveLength(0);
  expect(texts(tree)).not.toContain('Su álbum');
  tree.unmount();
});

it('al dueño con la carta oculta se la enseña abajo con "Solo tú lo ves"', async () => {
  publicData = { ...publicData, is_owner: true, sections: ['stats'] };
  const { tree } = await render();
  const all = texts(tree);
  expect(all).toContain('Solo tú lo ves');
  expect(all).toContain('CARTA DE JUGADOR');
  expect(all).not.toContain('Mi álbum');
  tree.unmount();
});
