import React from 'react';
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import AppErrorBoundary from '../src/components/AppErrorBoundary';
import { buildErrorPayload } from '../src/services/errorReporter';

function Broken() {
  throw new Error('Pantalla rota');
}

const textsOf = (tree) => tree.root.findAll((node) => typeof node.props?.children === 'string').map((node) => node.props.children);

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

test('si una pantalla falla se ve el aviso en vez de cerrarse la app', async () => {
  let tree;
  await act(async () => {
    tree = create(<AppErrorBoundary><Broken /></AppErrorBoundary>);
  });
  expect(textsOf(tree)).toContain('Algo ha fallado');
  expect(textsOf(tree)).toContain('Volver al inicio');
});

test('"Volver al inicio" vuelve a pintar la app', async () => {
  let shouldFail = true;
  function Flaky() {
    if (shouldFail) throw new Error('fallo puntual');
    return <Text>Inicio</Text>;
  }
  let tree;
  await act(async () => {
    tree = create(<AppErrorBoundary><Flaky /></AppErrorBoundary>);
  });
  shouldFail = false;
  const button = tree.root.find((node) => node.props?.accessibilityLabel === 'Volver al inicio' && node.props?.onPress);
  await act(async () => button.props.onPress());
  expect(textsOf(tree)).toContain('Inicio');
});

test('el informe lleva lo necesario para encontrar el fallo', () => {
  const error = new TypeError("Cannot read property 'id' of undefined");
  const payload = buildErrorPayload(error, { isFatal: true, screen: 'Match' });
  expect(payload).toMatchObject({ name: 'TypeError', message: "Cannot read property 'id' of undefined", screen: 'Match', isFatal: true });
  expect(typeof payload.platform).toBe('string');
  expect(payload.stack).toContain('TypeError');
});

test('acepta cosas que no son Error (promesas rechazadas con texto u objetos)', () => {
  expect(buildErrorPayload('timeout').message).toBe('timeout');
  expect(buildErrorPayload({ code: 500 }).message).toBe('{"code":500}');
  expect(buildErrorPayload(undefined).message).toBe('Error desconocido');
});
