// Wrapped de la comunidad: lee todos los partidos del año jugados en la app
// (desde abril de 2026, como el personal) y los pasa a
// buildCommunityWrapped(). El resultado base es el mismo para todos, así que
// se guarda unos minutos en memoria; cada jugador recibe su versión con
// personalizeCommunityWrapped().
import { pool } from '../config/db.js';
import { MATCH_LOCATION_ID_SQL } from './rankingScope.js';
import { wrappedPeriod } from './wrappedService.js';
import { buildCommunityWrapped, personalizeCommunityWrapped } from './communityWrappedRules.js';

const ACTIVE_INSCRIPTION = "i.status IN ('confirmed','paid','active')";
const PLAYED_IN_PERIOD = `m.starts_at >= ? AND m.starts_at < ? AND m.starts_at < UTC_TIMESTAMP()
  AND COALESCE(m.status, '') <> 'cancelled'`;
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map();

export function clearCommunityWrappedCache() {
  cache.clear();
}

export async function getCommunityWrapped({ year, userId = null, locationId = null }, { db = pool, now = Date.now() } = {}) {
  const key = `${year}:${locationId || 0}`;
  let entry = cache.get(key);
  if (!entry || now - entry.at > CACHE_TTL_MS) {
    entry = { at: now, base: await computeBase(db, year, locationId) };
    cache.set(key, entry);
  }

  let hiddenIds = new Set();
  if (userId) {
    const [blocks] = await db.query(
      `SELECT IF(blocker_id = ?, blocked_id, blocker_id) AS other_id FROM user_blocks
       WHERE blocker_id = ? OR blocked_id = ?`,
      [userId, userId, userId]
    );
    hiddenIds = new Set(blocks.map((row) => Number(row.other_id)));
  }
  return personalizeCommunityWrapped(entry.base, { userId, hiddenIds });
}

async function computeBase(db, year, locationId) {
  const { startDate, start, end } = wrappedPeriod(year);
  const empty = () => buildCommunityWrapped({ year, periodStart: startDate, periodStartUtc: start });
  if (!start || !end || start >= end) return empty();

  const locationSql = locationId ? `AND ${MATCH_LOCATION_ID_SQL} = ?` : '';
  const periodParams = locationId ? [start, end, locationId] : [start, end];

  const [matches] = await db.query(
    `SELECT m.id AS match_id, m.title, m.starts_at, m.duration_min, f.name AS field_name,
            ${MATCH_LOCATION_ID_SQL} AS location_id, l.name AS location_name
     FROM matches m
     LEFT JOIN fields f ON f.id = m.field_id
     LEFT JOIN locations l ON l.id = ${MATCH_LOCATION_ID_SQL}
     WHERE ${PLAYED_IN_PERIOD} ${locationSql}
       AND EXISTS (SELECT 1 FROM match_player_stats s WHERE s.match_id = m.id)`,
    periodParams
  );
  if (!matches.length) return empty();

  // Estadísticas de cada jugador con su color de camiseta. Quien tenga
  // entradas en los dos equipos se queda sin color (se sabrá por el resultado).
  const [stats] = await db.query(
    `SELECT mps.match_id, mps.user_id, u.name, u.avatar_url, mps.goals, mps.assists, mps.saves,
            CAST(mps.is_mvp AS UNSIGNED) AS is_mvp, mps.result, t.team
     FROM match_player_stats mps
     JOIN matches m ON m.id = mps.match_id
     JOIN users u ON u.id = mps.user_id
     LEFT JOIN (
       SELECT i.match_id, COALESCE(i.assigned_user_id, i.user_id) AS user_id,
              CASE WHEN MIN(i.ticket_type) = MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
       FROM inscriptions i
       JOIN matches m ON m.id = i.match_id
       WHERE ${ACTIVE_INSCRIPTION} AND ${PLAYED_IN_PERIOD} ${locationSql}
       GROUP BY i.match_id, COALESCE(i.assigned_user_id, i.user_id)
     ) t ON t.match_id = mps.match_id AND t.user_id = mps.user_id
     WHERE ${PLAYED_IN_PERIOD} ${locationSql}`,
    [...periodParams, ...periodParams]
  );

  // Primer partido de cada jugador en cualquier fecha (los heredados de la
  // web también cuentan aquí: quien ya jugaba antes no es "nuevo").
  const [firstMatches] = await db.query(
    `SELECT mps.user_id, MIN(m.starts_at) AS first_at
     FROM match_player_stats mps
     JOIN matches m ON m.id = mps.match_id
     WHERE COALESCE(m.status, '') <> 'cancelled' AND m.starts_at < ?
       AND mps.user_id IN (
         SELECT s.user_id FROM match_player_stats s JOIN matches m ON m.id = s.match_id
         WHERE ${PLAYED_IN_PERIOD} ${locationSql})
     GROUP BY mps.user_id`,
    [end, ...periodParams]
  );

  const [goalLinks] = await db.query(
    `SELECT e.user_id AS scorer_id, e.assist_user_id AS assister_id
     FROM match_live_events e
     JOIN matches m ON m.id = e.match_id
     WHERE e.type = 'goal' AND e.user_id IS NOT NULL AND e.assist_user_id IS NOT NULL
       AND ${PLAYED_IN_PERIOD} ${locationSql}`,
    periodParams
  );

  return buildCommunityWrapped({ year, periodStart: startDate, periodStartUtc: start, matches, stats, firstMatches, goalLinks });
}
