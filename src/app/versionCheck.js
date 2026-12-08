// Comprueba si la versión instalada es menor que la mínima que pide el servidor.
import { Platform } from 'react-native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';

// Prueba temporal del bloqueo obligatorio. Cambiar a false después de comprobarlo.
const FORCE_UPDATE_TEST = false;
const TEST_MIN_VERSION = '2.0.1';
const STORE_URLS = {
  android: 'https://play.google.com/store/apps/details?id=es.easyfutbol.app',
  ios: 'https://apps.apple.com/es/search?term=EasyFutbol',
};

// Si la API tarda, no se deja al jugador mirando el splash: pasado este tiempo se entra.
const VERSION_CHECK_TIMEOUT_MS = 6000;

export function normalizeVersion(version) {
  return String(version || '0')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

export function isVersionLower(currentVersion, minVersion) {
  const current = normalizeVersion(currentVersion);
  const minimum = normalizeVersion(minVersion);
  const maxLength = Math.max(current.length, minimum.length);

  for (let i = 0; i < maxLength; i += 1) {
    const currentPart = current[i] || 0;
    const minimumPart = minimum[i] || 0;

    if (currentPart < minimumPart) return true;
    if (currentPart > minimumPart) return false;
  }

  return false;
}

export async function checkMinimumAppVersion() {
  const currentVersion =
    Constants?.expoConfig?.version ||
    Constants?.manifest?.version ||
    Application?.nativeApplicationVersion ||
    '0.0.0';

  if (FORCE_UPDATE_TEST) {
    return {
      needsUpdate: true,
      currentVersion,
      minVersion: TEST_MIN_VERSION,
      message: 'Prueba de actualización obligatoria. Debes actualizar EasyFutbol para continuar.',
      storeUrl: Platform.OS === 'ios' ? STORE_URLS.ios : STORE_URLS.android,
    };
  }

  try {
    const versionUrl = `https://api.easyfutbol.es/api/app-config/version?platform=${Platform.OS}`;

    console.log('APP VERSION REQUEST:', versionUrl);

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), VERSION_CHECK_TIMEOUT_MS) : null;
    let response;
    try {
      response = await fetch(`${versionUrl}&t=${Date.now()}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller?.signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    const rawText = await response.text();
    let config = {};

    try {
      config = JSON.parse(rawText);
    } catch (parseError) {
      console.log('APP VERSION INVALID JSON:', rawText?.slice?.(0, 300));
      throw parseError;
    }

    const minVersion = config?.minVersion || '0.0.0';
    const needsUpdate = isVersionLower(currentVersion, minVersion);

    console.log('APP VERSION CHECK:', {
      status: response.status,
      currentVersion,
      nativeApplicationVersion: Application?.nativeApplicationVersion,
      expoConfigVersion: Constants?.expoConfig?.version,
      minVersion,
      needsUpdate,
      androidUrl: config?.androidUrl,
      iosUrl: config?.iosUrl,
    });

    return {
      needsUpdate,
      currentVersion,
      minVersion,
      message:
        config?.message ||
        'Hay una nueva versión disponible. Actualiza EasyFutbol para continuar.',
      storeUrl: Platform.OS === 'ios' ? config?.iosUrl : config?.androidUrl,
    };
  } catch (error) {
    console.log('check minimum app version error:', error?.message || error);
    return { needsUpdate: false };
  }
}
