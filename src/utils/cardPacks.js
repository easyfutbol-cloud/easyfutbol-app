// Cartas ganadas que aún no se han abierto. Lo abierto se guarda en el móvil:
// si se reinstala la app, solo vuelven como sobre las del último mes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CARD_BY_KEY } from './weeklyCards';

/** Las cartas de antes de que existieran los sobres ya las ha visto todo el mundo. */
export const PACKS_FROM = Date.parse('2026-12-20T00:00:00Z');
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const keyOf = (kind, userId) => `cardPacks.${kind}:${userId}`;

/** Cartas del álbum pendientes de abrir, de la más antigua a la más nueva. */
export function pendingPacks(cards, opened, now = Date.now()) {
  return (cards || [])
    .map((card) => ({ card, at: Date.parse(card.earned_at) }))
    .filter(({ card, at }) => at >= PACKS_FROM && now - at < MAX_AGE_MS && CARD_BY_KEY[card.key] && !opened.includes(card.key))
    .sort((a, b) => a.at - b.at)
    .map(({ card }) => card);
}

async function readList(key) {
  try { return JSON.parse(await AsyncStorage.getItem(key)) || []; } catch { return []; }
}
async function addTo(key, values) {
  const list = await readList(key);
  await AsyncStorage.setItem(key, JSON.stringify([...new Set([...list, ...values])])).catch(() => {});
}

export const openedPacks = (userId) => readList(keyOf('opened', userId));
export const markPackOpened = (userId, cardKey) => addTo(keyOf('opened', userId), [cardKey]);
/** Sobres que ya han saltado en la portada: si se dejan para luego, esperan en el álbum. */
export const offeredPacks = (userId) => readList(keyOf('offered', userId));
export const markPacksOffered = (userId, cardKeys) => addTo(keyOf('offered', userId), cardKeys);

export async function storedUser() {
  try { return JSON.parse(await AsyncStorage.getItem('user')); } catch { return null; }
}
