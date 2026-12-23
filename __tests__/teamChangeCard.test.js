import React from 'react';
import { Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../src/api/client', () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn(), defaults: { baseURL: 'https://x/api' } } }));
const { api } = require('../src/api/client');
const TeamChangeCard = require('../src/components/matches/TeamChangeCard').default;

const BASE = { cutoff_hours: 2, reward: 30, is_plus: true, color: 'white', to_color: 'black', slot_free: false, block: null, mine: null, incoming: [] };
const textOf = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join('')).join(' | ');
const mount = async (state, props = {}) => {
  api.get.mockResolvedValue({ data: { data: state } });
  let tree;
  await act(async () => { tree = renderer.create(<TeamChangeCard matchId={5} enabled currentColor="white" refreshKey={0} {...props} />); });
  return tree;
};
const press = (tree, label) => act(async () => { tree.root.find((n) => typeof n.type !== 'string' && n.props.onPress && n.props.accessibilityLabel === label).props.onPress(); });
let alert;
beforeEach(() => { jest.clearAllMocks(); alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });

test('un Plus lo pide y ve el resultado', async () => {
  const onChanged = jest.fn();
  const tree = await mount(BASE, { onChanged });
  await press(tree, 'Cambiarme a Negras');
  expect(alert.mock.calls[0][1]).toMatch(/No es seguro/);
  api.post.mockResolvedValue({ data: { ok: true, moved: false, msg: 'Hemos avisado' } });
  await act(async () => { await alert.mock.calls[0][2][1].onPress(); });
  expect(api.post).toHaveBeenCalledWith('/matches/5/team-change');
  expect(onChanged).not.toHaveBeenCalled();
  api.post.mockResolvedValue({ data: { ok: true, moved: true, msg: 'Hecho' } });
  await act(async () => { await alert.mock.calls[0][2][1].onPress(); });
  expect(onChanged).toHaveBeenCalledTimes(1);
});

test('sin Plus lleva a la pantalla Plus', async () => {
  const onPlus = jest.fn();
  const tree = await mount({ ...BASE, is_plus: false, block: 'NOT_PLUS' }, { onPlus });
  await press(tree, 'Cambiar de equipo, ventaja de EasyFutbol Plus');
  expect(onPlus).toHaveBeenCalled();
});

test('quien no es Plus también puede ceder su sitio', async () => {
  const tree = await mount({ ...BASE, is_plus: false, block: 'NOT_PLUS', incoming: [{ id: 9, name: 'Dani', your_new_color: 'black' }] });
  expect(textOf(tree)).toMatch(/Dani quiere tu sitio.*Negras.*30 EasyPoints/);
});

test('avisa a la pantalla si el cambio se hizo mientras no miraba, una sola vez', async () => {
  const onChanged = jest.fn();
  const tree = await mount({ ...BASE, color: 'black', to_color: 'white' }, { onChanged });
  await act(async () => { tree.update(<TeamChangeCard matchId={5} enabled currentColor="white" refreshKey={1} onChanged={onChanged} />); });
  expect(onChanged).toHaveBeenCalledTimes(1);
});

test('no pinta nada sin plaza, con el plazo cerrado o con un servidor antiguo', async () => {
  expect((await mount(BASE, { enabled: false })).toJSON()).toBeNull();
  expect((await mount({ ...BASE, block: 'CLOSED' })).toJSON()).toBeNull();
  api.get.mockRejectedValue(new Error('404'));
  let tree; await act(async () => { tree = renderer.create(<TeamChangeCard matchId={5} enabled refreshKey={0} />); });
  expect(tree.toJSON()).toBeNull();
});
