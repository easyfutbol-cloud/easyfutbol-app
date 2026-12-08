// Carga la app entera (las ~90 pantallas) y la arranca hasta la pantalla de inicio.
// Detecta imports rotos, archivos borrados o errores de sintaxis antes de publicar un OTA.
import React from 'react';
import { act, create } from 'react-test-renderer';

const okResponse = (body) => ({
  ok: true,
  status: 200,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  global.fetch = jest.fn(async () => okResponse({ ok: true, minVersion: '0.0.0' }));
});

afterEach(() => jest.restoreAllMocks());

async function flush(times = 10) {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
  }
}

test('la app se carga sin errores de import', () => {
  expect(() => require('../App')).not.toThrow();
});

test('la app arranca y llega a la pantalla de inicio', async () => {
  const { default: App, navigationRef } = require('../App');
  let tree;
  await act(async () => { tree = create(<App />); });
  await flush();
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/app-config/version'), expect.anything());
  expect(navigationRef.isReady()).toBe(true);
  expect(navigationRef.getCurrentRoute()?.name).toBe('Home');
  await act(async () => tree.unmount());
});

test('si hay que actualizar, enseña la pantalla de actualización y no la app', async () => {
  global.fetch = jest.fn(async () => okResponse({ minVersion: '99.0.0', message: 'Actualiza ya' }));
  const { default: App } = require('../App');
  let tree;
  await act(async () => { tree = create(<App />); });
  await flush();
  const texts = tree.root.findAll((node) => typeof node.props?.children === 'string').map((node) => node.props.children);
  expect(texts).toContain('Actualiza ya');
  await act(async () => tree.unmount());
});

test('las pantallas que estaban dentro de App.js se pintan', async () => {
  const VerifyEmailScreen = require('../src/screens/VerifyEmailScreen').default;
  const LegalScreen = require('../src/screens/LegalScreen').default;
  const navigation = { navigate: jest.fn() };
  let verify;
  let legal;
  await act(async () => {
    verify = create(<VerifyEmailScreen navigation={navigation} route={{ params: { email: 'a@b.es' } }} />);
    legal = create(<LegalScreen />);
  });
  const texts = (tree) => tree.root.findAll((node) => typeof node.props?.children === 'string').map((node) => node.props.children);
  expect(texts(verify)).toContain('Verifica tu correo');
  expect(texts(legal)).toContain('Texto legal');
});

test('si la API de versión no responde, se entra igualmente a la app', async () => {
  jest.useFakeTimers();
  global.fetch = jest.fn((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener?.('abort', () => reject(new Error('aborted')));
  }));
  const { checkMinimumAppVersion } = require('../src/app/versionCheck');
  const pending = checkMinimumAppVersion();
  jest.advanceTimersByTime(6000);
  await expect(pending).resolves.toEqual({ needsUpdate: false });
  jest.useRealTimers();
});
