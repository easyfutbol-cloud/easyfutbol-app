// La portada que ha elegido el jugador, para usarla de fondo en la app.
// Se guarda en el móvil (sale al instante al abrir) y avisa a quien la dibuja
// cuando cambia en el perfil.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';

const KEY = 'app.cover';
let current = null; // { code, extras }
let loaded = false;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn(current));
}

export function getCover() {
  return current;
}

export async function loadCover() {
  if (loaded) return current;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw && !current) { current = JSON.parse(raw); emit(); }
  } catch { /* sin portada guardada */ }
  return current;
}

export function setCover(code, extras = null) {
  const next = { code: code || null, extras: extras || null };
  if (current && current.code === next.code && JSON.stringify(current.extras) === JSON.stringify(next.extras)) return;
  current = next;
  loaded = true;
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

/** Tras cambiar la pintura del vestuario: si llevas la portada Plus, el fondo de la app cambia al momento. */
export function paintCover(paint) {
  if (current?.extras?.plus) setCover(current.code, { ...current.extras, plus: { ...current.extras.plus, paint } });
}

let refreshed = false;
/** Una vez por sesión: pide tu portada al servidor (por si la cambiaste en otro móvil). */
export async function refreshCover() {
  if (refreshed) return;
  refreshed = true;
  try {
    const [[, token], [, rawUser]] = await AsyncStorage.multiGet(['token', 'user']);
    const userId = rawUser ? JSON.parse(rawUser)?.id : null;
    if (!token || !userId) { refreshed = false; return; }
    const res = await api.get(`/player-profile/${userId}`);
    if (res.data?.user) setCover(res.data.user.cover_code, res.data.user.cover_extras);
  } catch { refreshed = false; }
}

export function subscribeCover(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
