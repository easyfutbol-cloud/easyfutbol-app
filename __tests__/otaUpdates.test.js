// Las OTAs se aplican al momento: al abrir y al volver a la app se busca una
// nueva, se descarga y se recarga, salvo en pantallas delicadas (pagos, directo...).
const { createOtaUpdater, isBusyRoute } = require('../src/app/otaUpdates');

const fakeUpdates = (overrides = {}) => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(() => Promise.resolve({ isAvailable: true })),
  fetchUpdateAsync: jest.fn(() => Promise.resolve({ isNew: true })),
  reloadAsync: jest.fn(() => Promise.resolve()),
  ...overrides,
});

let devFlag;
beforeEach(() => { devFlag = global.__DEV__; global.__DEV__ = false; jest.useFakeTimers(); });
afterEach(() => { global.__DEV__ = devFlag; jest.useRealTimers(); });

const run = async (promise) => { await jest.runAllTimersAsync(); return promise; };

it('descarga la OTA nueva y recarga la app avisando «Actualizando…»', async () => {
  const updates = fakeUpdates();
  const onUpdating = jest.fn();
  const ota = createOtaUpdater({ updates, onUpdating, getRouteName: () => 'Home' });
  expect(await run(ota.check({ force: true }))).toBe(true);
  expect(updates.fetchUpdateAsync).toHaveBeenCalled();
  expect(onUpdating).toHaveBeenCalled();
  expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
});

it('sin OTA nueva no descarga ni recarga', async () => {
  const updates = fakeUpdates({ checkForUpdateAsync: jest.fn(() => Promise.resolve({ isAvailable: false })) });
  const ota = createOtaUpdater({ updates });
  expect(await run(ota.check({ force: true }))).toBe(false);
  expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
  expect(updates.reloadAsync).not.toHaveBeenCalled();
});

it('en una pantalla delicada espera y recarga al salir de ella', async () => {
  const updates = fakeUpdates();
  let route = 'EasyPass';
  const ota = createOtaUpdater({ updates, getRouteName: () => route });
  expect(await run(ota.check({ force: true }))).toBe(false);
  expect(ota.isDownloaded()).toBe(true);
  expect(updates.reloadAsync).not.toHaveBeenCalled();
  route = 'Home';
  expect(await run(ota.applyPending())).toBe(true);
  expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
});

it('no pregunta más de una vez por minuto y aguanta sin red', async () => {
  let t = 0;
  const updates = fakeUpdates({ checkForUpdateAsync: jest.fn(() => Promise.reject(new Error('sin red'))) });
  const ota = createOtaUpdater({ updates, now: () => t });
  expect(await run(ota.check({ force: true }))).toBe(false);
  t = 30 * 1000;
  await run(ota.check());
  expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  t = 61 * 1000;
  await run(ota.check());
  expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
});

it('en desarrollo o sin expo-updates no hace nada', async () => {
  global.__DEV__ = true;
  const updates = fakeUpdates();
  expect(await run(createOtaUpdater({ updates }).check({ force: true }))).toBe(false);
  expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
});

it('marca como delicadas pagos, directo y formularios de edición', () => {
  ['EasyPass', 'Plus', 'Match', 'AdminMatchLive', 'AdminMatchEdit', 'LeagueTeamEdit'].forEach((r) => expect(isBusyRoute(r)).toBe(true));
  ['Home', 'Profile', 'Social', null].forEach((r) => expect(isBusyRoute(r)).toBe(false));
});
