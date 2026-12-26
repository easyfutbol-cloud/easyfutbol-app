import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, create } from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import { COUNTERS, FRAME_NAMES, GOALS, PAINTS, PLATE_NAMES, MONTHLY_PIECES, available, daysLeft, wearPiece, flatFrame, hasCelebration, hasPlate, lookTitle, sameLook, splitByPlate } from '../src/utils/plusLook';
import { frameLayers, plateLayers } from '../src/components/plus/look/lookArt';
import { phased } from '../src/components/plus/look/LookLayers';
import PlusMonthlyScreen from '../src/screens/PlusMonthlyScreen';
import PlusLockerScreen from '../src/screens/PlusLockerScreen';
import TeamLineups from '../src/components/matches/TeamLineups';
import GoalCelebration, { FULL_MS, burstBits } from '../src/components/plus/look/GoalCelebration';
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
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const rules = fs.readFileSync(path.join(__dirname, '../easyfutbol-backend/src/services/plusLookRules.js'), 'utf8');
const codes = (name) => rules.match(new RegExp(`export const ${name} = \\[(.*?)\\]`))[1].match(/\w+/g);

test('la app dibuja exactamente las piezas que acepta el servidor', () => {
  expect(Object.keys(PLATE_NAMES).sort()).toEqual(codes('PLATES').sort());
  expect(Object.keys(FRAME_NAMES).sort()).toEqual(codes('FRAMES').sort());
  expect(Object.keys(PAINTS).sort()).toEqual(codes('PAINTS').sort());
  expect(Object.keys(GOALS).sort()).toEqual(codes('GOALS').sort());
  expect(Object.keys(COUNTERS)).toEqual([...rules.match(/export const COUNTERS = \{([\s\S]*?)\n\}/)[1].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]));
  for (const layers of [...Object.keys(PLATE_NAMES).map(plateLayers), ...Object.keys(FRAME_NAMES).map(frameLayers)]) {
    expect(layers.length).toBeGreaterThan(0);
    for (const s of layers.flatMap((l) => l.shapes)) { expect(s.d).toMatch(/^M/); expect(s.d).not.toMatch(/NaN|undefined/); expect('dxml').toContain(s.fill || s.stroke); }
  }
});

test('piezas del mes: las mismas que el servidor y sin saltos en la animación', () => {
  const monthly = fs.readFileSync(path.join(__dirname, '../easyfutbol-backend/src/services/plusMonthlyRules.js'), 'utf8');
  const pieces = [...monthly.matchAll(/code: '(\w+)', month: \d+, kind: '(\w+)', paint: '(\w+)'/g)].map(([, code, kind, paint]) => ({ code, kind, paint }));
  expect(pieces.map((p) => p.code)).toEqual(MONTHLY_PIECES);
  for (const p of pieces) { expect((p.kind === 'plate' ? PLATE_NAMES : FRAME_NAMES)[p.code]).toBeTruthy(); expect(PAINTS[p.paint]).toBeTruthy(); }
  expect(available(PLATE_NAMES)).toHaveLength(8);
  expect(available(PLATE_NAMES, ['vendaval']).map(([k]) => k)).toContain('vendaval');
  expect(wearPiece({ plate: 'fuego', frame: 'llamas', paint: 'azul', title: 'x' }, pieces[2])).toEqual({ plate: 'fuego', frame: 'serpentina', paint: 'rosa', title: 'x' });
  expect(daysLeft('2027-01-31', new Date(2027, 0, 20))).toBe(12);
  expect(daysLeft('2027-01-31', new Date(2027, 0, 31, 23))).toBe(1);
  for (const phase of [0, 0.35, 0.5, 0.6, 0.8]) for (const keys of [[[0, 0], [1, 9]], [[0, 0], [0.08, 1], [0.5, 1], [0.72, 0], [1, 0]]]) {
    const { inputRange, outputRange } = phased(phase, keys);
    expect([inputRange[0], inputRange[inputRange.length - 1]]).toEqual([0, 1]);
    expect(inputRange.every((v, i) => Number.isFinite(v) && (i === 0 || v > inputRange[i - 1]))).toBe(true);
    expect(outputRange.every(Number.isFinite)).toBe(true);
    if (phase) expect(outputRange[0]).toBeCloseTo(outputRange[outputRange.length - 1]);
  }
});

test('reglas de presentación', () => {
  expect(hasPlate(null)).toBe(false);
  expect(hasPlate({ plate: 'futura' })).toBe(false);
  expect(flatFrame(null, { colors: ['a', 'b'] })).toEqual({ colors: ['a', 'b'] });
  expect(flatFrame({ frame: 'llamas', paint: 'azul' }).colors).toHaveLength(3);
  expect(lookTitle(null, { label: 'Capitán' }).label).toBe('Capitán');
  expect(lookTitle({ title: 'Imparable', paint: 'azul' }, { label: 'Capitán' }).label).toBe('Imparable');
  expect(sameLook({ plate: null, paint: 'azul' }, { paint: 'azul', frame: undefined })).toBe(true);
  const { plates, rest } = splitByPlate([{ key: 1 }, { key: 2, look: { plate: 'fuego' } }, { key: 3, look: { plate: null } }]);
  expect([plates.map((p) => p.key), rest.map((p) => p.key)]).toEqual([[2], [1, 3]]);
});

const texts = (tree) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(9).join(''));
const press = (tree, label) => act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress(); });
const pressText = (tree, label) => act(async () => { tree.root.findAll((n) => n.props.onPress && n.props.accessibilityRole && n.findAllByType(Text).some((t) => t.props.children === label))[0].props.onPress(); });
const SAVED = { plate: 'amatista', frame: 'laurel', paint: 'amatista', title: 'PLUS_MIEMBRO', goal: 'estallido', counter: null };
const SETS = [SAVED, { ...SAVED, plate: 'fuego', paint: 'naranja' }, { ...SAVED, plate: 'orbita' }];
const COUNTS = { goals: { value: 7, unit: 'goles' }, saves: { value: 0, unit: 'paradas' }, mvp: { value: 1, unit: 'MVP' } };
const TITLES = [{ code: 'PLUS_MIEMBRO', label: 'Miembro Plus', requirement: 'Con tu suscripción', unlocked: true }, { code: 'PLUS_PLANETA', label: 'De otro planeta', requirement: 'Gana 10 MVP', unlocked: false, progress: 3, target: 10 }];

async function open(isPlus) {
  api.get.mockResolvedValue({ data: { data: { is_plus: isPlus, active: 1, sets: SETS, counters: COUNTS, titles: TITLES } } });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
  let tree;
  await act(async () => { tree = create(<PlusLockerScreen navigation={navigation} />); });
  return { tree, navigation };
}

test('un Plus se cambia la placa y la guarda', async () => {
  api.put.mockResolvedValue({ data: {} });
  const { tree } = await open(true);
  expect(texts(tree)).toContain('Lo llevas puesto');
  await press(tree, 'Placa Fuego');
  await pressText(tree, 'Guardar cambios');
  expect(api.put).toHaveBeenCalledWith('/plus/locker', { ...SAVED, plate: 'fuego', slot: 1 });
  expect(texts(tree)).toContain('Lo llevas puesto');
  await pressText(tree, 'Título');
  expect(texts(tree)).toContain('3/10');
  await act(async () => tree.unmount());
});

test('cambia de conjunto sin perder lo que estaba editando, y se lo pone', async () => {
  api.put.mockClear();
  api.put.mockResolvedValue({ data: {} });
  const { tree } = await open(true);
  await press(tree, 'Placa Tifo');
  await press(tree, 'Conjunto 2');
  await pressText(tree, 'Ponerme el conjunto 2');
  expect(api.put).toHaveBeenCalledWith('/plus/locker', { ...SETS[1], slot: 2 });
  expect(texts(tree)).toContain('Lo llevas puesto');
  await press(tree, 'Conjunto 1');
  expect(texts(tree)).toContain('Guardar y ponérmelo');
  await act(async () => tree.unmount());
});

test('elegir celebración la reproduce y el contador sale en la placa', async () => {
  const { tree } = await open(true);
  await pressText(tree, 'Gol');
  await press(tree, 'Descarga. Rayos que salen de tu foto');
  expect(texts(tree)).toContain('¡GOL!');
  await pressText(tree, 'Contador');
  await press(tree, 'Goles. Los que marcas desde que lo estrenas');
  expect(texts(tree)).toContain('goles');
  expect(texts(tree)).toContain('Guardar cambios');
  await act(async () => tree.unmount());
});

test('celebración completa: solo con goles, se puede saltar y termina sola', async () => {
  expect(hasCelebration({ goals: 2, look: { goal: 'confeti' } })).toBe(true);
  expect(hasCelebration({ goals: 0, look: { goal: 'confeti' } })).toBe(false);
  expect(hasCelebration({ goals: 2, look: { goal: 'futura' } })).toBe(false);
  expect(hasCelebration({ goals: 2, look: null })).toBe(false);
  for (const kind of Object.keys(GOALS)) for (const bit of burstBits(kind, 390, 800)) expect(Object.values(bit).every(Number.isFinite)).toBe(true);
  jest.useFakeTimers();
  try {
    for (const goal of Object.keys(GOALS)) {
      const onDone = jest.fn();
      let tree;
      await act(async () => { tree = create(<GoalCelebration look={{ goal, paint: 'azul', frame: 'rayos' }} name="Ana" goals={2} onDone={onDone} />); });
      expect(texts(tree)).toContain('2 goles en el partido');
      await act(async () => { jest.advanceTimersByTime(FULL_MS - 100); });
      expect(onDone).not.toHaveBeenCalled();
      await act(async () => { jest.advanceTimersByTime(200); });
      expect(onDone).toHaveBeenCalledTimes(1);
      await act(async () => tree.unmount());
    }
  } finally { jest.useRealTimers(); }
});

test('si falla al guardar, avisa y los cambios siguen pendientes', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  api.put.mockRejectedValue({ response: { data: { msg: 'No' } } });
  const { tree } = await open(true);
  await press(tree, 'Placa Tifo');
  await pressText(tree, 'Guardar cambios');
  expect(alert).toHaveBeenCalledWith('Vestuario', 'No');
  expect(texts(tree)).toContain('Guardar cambios');
  await act(async () => tree.unmount());
});

test('sin Plus se puede probar, pero lleva a hacerse Plus', async () => {
  api.put.mockClear();
  const { tree, navigation } = await open(false);
  await press(tree, 'Placa Cristal');
  await pressText(tree, 'Hazte Plus para ponértelo');
  expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  expect(api.put).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});

test('la alineación enseña a todos, con placa o sin ella', async () => {
  const players = [
    { key: '1', id: 1, username: 'Ana', ticketColor: 'white', position: 'goalkeeper' },
    { key: '2', id: 2, username: 'Hugo', ticketColor: 'white', isPlus: true, look: { plate: 'fuego', frame: 'llamas', paint: 'naranja', title: 'Imparable' } },
    { key: '3', id: 3, username: 'Leo', ticketColor: 'black', isPlus: true, look: null },
  ];
  const onOpen = jest.fn();
  let tree;
  await act(async () => { tree = create(<TeamLineups players={players} whiteLeft={1} blackLeft={0} onOpen={onOpen} statusFor={() => null} />); });
  const all = texts(tree);
  for (const name of ['Ana', 'Hugo', 'Leo', 'Imparable', 'Libre']) expect(all).toContain(name);
  await press(tree, 'Hugo, Plus');
  expect(onOpen).toHaveBeenCalledWith(players[1]);
  await act(async () => tree.unmount());
});

const COLLECTION = [['escarcha', 'plate', 'hielo', 1], ['serpentina', 'frame', 'rosa', 2], ['vendaval', 'plate', 'verde', 3]].map(([code, kind, paint, month_number], i) => ({ code, kind, paint, month_number, month: `2027-0${month_number}`, state: i ? 'upcoming' : 'current' }));
const MONTHLY = { is_plus: true, slot: 2, set: SETS[1], look: { ...SETS[1], title: 'Miembro Plus' }, celebrate: null, next: COLLECTION[1], collection: COLLECTION, current: { ...COLLECTION[0], played: 1, target: 2, owned: false, ends_on: '2099-01-31' } };
async function openMonthly(extra) {
  api.get.mockResolvedValue({ data: { data: { ...MONTHLY, ...extra } } });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
  let tree;
  await act(async () => { tree = create(<PlusMonthlyScreen navigation={navigation} />); });
  return { tree, navigation };
}

test('pieza del mes en juego: progreso, siguiente tapada y buscar partido', async () => {
  const { tree, navigation } = await openMonthly();
  const all = texts(tree);
  for (const text of ['Escarcha', '1 de 2', 'Juega 2 partidos en enero', 'Febrero, por descubrir', '0 de 3']) expect(all).toContain(text);
  expect(all).not.toContain('Serpentina');
  await pressText(tree, 'Buscar partido');
  expect(navigation.navigate).toHaveBeenCalledWith('Matchs');
  await act(async () => tree.unmount());
});

test('al ganarla se celebra, se pone y no vuelve a salir', async () => {
  api.put.mockReset(); api.put.mockResolvedValue({ data: {} }); api.post.mockResolvedValue({ data: {} });
  const won = { current: { ...MONTHLY.current, played: 2, owned: true }, celebrate: { code: 'escarcha', kind: 'plate', paint: 'hielo', month: 1 } };
  const { tree } = await openMonthly(won);
  expect(texts(tree).join('|')).toContain('es tuya!');
  await pressText(tree, 'Ponérmela');
  expect(api.put).toHaveBeenCalledWith('/plus/locker', { ...SETS[1], plate: 'escarcha', paint: 'hielo', slot: 2 });
  expect(api.post).toHaveBeenCalledWith('/plus/monthly/seen', { piece: 'escarcha' });
  expect(texts(tree)).toContain('Ya es tuya');
  expect(texts(tree)).toContain('Ir al vestuario');
  await act(async () => tree.unmount());
});

test('si no se puede poner, avisa y la celebración sigue ahí', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  api.put.mockReset(); api.put.mockRejectedValue({}); api.post.mockClear();
  const { tree } = await openMonthly({ celebrate: { code: 'serpentina', kind: 'frame', paint: 'rosa', month: 2 } });
  await pressText(tree, 'Ponérmela');
  expect(alert).toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  expect(texts(tree)).toContain('Ahora no');
  await act(async () => tree.unmount());
});

test('antes de empezar y sin Plus', async () => {
  const { tree, navigation } = await openMonthly({ is_plus: false, current: null, next: { ...COLLECTION[0], state: 'upcoming' } });
  expect(texts(tree)).toContain('Enero, por descubrir');
  await pressText(tree, 'Hazte Plus para ganarla');
  expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  await act(async () => tree.unmount());
});

test('el vestuario solo enseña las piezas del mes ganadas y lleva a la pantalla', async () => {
  api.get.mockResolvedValue({ data: { data: { is_plus: true, active: 1, sets: SETS, counters: COUNTS, titles: TITLES, monthly: { owned: ['escarcha'], current: { ...MONTHLY.current, owned: true }, next: null } } } });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
  let tree;
  await act(async () => { tree = create(<PlusLockerScreen navigation={navigation} />); });
  expect(texts(tree)).toContain('Escarcha');
  expect(texts(tree)).not.toContain('Vendaval');
  await press(tree, 'Pieza de enero: Escarcha. Ya es tuya');
  expect(navigation.navigate).toHaveBeenCalledWith('PlusMonthly');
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

test('apuntados: el marco también se ve sin placa', () => {
  const look = { plate: null, frame: 'laurel', paint: 'verde' };
  let tree;
  act(() => { tree = create(<TeamLineups whiteLeft={0} blackLeft={0} players={[{ key: 'a', id: 1, username: 'Ana', look, ticketColor: 'white' }, { key: 'b', id: 2, username: 'Leo', look: null, ticketColor: 'white' }]} />); });
  const frames = tree.root.findAllByType(LookAvatar).map((node) => node.props.ring);
  expect(frames).toEqual([4, 0]);
});
