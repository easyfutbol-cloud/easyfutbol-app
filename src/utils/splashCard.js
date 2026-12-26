// La carta que se ve en la pantalla de carga. Se guarda en el móvil para que
// aparezca al instante al abrir la app, y se refresca en segundo plano.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import { setCover } from './coverTheme';

const CACHE_KEY = 'launch.splashCard';
const SHOW_CARD_KEY = 'profile.showCard';

function storedUserId(raw) {
  try { return raw ? JSON.parse(raw)?.id ?? null : null; } catch { return null; }
}

/** Datos para dibujar la carta, o null si no hay sesión, carta o el jugador la ocultó. */
export async function readSplashCard() {
  const [[, token], [, rawUser], [, pref], [, cached]] = await AsyncStorage.multiGet(['token', 'user', SHOW_CARD_KEY, CACHE_KEY]);
  if (!token || pref === '0' || !cached) return null;
  const data = JSON.parse(cached);
  const userId = storedUserId(rawUser);
  if (!data?.card || !userId || String(data.userId) !== String(userId)) return null;
  return data;
}

/** Guarda la carta a partir de la respuesta de /player-profile/:id. */
export function saveSplashCard(userId, profile) {
  if (!userId) return Promise.resolve();
  if (!profile?.card) return AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
  const user = profile.user || {};
  const data = {
    userId,
    equippedKey: user.equipped_card_key || null,
    card: profile.card,
    name: user.name || null,
    nickname: user.nickname || null,
    avatarUrl: user.avatar_url || null,
    shirtNumber: user.shirt_number ?? null,
    look: user.look || null,
  };
  return AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data)).catch(() => {});
}

/** Pide la carta al servidor y la deja guardada para la próxima vez que se abra la app. */
export async function refreshSplashCard() {
  const [[, token], [, rawUser]] = await AsyncStorage.multiGet(['token', 'user']);
  const userId = storedUserId(rawUser);
  if (!token || !userId) return;
  const res = await api.get(`/player-profile/${userId}`);
  await saveSplashCard(userId, res.data);
  if (res.data?.user) setCover(res.data.user.cover_code, res.data.user.cover_extras);
}
