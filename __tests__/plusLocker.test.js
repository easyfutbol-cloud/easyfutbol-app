import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, create } from 'react-test-renderer';
import { Alert, Image, Switch, Text } from 'react-native';
import { FRAME_NAMES, PAINTS, flatFrame, hasPlusFrame } from '../src/utils/plusLook';
import { frameLayers } from '../src/components/plus/look/lookArt';
import PlusLockerScreen from '../src/screens/PlusLockerScreen';
import TeamLineups from '../src/components/matches/TeamLineups';
import CardSignature from '../src/components/plus/look/CardSignature';
import EquippedPlayerCard from '../src/components/profile/EquippedPlayerCard';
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

async function open(isPlus, active = 1, worn = SAVED, signature = null) {
  const sets = [SAVED, SAVED, SAVED].map((set, i) => (i === active - 1 ? worn : set));
  api.get.mockResolvedValue({ data: { data: { is_plus: isPlus, active, sets, signature } } });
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

test('con la firma aprobada se firman todas las cartas, y se ve en la vista previa', async () => {
  const { tree } = await open(true, 1, SAVED, { signature_url: '/uploads/f.png', sign_all: false });
  api.put.mockResolvedValue({ data: {} });
  const signs = () => tree.root.findAllByType(CardSignature).length;
  expect(signs()).toBe(0);
  await act(async () => { tree.root.findByType(Switch).props.onValueChange(true); });
  expect(signs()).toBe(1);
  await pressText(tree, 'Guardar');
  expect(api.put).toHaveBeenCalledWith('/plus/locker', { ...SAVED, slot: 1, sign_all: true });
  expect(texts(tree)).toContain('Lo llevas puesto');
  await act(async () => tree.unmount());
});

test('sin firma aprobada no hay interruptor: se ofrece mandarla', async () => {
  const { tree } = await open(true, 1, SAVED, { signature_url: null, signature_pending: null, sign_all: false });
  expect(tree.root.findAllByType(Switch)).toHaveLength(0);
  expect(texts(tree)).toContain('Enviar mi firma');
  await act(async () => tree.unmount());
});

test('la firma sustituye al nombre, menos en las cartas del Hall of Fame y en las compactas', async () => {
  const card = { overall: 80, tier: 'gold', position: 'forward', matches_played: 9, attributes: [] };
  const look = { signature: '/uploads/f.png' };
  const draw = async (props) => {
    let tree;
    await act(async () => { tree = create(<EquippedPlayerCard card={card} name="Hugo" animated={false} look={look} {...props} />); });
    const found = { sign: tree.root.findAllByType(CardSignature).length, name: texts(tree).some((t) => /^hugo$/i.test(t)), tree };
    return found;
  };
  expect(await draw({})).toMatchObject({ sign: 1, name: false });
  expect(await draw({ equippedKey: '2027-w1' })).toMatchObject({ sign: 1, name: false });
  expect(await draw({ compact: true })).toMatchObject({ sign: 0, name: true });
  for (const key of ['2026-hall-of-fame', '2026-club-goals-25', PLUS_CARD_KEY]) {
    expect(CARD_BY_KEY[key]).toBeTruthy();
    expect(await draw({ equippedKey: key })).toMatchObject({ sign: 0, name: true });
  }
  // Si la imagen no carga, vuelve el nombre
  const { tree } = await draw({});
  await act(async () => { tree.root.findByType(CardSignature).findAllByType(Image)[0].props.onError(); });
  expect(texts(tree)).toContain('HUGO');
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

test('el marco toma los colores de cada carta y siempre se distingue de su fondo', () => {
  const { cardPaint, contrast } = require('../src/utils/plusLook');
  const { CARD_BY_KEY: cards } = require('../src/utils/weeklyCards');
  const { CARD_TIERS } = require('../src/utils/profileTheme');
  for (const card of [...Object.values(cards), ...Object.values(CARD_TIERS)]) {
    const paint = cardPaint(card);
    expect(card.rim).toEqual(expect.arrayContaining([paint.l, paint.m, paint.x]));
    expect(cardPaint(card)).toBe(paint);
    expect([card.key || card.label, contrast(paint.m, card.base[0]) >= 1.5]).toEqual([card.key || card.label, true]);
    expect(paint.m).not.toBe(paint.l);
  }
  expect(cardPaint(cards['2026-founders']).m).toBe('#ff5a00');
});

test('en una carta el marco va con sus colores; en la Plus, con los del socio', () => {
  const WeeklyCard = require('../src/components/profile/WeeklyCard').default;
  const { cardPaint } = require('../src/utils/plusLook');
  const look = { frame: 'laurel', paint: 'azul' };
  const paintIn = (key) => {
    let tree;
    act(() => { tree = create(<WeeklyCard theme={CARD_BY_KEY[key]} card={{ overall: 80, tier: 'gold', position: 'forward', matches_played: 9, attributes: [] }} name="Ana" look={look} animated={false} />); });
    return tree.root.findAll((n) => n.props.layers && n.props.paint)[0].props.paint;
  };
  expect(paintIn('2026-founders')).toBe(cardPaint(CARD_BY_KEY['2026-founders']));
  expect(paintIn('2026-plus')).toBe(PAINTS.azul);
});

test('la carta Plus lleva la firma hasta que el socio la apaga: entonces, su nombre normal', () => {
  const plus = { since: '2026-10', signature_url: '/uploads/f.png' };
  const art = weeklyArt(CARD_BY_KEY[PLUS_CARD_KEY]);
  expect(art.signature({ plus })).toBe('/uploads/f.png');
  expect(art.scriptName({ plus })).toBe(true);
  expect(art.subText({ plus })).toMatch(/FIRMADA/);
  const off = { plus: { ...plus, unsigned: 1 } };
  expect(art.signature(off)).toBe(null);
  expect(art.scriptName(off)).toBe(false);
  expect(art.subText(off)).not.toMatch(/FIRMADA/);
  const cover = eventCoverArt(CARD_BY_KEY[PLUS_CARD_KEY]);
  expect(cover.overlay({ u: 1, extras: { plus } })).toBeTruthy();
  expect(cover.overlay({ u: 1, extras: off })).toBe(null);
});
