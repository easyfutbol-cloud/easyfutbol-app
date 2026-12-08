// Envía al backend los errores que pasan en los móviles de los jugadores.
// Se ven agrupados en Panel → Errores de la app. Solo JS: va por OTA, sin build nativa.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://api.easyfutbol.es/api';
const MAX_REPORTS_PER_SESSION = 20;

let getScreen = () => null;
let sentCount = 0;
const sentKeys = new Set();
let installed = false;

async function readToken() {
  try {
    const raw = await AsyncStorage.getItem('token');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed?.access_token || parsed?.token || raw;
    } catch {
      return raw;
    }
  } catch {
    return null;
  }
}

/** Datos que se mandan. Exportado para poder probarlo. */
export function buildErrorPayload(error, { isFatal = false, screen = null } = {}) {
  let err = error;
  if (!(error instanceof Error)) {
    let text = 'Error desconocido';
    if (typeof error === 'string' && error) text = error;
    else if (error !== null && error !== undefined) {
      try { text = JSON.stringify(error); } catch { text = String(error); }
    }
    err = new Error(text);
  }
  return {
    name: err.name || 'Error',
    message: String(err.message || 'Error desconocido').slice(0, 500),
    stack: err.stack ? String(err.stack).slice(0, 8000) : null,
    screen,
    platform: Platform.OS,
    appVersion: Constants?.expoConfig?.version || null,
    updateId: Updates?.updateId || null,
    isFatal: !!isFatal,
  };
}

/** Manda un error al backend. Nunca lanza y no repite el mismo error en la misma sesión. */
export async function reportError(error, { isFatal = false } = {}) {
  try {
    if (__DEV__) return;
    const payload = buildErrorPayload(error, { isFatal, screen: safeScreen() });
    const key = `${payload.name}|${payload.message}`;
    if (sentKeys.has(key) || sentCount >= MAX_REPORTS_PER_SESSION) return;
    sentKeys.add(key);
    sentCount += 1;
    const token = await readToken();
    await fetch(`${API_URL}/app-errors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(payload),
    });
  } catch {
    // Si no hay red no se puede hacer nada; no hay que provocar otro error.
  }
}

function safeScreen() {
  try {
    return getScreen() || null;
  } catch {
    return null;
  }
}

/**
 * Engancha los errores no capturados (JS y promesas rechazadas).
 * `currentScreen` devuelve el nombre de la pantalla abierta.
 */
export function installErrorReporter({ currentScreen } = {}) {
  if (typeof currentScreen === 'function') getScreen = currentScreen;
  if (installed || __DEV__) return;
  installed = true;

  const previous = global.ErrorUtils?.getGlobalHandler?.();
  global.ErrorUtils?.setGlobalHandler?.((error, isFatal) => {
    // El fatal cierra la app justo después: se da un instante para que salga el envío.
    reportError(error, { isFatal });
    if (isFatal) {
      setTimeout(() => previous?.(error, isFatal), 1200);
    } else {
      previous?.(error, isFatal);
    }
  });

  global.HermesInternal?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, rejection) => reportError(rejection),
  });
}
