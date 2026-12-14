// Actualizaciones OTA al momento: al abrir la app y cada vez que vuelve del
// segundo plano se pregunta si hay una OTA nueva; si la hay se descarga y la app
// se recarga sola (con un aviso «Actualizando…»). Sin esto la OTA solo se aplicaba
// en el siguiente arranque en frío y mucha gente seguía días con la versión vieja.
//
// Nunca se recarga en mitad de algo delicado (pagos, eventos en directo,
// formularios): la OTA queda descargada y se aplica en la siguiente vuelta a la app.
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

// Pantallas en las que no se recarga: se perdería lo que el usuario está haciendo.
const BUSY_ROUTES = new Set([
  'Access', 'VerifyEmail', 'ClaimTicket',
  'EasyPass', 'Plus', 'Match',
  'AdminMatchLive', 'AdminMatchStats', 'AdminMatchStatsImport', 'AdminMatchRoster',
  'AdminCreateMatch', 'AdminNotify', 'AdminEasyPass', 'WeeklyLineupVote', 'WeeklyLineupNominee',
  'MyPublicProfile', 'LeagueCallUp', 'LeaguePostponeRequest',
]);
export const isBusyRoute = (name) => !!name && (BUSY_ROUTES.has(name) || name.endsWith('Edit'));

// Como mucho una consulta por minuto: entrar y salir rápido de la app no gasta red.
const MIN_CHECK_INTERVAL_MS = 60 * 1000;

export function createOtaUpdater({ getRouteName = () => null, onUpdating = () => {}, updates = Updates, now = () => Date.now() } = {}) {
  let lastCheck = 0;
  let checking = false;
  let downloaded = false;
  let reloading = false;

  // Tras un arranque de emergencia (una OTA que falló) no se insiste: evita bucles de recarga.
  const canRun = () => updates.isEnabled && !updates.isEmergencyLaunch && !__DEV__;

  const applyIfIdle = async () => {
    if (!downloaded || reloading || isBusyRoute(getRouteName())) return false;
    reloading = true;
    onUpdating();
    // Un instante para que se vea «Actualizando…» antes de recargar.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await updates.reloadAsync();
    return true;
  };

  const check = async ({ force = false } = {}) => {
    if (!canRun() || checking) return false;
    // Ya descargada (estaba en una pantalla delicada): solo falta recargar.
    if (downloaded) return applyIfIdle();
    if (!force && now() - lastCheck < MIN_CHECK_INTERVAL_MS) return false;
    checking = true;
    lastCheck = now();
    try {
      const result = await updates.checkForUpdateAsync();
      if (!result?.isAvailable) return false;
      const fetched = await updates.fetchUpdateAsync();
      if (!fetched?.isNew) return false;
      downloaded = true;
      return await applyIfIdle();
    } catch (error) {
      // Sin red o servidor caído: se vuelve a intentar en la próxima vuelta a la app.
      return false;
    } finally {
      checking = false;
    }
  };

  const start = () => {
    if (!canRun()) return () => {};
    check({ force: true });
    let previous = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      if (previous?.match(/inactive|background/) && next === 'active') check();
      previous = next;
    });
    return () => sub?.remove?.();
  };

  // Al salir de una pantalla delicada se aplica la OTA que se quedó esperando.
  const applyPending = () => (downloaded && !checking ? applyIfIdle() : Promise.resolve(false));

  return { check, start, applyPending, isDownloaded: () => downloaded };
}
