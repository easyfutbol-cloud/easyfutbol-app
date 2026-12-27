// La pestaña Perfil se ve como tu perfil público (portada, dorsal, carta) y
// arriba, a la vista, los botones de plan, EasyPass y colaboraciones.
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
jest.mock('../src/components/social/FriendSearchCard', () => () => null);

const React = require('react');
const renderer = require('react-test-renderer');
const AsyncStorage = require('@react-native-async-storage/async-storage');
const { api } = require('../src/api/client');
const ProfileScreen = require('../src/screens/ProfileScreen').default;

const USER = { id: 42, name: 'Roberto', email: 'r@test.invalid', role: 'jugador', created_at: '2026-04-01T10:00:00Z', subscription_plan: 'plus' };
const PUBLIC = {
  user: { cover_code: 'CARD:2026-founders', nickname: 'El Mago', shirt_number: 10, equipped_card_key: '2026-founders', profile_accent: 'orange', avatar_url: null },
  card: { overall: 73, tier: 'gold', position: 'forward', matches_played: 12, attributes: [] },
};
// El falso servidor recuerda las secciones públicas entre una carga y otra.
let publicSections = ['card', 'stats'];

const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body), text: () => Promise.resolve('') });

beforeEach(async () => {
  publicSections = ['card', 'stats'];
  api.patch.mockClear();
  api.patch.mockImplementation((url, body) => {
    if (body?.profile_sections) publicSections = body.profile_sections;
    return Promise.resolve({ data: { ok: true } });
  });
  await AsyncStorage.setItem('user', JSON.stringify({ id: USER.id }));
  global.fetch.mockImplementation((url) => {
    if (url.endsWith('/health')) return json({ ok: true });
    if (url.endsWith('/me/profile')) return json({ user: USER, stats: { matches_played: 12, goals: 9, mvps: 2 } });
    if (url.endsWith('/me/credits')) return json({ credits: 3 });
    return json({}, 404);
  });
  api.get.mockImplementation((url) => {
    if (url === `/player-profile/${USER.id}`) return Promise.resolve({ data: { ...PUBLIC, sections: publicSections } });
    if (url === '/player-profile/me/covers') return Promise.resolve({ data: { covers: [{ code: 'CESPED', name: 'Césped', free: true, unlocked: true }], event_covers: { owned: 0, total: 20 } } });
    return Promise.reject(new Error('Sin red en tests'));
  });
});

// Cada pantalla se cierra al acabar: si no, sus temporizadores saltan en otra prueba.
const open = [];
const mount = (navigation) => { const tree = renderer.create(React.createElement(ProfileScreen, { navigation })); open.push(tree); return tree; };
afterEach(() => renderer.act(() => { open.splice(0).forEach((tree) => tree.unmount()); }));

const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));

const renderProfile = async () => {
  const navigation = { navigate: jest.fn(), replace: jest.fn(), dispatch: jest.fn() };
  let tree;
  await renderer.act(async () => { tree = mount(navigation); });
  await renderer.act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
};

it('enseña la cabecera del perfil público con la carta y los botones arriba', async () => {
  const navigation = { navigate: jest.fn(), replace: jest.fn(), dispatch: jest.fn() };
  let tree;
  await renderer.act(async () => { tree = mount(navigation); });
  await renderer.act(async () => { await new Promise((r) => setTimeout(r, 0)); });

  expect(tree.root.findByType('ProfileCover').props.code).toBe('CARD:2026-founders');
  const card = tree.root.findByType('EquippedPlayerCard');
  expect(card.props.equippedKey).toBe('2026-founders');
  expect(card.props.shirtNumber).toBe(10);
  // La foto se cambia con la cámara; tocar la carta la gira
  expect(tree.root.findAll((n) => n.props?.accessibilityLabel === 'Cambiar foto de perfil' && n.props?.onPress).length).toBeGreaterThan(0);
  const all = texts(tree);
  expect(all).toContain('«El Mago»');
  ['Mi plan', 'EasyPass', 'Colaboraciones', 'Editar perfil', 'Cómo me ven', 'MÁS OPCIONES'].forEach((t) => expect(all).toContain(t));
  expect(all).toContain('Plus activo');
  expect(all).toContain('3 disponibles');
  // Los botones van antes que el resto de opciones
  expect(all.indexOf('Colaboraciones')).toBeLessThan(all.indexOf('MÁS OPCIONES'));
  expect(all.indexOf('MÁS OPCIONES')).toBeLessThan(all.indexOf('Cerrar sesión'));

  const press = (label) => tree.root.findAll((n) => n.props?.onPress && texts({ root: n }).includes(label))[0].props.onPress();
  renderer.act(() => press('Mi plan'));
  expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  renderer.act(() => press('Cómo me ven'));
  expect(navigation.navigate).toHaveBeenCalledWith('PlayerSocialProfile', { userId: 42 });
  renderer.act(() => press('Cambiar carta'));
  expect(navigation.navigate).toHaveBeenCalledWith('WeeklyCardsAlbum');
  await renderer.act(async () => { press('Cambiar portada'); });
  expect(api.get).toHaveBeenCalledWith('/player-profile/me/covers');
  expect(texts(tree)).toContain('Elige tu portada');
  const { Alert, Linking } = require('react-native');
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  renderer.act(() => press('WhatsApp'));
  expect(alertSpy).toHaveBeenCalledWith('Grupos de WhatsApp', expect.any(String), expect.any(Array));
  const options = alertSpy.mock.calls[0][2];
  expect(options.map((o) => o.text)).toEqual(['Valladolid', 'Asturias', 'Cancelar']);
  alertSpy.mockRestore();
  renderer.act(() => press('Colaboraciones'));
  expect(texts(tree)).toContain('Colaboraciones activas');
  renderer.act(() => tree.unmount());
});

it('el interruptor «Mostrar mi carta» cambia la carta por la foto, lo recuerda y la quita del perfil público', async () => {
  const { Switch } = require('react-native');
  const tree = await renderProfile();
  expect(tree.root.findAllByType('EquippedPlayerCard')).toHaveLength(1);
  const toggle = tree.root.findByType(Switch);
  expect(toggle.props.value).toBe(true);
  await renderer.act(async () => { toggle.props.onValueChange(false); });
  expect(tree.root.findAllByType('EquippedPlayerCard')).toHaveLength(0);
  expect(texts(tree)).not.toContain('Cambiar carta');
  expect(await AsyncStorage.getItem('profile.showCard')).toBe('0');
  expect(api.patch).toHaveBeenCalledWith('/player-profile/me/customization', { profile_sections: ['stats'] });
  renderer.act(() => tree.unmount());

  const again = await renderProfile();
  expect(again.root.findAllByType('EquippedPlayerCard')).toHaveLength(0);
  expect(again.root.findByType(Switch).props.value).toBe(false);
  // Al volver a encenderla, como era pública antes, se devuelve al perfil público.
  api.patch.mockClear();
  await renderer.act(async () => { again.root.findByType(Switch).props.onValueChange(true); });
  expect(api.patch).toHaveBeenCalledWith('/player-profile/me/customization', { profile_sections: ['card', 'stats'] });
  renderer.act(() => again.unmount());
  await AsyncStorage.multiRemove(['profile.showCard', 'profile.cardWasPublic']);
});

it('encender la carta no la publica si no era pública', async () => {
  const { Switch } = require('react-native');
  publicSections = ['stats'];
  await AsyncStorage.setItem('profile.showCard', '0');
  const tree = await renderProfile();
  await renderer.act(async () => { tree.root.findByType(Switch).props.onValueChange(true); });
  expect(api.patch).not.toHaveBeenCalledWith('/player-profile/me/customization', expect.anything());
  expect(tree.root.findAllByType('EquippedPlayerCard')).toHaveLength(1);
  renderer.act(() => tree.unmount());
  await AsyncStorage.removeItem('profile.showCard');
});

it('un Plus con la firma aprobada la pone y la quita debajo de «Mostrar mi carta»', async () => {
  const { Alert } = require('react-native');
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const profile = (extra = {}, user = {}) => api.get.mockImplementation((url) => (url === `/player-profile/${USER.id}`
    ? Promise.resolve({ data: { ...PUBLIC, sections: publicSections, card_signature: { url: '/uploads/f.png', on: false }, ...extra, user: { ...PUBLIC.user, look: { frame: 'laurel', paint: 'azul' }, ...user } } })
    : Promise.reject(new Error('Sin red en tests'))));
  const find = (tree, label) => tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onValueChange)[0];
  const flip = (tree, label, value) => renderer.act(async () => { await find(tree, label).props.onValueChange(value); });
  profile();
  api.put.mockResolvedValue({ data: { ok: true } });
  const tree = await renderProfile();
  const look = () => tree.root.findByType('EquippedPlayerCard').props.look;
  await flip(tree, 'Firmar mis cartas', true);
  expect(api.put).toHaveBeenCalledWith('/plus/signature', { on: true });
  expect(look()).toEqual({ frame: 'laurel', paint: 'azul', signature: '/uploads/f.png' });
  // si no se guarda, vuelve a como estaba
  api.put.mockRejectedValue(new Error('sin red'));
  await flip(tree, 'Firmar mis cartas', false);
  expect(find(tree, 'Firmar mis cartas').props.value).toBe(true);
  expect(look().signature).toBe('/uploads/f.png');
  expect(alertSpy).toHaveBeenCalled();
  // sin la carta a la vista no hay nada que firmar
  await flip(tree, 'Mostrar mi carta', false);
  expect(find(tree, 'Firmar mis cartas')).toBeUndefined();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('user', JSON.stringify({ id: USER.id }));
  // con la carta Plus o una del Hall of Fame sigue estando, y dice por qué no se nota
  for (const [key, note] of [['2026-plus', /carta Plus ya va firmada/], ['2026-hall-of-fame', /Hall of Fame no cambian/]]) {
    profile({}, { equipped_card_key: key });
    const other = await renderProfile();
    expect(find(other, 'Firmar mis cartas')).toBeTruthy();
    expect(texts(other).some((t) => note.test(t))).toBe(true);
  }
  // un Plus sin firma aprobada ve dónde mandarla; quien no es Plus, nada
  for (const is_plus of [true, false]) {
    profile({ card_signature: null }, { is_plus });
    const other = await renderProfile();
    expect(find(other, 'Firmar mis cartas')).toBeUndefined();
    expect(texts(other).includes('Poner mi firma en la carta')).toBe(is_plus);
  }
  alertSpy.mockRestore();
});
