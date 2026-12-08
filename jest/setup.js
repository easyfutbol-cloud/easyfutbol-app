// Módulos nativos que no existen fuera del móvil.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: (path = '') => `easyfutbol://${String(path).replace(/^\//, '')}`,
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Los tests nunca llaman a la API de producción: toda petición falla como "sin red".
jest.mock('../src/api/client', () => {
  const offline = () => Promise.reject(Object.assign(new Error('Sin red en tests'), { code: 'ERR_NETWORK' }));
  const api = {
    get: jest.fn(offline), post: jest.fn(offline), put: jest.fn(offline), patch: jest.fn(offline), delete: jest.fn(offline),
    defaults: { baseURL: 'http://test.invalid/api' },
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  return { __esModule: true, default: api, api, setUnauthorizedHandler: jest.fn() };
});

// Igual con fetch: cada test que lo necesite pone su propia respuesta.
global.fetch = jest.fn(() => Promise.reject(new Error('Sin red en tests')));
