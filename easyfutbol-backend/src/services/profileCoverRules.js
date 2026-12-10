// Portadas del perfil: unas libres para todos y otras que se ganan con retos
// de carrera (partidos, goles, racha…). Reglas puras, sin base de datos, para
// poder probarlas con `npm test`. El dibujo de cada portada vive en la app
// (src/components/profile/ProfileCover.js), aquí solo el código y la regla.
// Nada de dorado: es el color de los suscriptores Plus.
//
// Además, cada carta legendaria o de evento del álbum trae su portada
// (código "CARD:<clave de la carta>"), con el mismo diseño que la carta.
import { CARD_TITLES, EVENT_KEYS, LEGENDARY_KEYS, hasEventCover } from './weeklyCardRules.js';

const CARD_PREFIX = 'CARD:';
export const eventCoverCode = (cardKey) => `${CARD_PREFIX}${cardKey}`;
/** Clave de carta de una portada de evento, o null si no lo es. */
export function eventCardKey(code) {
  if (!String(code || '').startsWith(CARD_PREFIX)) return null;
  const key = String(code).slice(CARD_PREFIX.length);
  return hasEventCover(key) ? key : null;
}
/** Cuántas portadas de evento hay en total (para el "x de y" de la app). */
export const EVENT_COVER_TOTAL = LEGENDARY_KEYS.size + EVENT_KEYS.size;

// metric: qué número del jugador se mira (ver profileCoverService.getCoverMetrics).
export const PROFILE_COVERS = [
  { code: 'CESPED', name: 'Césped', free: true },
  { code: 'NOCHE', name: 'Noche de partido', free: true },
  { code: 'ATARDECER', name: 'Atardecer', free: true },
  { code: 'PIZARRA', name: 'Pizarra', free: true },
  { code: 'RED', name: 'La red', free: true },
  { code: 'ASFALTO', name: 'Asfalto', free: true },

  { code: 'VESTUARIO', name: 'Vestuario', metric: 'matches_played', target: 10, requirement: 'Juega 10 partidos' },
  { code: 'VETERANO', name: 'Veterano', metric: 'matches_played', target: 50, requirement: 'Juega 50 partidos' },
  { code: 'GOLEADOR', name: 'Red rota', metric: 'goals', target: 25, requirement: 'Marca 25 goles' },
  { code: 'ASISTENTE', name: 'Pase al hueco', metric: 'assists', target: 20, requirement: 'Da 20 asistencias' },
  { code: 'MURALLA', name: 'Muralla', metric: 'saves', target: 40, requirement: 'Haz 40 paradas' },
  { code: 'MVP', name: 'Foco MVP', metric: 'mvp_count', target: 5, requirement: 'Gana 5 MVP' },
  { code: 'RACHA', name: 'En llamas', metric: 'best_streak', target: 8, requirement: 'Juega 8 semanas seguidas' },
  { code: 'EL8', name: 'El 8', metric: 'lineup_wins', target: 1, requirement: 'Entra en El 8 de la semana' },
  { code: 'PREMIO', name: 'Premio semanal', metric: 'weekly_awards', target: 1, requirement: 'Gana el gol o la parada de la semana' },
];

export const findCover = (code) => PROFILE_COVERS.find((cover) => cover.code === code) || null;

/**
 * Catálogo con lo que lleva cada jugador: desbloqueada o no y cuánto le falta.
 * ownedCardKeys: cartas del álbum que tiene; las de evento/legendarias suman
 * su portada al final, en el orden en que llegan.
 */
export function evaluateCovers(metrics = {}, ownedCardKeys = []) {
  const events = [...new Set(ownedCardKeys)].filter(hasEventCover).map((key) => ({
    code: eventCoverCode(key),
    name: CARD_TITLES[key] || 'Carta de evento',
    free: false,
    event: true,
    legendary: LEGENDARY_KEYS.has(key),
    card_key: key,
    unlocked: true,
  }));
  return [...PROFILE_COVERS.map((cover) => {
    if (cover.free) return { code: cover.code, name: cover.name, free: true, unlocked: true };
    const value = Math.max(0, Number(metrics[cover.metric] || 0));
    return {
      code: cover.code,
      name: cover.name,
      free: false,
      requirement: cover.requirement,
      target: cover.target,
      progress: Math.min(value, cover.target),
      unlocked: value >= cover.target,
    };
  }), ...events];
}

export function isCoverUnlocked(code, metrics, ownedCardKeys = []) {
  const cardKey = eventCardKey(code);
  if (cardKey) return ownedCardKeys.includes(cardKey);
  const cover = findCover(code);
  if (!cover) return false;
  return cover.free || Number(metrics?.[cover.metric] || 0) >= cover.target;
}

/** Código válido para enseñar en un perfil (o null si ya no existe). */
// Ya no hay portadas con foto: quien no ha elegido ninguna lleva el césped.
export const DEFAULT_COVER = 'CESPED';

export const publicCoverCode = (code) => (findCover(code) || eventCardKey(code) ? code : DEFAULT_COVER);
