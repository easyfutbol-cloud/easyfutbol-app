import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, create } from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import { FRAME_NAMES, PAINTS, flatFrame, hasPlusFrame } from '../src/utils/plusLook';
import { frameLayers } from '../src/components/plus/look/lookArt';
import PlusLockerScreen from '../src/screens/PlusLockerScreen';
import TeamLineups from '../src/components/matches/TeamLineups';
import { LookAvatar } from '../src/components/plus/look/PlayerLook';
import { weeklyArt } from '../src/components/profile/weeklyCardArt';
import { eventCoverArt } from '../src/components/profile/eventCoverArt';
import { paintedTheme } from '../src/utils/plusTint';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../src/utils/weeklyCards';
import { api } from '../src/api/client';

jest.mock('../src/api/client', () => ({ api: { get: jest.fn(), put: jest.fn(), post: jest.fn(), defaults: { baseURL: 'https://x.test/api' } } }));
jest.mock('@react-navigation/native', () => {
  const ReactLib = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => ReactLib.useEffect(cb, [cb]) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));

const rules = fs.readFileSync(path.join(__dirname, '../easyfutbol-backend/src/services/plusLookRules.js'), 'utf8');
const codes = (name) => rules.match(new RegExp(`export const ${name} = \\[(.*?)\\]`))[1].match(/\w+/g);

test('los colores y marcos de la app los acepta el servidor y todos tienen dibujo', () => {
  expect(Object.keys(PAINTS).sort()).toEqual(codes('PAINTS').sort());
  for (const key of Object.keys(FRAME_NAMES)) {
    expect(codes('FRAMES')).toContain(key);
    expect(frameLayers(key).length).toBeGreaterThan(0);
    for (const s of frameLayers(key).flatMap((l) => l.shapes)) { expect(s.d).toMatch(/^M/); expect(s.d).not.toMatch(/NaN|undefined/); }
  }
});

test('un marco que ya no está en la app se ve como sin marco', () => {
  expect(hasPlusFrame({ frame: 'turbina' })).toBe(false);
  expect(hasPlusFrame(null)).toBe(false);
  const shop = { colors: ['#fff'] };
  expect(flatFrame({ frame: 'turbina', paint: 'azul' }, shop)).toBe(shop);
  expect(flatFrame({ frame: 'laurel', paint: 'azul' }, shop).colors).toContain(PAINTS.azul.m);
});

const texts = (tree) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const press = (tree, label) => act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress(); });
const pressText = (tree, label) => act(async () => { tree.root.findAll((n) => n.props.onPress && n.props.accessibilityRole && n.findAllByType(Text).some((t) => t.props.children === label))[0].props.onPress(); });
const SAVED = { plate: 'fuego', frame: null, paint: 'amatista', title: 'PLUS_MIEMBRO', goal: 'estallido', counter: null };

async function open(isPlus, active = 1, worn = SAVED) {
  const sets = [SAVED, SAVED, SAVED].map((set, i) => (i === active - 1 ? worn : set));
  api.get.mockResolvedValue({ data: { data: { is_plus: isPlus, active, sets } } });
  api.put.mockReset();
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
  let tree;
  await act(async () => { tree = create(<PlusLockerScreen navigation={navigation} />); });
  return { tree, navigation };
}

test('un Plus elige color y marco y los guarda en el conjunto que lleva, sin tocar lo demás', async () => {
  const { tree } = await open(true, 2);
  api.put.mockResolvedValue({ data: {} });
  expect(texts(tree)).toContain('Lo llevas puesto');
  await press(tree, 'Color Eléctrico');
  await press(tree, 'Marco Órbita');
  await pressText(tree, 'Guardar');
  expect(api.put).toHaveBeenCalledWith('/plus/locker', { ...SAVED, paint: 'azul', frame: 'orbita', slot: 2 });
  expect(texts(tree)).toContain('Lo llevas puesto');
  await press(tree, 'Sin marco');
  expect(texts(tree)).toContain('Guardar');
  await act(async () => tree.unmount());
});

test('quien guardó un marco retirado aparece sin marco y sin cambios pendientes', async () => {
  const { tree } = await open(true, 1, { ...SAVED, frame: 'turbina' });
  expect(texts(tree)).toContain('Lo llevas puesto');
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Sin marco' && n.props.accessibilityState)[0].props.accessibilityState.selected).toBe(true);
  await act(async () => tree.unmount());
});

test('si falla al guardar, avisa y los cambios siguen pendientes', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { tree } = await open(true);
  api.put.mockRejectedValue({ response: { data: { msg: 'No' } } });
  await press(tree, 'Color Rosa');
  await pressText(tree, 'Guardar');
  expect(alert).toHaveBeenCalledWith('Vestuario', 'No');
  expect(texts(tree)).toContain('Guardar');
  await act(async () => tree.unmount());
});

test('sin Plus se puede probar, pero lleva a hacerse Plus', async () => {
  const { tree, navigation } = await open(false);
  await press(tree, 'Color Césped');
  await pressText(tree, 'Hazte Plus para ponértelo');
  expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  expect(api.put).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});

test('la carta y la portada Plus cogen la pintura y conservan la luz de cada color', () => {
  const plus = CARD_BY_KEY[PLUS_CARD_KEY];
  expect(paintedTheme(plus, { plus: { paint: 'amatista' } })).toBe(plus);
  expect(paintedTheme(plus, null)).toBe(plus);
  expect(paintedTheme(plus, { plus: { paint: 'inventada' } })).toBe(plus);
  const other = CARD_BY_KEY['2026-founders'];
  expect(paintedTheme(other, { plus: { paint: 'azul' } })).toBe(other);
  const light = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return (Math.max(...v) + Math.min(...v)) / 2; };
  const keys = new Set();
  for (const paint of Object.keys(PAINTS)) {
    const theme = paintedTheme(plus, { plus: { paint } });
    expect(paintedTheme(plus, { plus: { paint } })).toBe(theme);
    keys.add(theme.key);
    [...theme.base, ...theme.rim, theme.accent].forEach((color, i) => {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(Math.abs(light(color) - light([...plus.base, ...plus.rim, plus.accent][i]))).toBeLessThan(2);
    });
    expect(eventCoverArt(theme)).toBe(eventCoverArt(theme));
    expect(weeklyArt(theme)).not.toBe(weeklyArt(theme, true));
  }
  expect(keys.size).toBe(Object.keys(PAINTS).length); // cada pintura con sus propios degradados
  expect(paintedTheme(plus, { plus: { paint: 'azul' } }).accent).not.toBe(plus.accent);
});

test('apuntados: cada uno en su sitio, con marco quien lo lleva', () => {
  const look = { frame: 'laurel', paint: 'verde' };
  let tree;
  act(() => { tree = create(<TeamLineups whiteLeft={0} blackLeft={0} players={[{ key: 'a', id: 1, username: 'Ana', look, ticketColor: 'white' }, { key: 'b', id: 2, username: 'Leo', look: null, ticketColor: 'white' }]} />); });
  const frames = tree.root.findAllByType(LookAvatar).map((node) => node.props.ring);
  expect(frames).toEqual([4, 0]);
});
