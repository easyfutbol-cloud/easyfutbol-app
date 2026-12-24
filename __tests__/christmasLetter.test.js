import { ASTURIAS_LETTER, COMMUNITY_LETTER, VETERAN_LETTER, firstName, letterFor, letterOpen } from '../src/utils/christmasLetter';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

// Con "Reducir movimiento" se pasa del sobre a la carta sin animaciones que esperar.
jest.mock('../src/components/profile/legendMotion', () => ({ ...jest.requireActual('../src/components/profile/legendMotion'), useReduceMotion: () => true }));

const founder = (sede) => [{ key: '2026-founders', sede }];

test('sale del 24 de diciembre al 2 de enero, hora de Madrid', () => {
  expect(letterOpen(Date.parse('2026-12-23T22:59:00Z'))).toBe(false);
  expect(letterOpen(Date.parse('2026-12-23T23:00:00Z'))).toBe(true);
  expect(letterOpen(Date.parse('2027-01-02T22:59:00Z'))).toBe(true);
  expect(letterOpen(Date.parse('2027-01-02T23:00:00Z'))).toBe(false);
});

test('Valladolid: la de los de siempre o la del resto; sin partidos, ninguna', () => {
  const v = { sede: 'valladolid', cards: [], memberSince: '2026-09-10T10:00:00Z', matches: 3 };
  expect(letterFor({ ...v, cards: founder('valladolid') })).toBe(VETERAN_LETTER);
  expect(letterFor({ ...v, memberSince: '2026-03-10T10:00:00Z' })).toBe(VETERAN_LETTER);
  expect(letterFor(v)).toBe(COMMUNITY_LETTER);
  expect(letterFor({ ...v, matches: 1, cards: undefined, memberSince: null })).toBe(COMMUNITY_LETTER);
  expect(letterFor({ ...v, matches: 0, memberSince: '2026-03-10T10:00:00Z' })).toBeNull();
});

test('Asturias: la suya para todos los que han jugado; sin sede conocida, ninguna', () => {
  expect(letterFor({ sede: 'asturias', cards: founder('asturias'), memberSince: '2026-09-10T10:00:00Z', matches: 9 })).toBe(ASTURIAS_LETTER);
  expect(letterFor({ sede: 'asturias', cards: founder('valladolid'), memberSince: '2026-03-10T10:00:00Z', matches: 9 })).toBe(ASTURIAS_LETTER);
  expect(letterFor({ sede: 'asturias', cards: [], matches: 0 })).toBeNull();
  expect(letterFor({ sede: undefined, cards: [], matches: 9 })).toBeNull();
});

test('cada sede la firman los suyos', () => {
  const { SIGNATURES } = require('../src/components/letter/signatures');
  const names = (letter) => letter.signers.map((s) => s.name);
  expect(names(VETERAN_LETTER)).toEqual(['Roberto Merchán', 'Mario Tapias']);
  expect(names(COMMUNITY_LETTER)).toEqual(['Roberto Merchán', 'Mario Tapias']);
  expect(names(ASTURIAS_LETTER)).toEqual(['Javi Arasa', 'Álvaro Martínez']);
  [VETERAN_LETTER, ASTURIAS_LETTER].flatMap((l) => l.signers).forEach(({ id }) => expect(SIGNATURES[id].strokes.length).toBeGreaterThan(0));
});

test('nombre de pila', () => {
  expect(firstName('  Mario Pérez ')).toBe('Mario');
  expect(firstName(null)).toBe('');
});

test.each([['de siempre', VETERAN_LETTER], ['resto', COMMUNITY_LETTER], ['Asturias', ASTURIAS_LETTER]])('la carta (%s) se abre, enseña el texto entero y las dos firmas', (_kind, letter) => {
  const React = require('react');
  const renderer = require('react-test-renderer');
  const { SafeAreaProvider } = require('react-native-safe-area-context');
  const LetterOpening = require('../src/components/letter/LetterOpening').default;
  const onOpened = jest.fn();
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } };
  let tree;
  renderer.act(() => { tree = renderer.create(<SafeAreaProvider initialMetrics={metrics}><LetterOpening name="Laura" letter={letter} onOpened={onOpened} onClose={() => {}} /></SafeAreaProvider>); });
  expect(onOpened).not.toHaveBeenCalled();
  renderer.act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Abrir la carta' && n.props.onPress)[0].props.onPress());
  expect(onOpened).toHaveBeenCalledTimes(1);
  const text = JSON.stringify(tree.toJSON());
  [...letter.paragraphs, letter.closing, letter.greeting('Laura'), ...letter.signers.map((s) => s.name)].forEach((line) => expect(text).toContain(line));
  renderer.act(() => tree.unmount());
});

test('en Inicio: elige la carta con los datos del servidor y una vez abierta solo vuelve desde el sobrecito', async () => {
  const React = require('react');
  const renderer = require('react-test-renderer');
  const { SafeAreaProvider } = require('react-native-safe-area-context');
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const { api } = require('../src/api/client');
  const Host = require('../src/components/letter/ChristmasLetterHost').default;
  const store = { user: JSON.stringify({ id: 7, name: 'Laura Gil' }) };
  AsyncStorage.getItem.mockImplementation(async (key) => store[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { store[key] = value; });
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-24T12:00:00Z'));
  let sede = null;
  jest.spyOn(api, 'get').mockImplementation(async (url) => ({ data: url === '/weekly-cards/me'
    ? { sede, cards: [] }
    : { user: { name: 'Laura Gil' }, card_back: { member_since: '2026-09-10T10:00:00Z', matches: 4 } } }));
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } };
  const element = (props) => <SafeAreaProvider initialMetrics={metrics}><Host enabled {...props} /></SafeAreaProvider>;
  const mount = async () => {
    const props = { onSettled: jest.fn(), onAvailable: jest.fn() };
    let tree;
    await renderer.act(async () => { tree = renderer.create(element(props)); });
    return { tree, ...props };
  };
  const shown = ({ tree }) => JSON.stringify(tree.toJSON());
  const press = ({ tree }, label) => renderer.act(async () => tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress());

  const other = await mount();
  expect(other.onSettled).toHaveBeenCalledTimes(1);
  expect(other.onAvailable).not.toHaveBeenCalled();
  expect(shown(other)).not.toContain('tienes una carta');

  sede = 'valladolid';
  const first = await mount();
  expect(first.onSettled).not.toHaveBeenCalled();
  expect(first.onAvailable).toHaveBeenCalledTimes(1);
  expect(shown(first)).toContain('Laura, tienes una carta');
  // «Luego»: no insiste en cada arranque, queda en el sobrecito.
  await renderer.act(async () => first.tree.root.findAll((n) => n.props.onRequestClose)[0].props.onRequestClose());
  expect(first.onSettled).toHaveBeenCalledTimes(1);
  const later = await mount();
  expect(shown(later)).not.toContain('tienes una carta');
  renderer.act(() => later.tree.unmount());
  await renderer.act(async () => first.tree.update(element({ onSettled: first.onSettled, onAvailable: first.onAvailable, openSignal: 1 })));
  await press(first, 'Abrir la carta');
  expect(shown(first)).toContain(COMMUNITY_LETTER.paragraphs[0]);

  // Ya abierta: no sale sola, pero el sobrecito de la cabecera la vuelve a enseñar.
  const again = await mount();
  expect(again.onSettled).toHaveBeenCalledTimes(1);
  expect(again.onAvailable).toHaveBeenCalledTimes(1);
  expect(shown(again)).not.toContain('tienes una carta');
  await renderer.act(async () => again.tree.update(element({ onSettled: again.onSettled, onAvailable: again.onAvailable, openSignal: 1 })));
  expect(shown(again)).toContain('Laura, tienes una carta');
  await press(again, 'Abrir la carta');
  expect(shown(again)).toContain(COMMUNITY_LETTER.paragraphs[0]);
  expect(again.onSettled).toHaveBeenCalledTimes(1);
  [other, first, again].forEach(({ tree }) => renderer.act(() => tree.unmount()));
  jest.restoreAllMocks();
});
