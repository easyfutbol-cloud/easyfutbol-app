// Temporada de la carta de jugador. El 1 de enero de 2027 a las 00:00 (Madrid)
// la media se reinicia sola: desde entonces solo cuentan los partidos de 2027 y,
// como siempre, hacen falta 3 para que salga. No se borra nada: goles totales,
// Hall of Fame, hitos, portadas y Mi temporada siguen contándolo todo.
import { getSeasonStats, getSeasonStatsForUsers, getSeasonTotals } from './profileShareService.js';

export const CARD_SEASON = 2027;
export const CARD_SEASON_START = '2026-12-31 23:00:00'; // UTC, como matches.starts_at
const START_MS = Date.parse('2026-12-31T23:00:00Z');

/** Desde qué fecha cuentan los partidos para la media, o null si aún cuentan todos. */
export const cardSeasonSince = (now = new Date()) => (new Date(now).getTime() >= START_MS ? CARD_SEASON_START : null);

const NO_MATCHES = { matches_played: 0, goals: 0, assists: 0, saves: 0, mvp_count: 0, win_rate: 0, defense: null };

export const getCardStats = (db, userId, now = new Date()) => getSeasonStats(db, userId, cardSeasonSince(now));
export const getCardTotals = (db, userId, now = new Date()) => getSeasonTotals(db, userId, cardSeasonSince(now));

/** Map usuario → estadísticas para su media. Ya en 2027, quien aún no ha jugado sale con todo a cero. */
export async function getCardStatsForUsers(db, userIds, now = new Date()) {
  const since = cardSeasonSince(now);
  const stats = await getSeasonStatsForUsers(db, userIds, since);
  if (since) for (const id of userIds) if (!stats.has(id)) stats.set(id, { ...NO_MATCHES });
  return stats;
}

/**
 * Estadísticas para una carta que se guarda para siempre (Plus, Nicaragua…): las
 * de 2027 si ya ha jugado algún partido; si no, las de siempre, para que no
 * quede guardada una carta vacía. undefined si no ha jugado nunca.
 */
export async function getSnapshotStats(db, userId, now = new Date()) {
  const since = cardSeasonSince(now);
  const season = since ? (await getSeasonStatsForUsers(db, [userId], since)).get(userId) : null;
  return season || (await getSeasonStatsForUsers(db, [userId])).get(userId);
}
