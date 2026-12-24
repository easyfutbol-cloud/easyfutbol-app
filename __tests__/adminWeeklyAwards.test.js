// El gol y la parada de la semana son nacionales: la sede se elige al dar el
// premio y es la que recibe el EasyPass (y sale en el aviso).
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (effect) => React.useEffect(effect, []) };
});

const React = require('react');
const { Alert, TextInput, TouchableOpacity } = require('react-native');
const renderer = require('react-test-renderer');
const { api } = require('../src/api/client');
const Screen = require('../src/screens/AdminWeeklyAwardsScreen').default;

const LOCATIONS = [{ id: 1, name: 'Valladolid', slug: 'valladolid' }, { id: 2, name: 'Asturias', slug: 'asturias' }];
let users;
let items;
let tree;

const texts = (node) => (typeof node === 'string' ? node : (node?.children || []).map(texts).join(''));
const button = (label) => tree.root.findAllByType(TouchableOpacity).filter((b) => texts(b).trim().endsWith(label))[0];
const press = (b) => renderer.act(async () => { await b.props.onPress(); });
const isOn = (label) => button(label).props.accessibilityState.selected;

beforeEach(() => {
  jest.useFakeTimers();
  items = [];
  users = [{ id: 9, name: 'Pelayo', preferred_location: 'asturias' }];
  api.get.mockImplementation((url) => {
    if (url === '/admin/weekly-awards') return Promise.resolve({ data: { items, first_week: '2026-12-07', reward_from_week: '2026-11-30', current_week: '2026-12-21' } });
    if (url === '/easypass/locations') return Promise.resolve({ data: { data: LOCATIONS } });
    if (url === '/admin/weekly-awards/search-users') return Promise.resolve({ data: { data: users } });
    return Promise.reject(new Error('Sin red en tests'));
  });
  api.post = jest.fn(() => Promise.resolve({ data: { ok: true } }));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => { renderer.act(() => tree.unmount()); jest.useRealTimers(); jest.restoreAllMocks(); });

async function open() {
  await renderer.act(async () => { tree = renderer.create(<Screen navigation={{ goBack: jest.fn() }} />); });
}
async function pickWinner() {
  await open();
  await press(button('Elegir ganador'));
  await renderer.act(async () => { tree.root.findAllByType(TextInput)[0].props.onChangeText('Pel'); });
  await renderer.act(async () => { jest.advanceTimersByTime(300); });
  const row = tree.root.findAllByType(TouchableOpacity).find((b) => texts(b).includes('#9'));
  await press(row);
}
async function confirm() {
  await press(button('Guardar'));
  const [, message, buttons] = Alert.alert.mock.calls[0];
  await renderer.act(async () => { await buttons[1].onPress(); });
  return message;
}

test('propone la sede del jugador y da ahí el EasyPass', async () => {
  await pickWinner();
  expect(isOn('Asturias')).toBe(true);
  expect(await confirm()).toContain('1 EasyPass en Asturias');
  expect(api.post).toHaveBeenCalledWith('/admin/weekly-awards', expect.objectContaining({ user_id: 9, location_id: 2, reward: true, week_start: '2026-12-14' }));
});

test('manda la sede que elija el admin', async () => {
  await pickWinner();
  await press(button('Valladolid'));
  expect(await confirm()).toContain('1 EasyPass en Valladolid');
  expect(api.post.mock.calls[0][1].location_id).toBe(1);
});

test('sin sede conocida hay que elegirla antes de guardar', async () => {
  users = [{ id: 9, name: 'Pelayo', preferred_location: null }];
  await pickWinner();
  expect(button('Guardar').props.disabled).toBe(true);
  await press(button('Asturias'));
  expect(button('Guardar').props.disabled).toBe(false);
});

test('un ganador de cualquier sede completa la semana', async () => {
  const award = { week_start: '2026-12-14', location_id: 2, location_name: 'Asturias', rewarded: true, user: { id: 9, name: 'Pelayo' } };
  items = [{ ...award, id: 1, category: 'goal' }, { ...award, id: 2, category: 'save' }];
  await open();
  expect(button('Elegir ganador')).toBeUndefined();
  expect(texts(tree.root)).toContain('Asturias · 1 EasyPass dado · avisado');
});
