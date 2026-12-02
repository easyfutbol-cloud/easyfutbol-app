// Wrapped anual: lee de la base de datos lo que necesita buildWrapped().
// Solo cuenta partidos jugados en la app (desde su lanzamiento, abril de
// 2026): las estadísticas heredadas de la web son de partidos anteriores y
// quedan fuera por fecha.
import { pool } from '../config/db.js';
import { madridWallTimeToUtc, toMysqlUtc } from '../utils/madridDateTime.js';
import { buildWrapped } from './wrappedRules.js';

// Primer día con partidos en la app. Configurable por si hay que moverlo.
const APP_LAUNCH_DATE = process.env.WRAPPED_APP_LAUNCH_DATE || '2026-04-01';
const ACTIVE_INSCRIPTION = "i.status IN ('confirmed','paid','active')";

/** Inicio y fin (UTC) del periodo del wrapped de `year`, en hora de Madrid. */
export function wrappedPeriod(year) {
  const yearStart = `${year}-01-01`;
  const startDate = APP_LAUNCH_DATE > yearStart ? APP_LAUNCH_DATE : yearStart;
  return {
    startDate,
    start: madridWallTimeToUtc(startDate, '00:00'),
    end: madridWallTimeToUtc(`${year + 1}-01-01`, '00:00'),
  };
}

// Días (hora de Madrid) cuyos partidos no cuentan en ningún wrapped. El 4
// de abril de 2026 se deja fuera a petición del club. Configurable con
// WRAPPED_EXCLUDED_DATES=2026-04-04,2026-05-10.
export function excludedDaysSql(raw = process.env.WRAPPED_EXCLUDED_DATES ?? '2026-04-04') {
  return String(raw).split(',').map((value) => value.trim()).filter(Boolean)
    .map((date) => {
      const from = madridWallTimeToUtc(date, '00:00');
      const next = from && new Date(Date.UTC(...date.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0))) + 86400000)
        .toISOString().slice(0, 10);
      const to = next && madridWallTimeToUtc(next, '00:00');
      // Fechas generadas aquí (no vienen del usuario): seguro meterlas en el SQL.
      return from && to ? `AND NOT (m.starts_at >= '${toMysqlUtc(from)}' AND m.starts_at < '${toMysqlUtc(to)}')` : '';
    })
    .join(' ');
}

// Partido jugado dentro del periodo: no cancelado, ya empezado y fuera de
// los días excluidos. Espera los parámetros [inicio, fin].
export const PLAYED_IN_PERIOD = `m.starts_at >= ? AND m.starts_at < ? AND m.starts_at < UTC_TIMESTAMP()
  AND COALESCE(m.status, '') <> 'cancelled' ${excludedDaysSql()}`;

export async function getWrapped(userId, year, { db = pool } = {}) {
  const [[player]] = await db.query('SELECT name, avatar_url FROM users WHERE id = ?', [userId]);
  const wrapped = await computeWrapped(db, userId, year);
  return { ...wrapped, player: { name: player?.name || null, avatar_url: player?.avatar_url || null } };
}

async function computeWrapped(db, userId, year) {
  const { startDate, start, end } = wrappedPeriod(year);
  if (!start || !end || start >= end) {
    return buildWrapped({ userId, year, periodStart: startDate });
  }

  const [myRows] = await db.query(
    `SELECT m.id AS match_id, m.title, m.starts_at, m.duration_min,
            f.name AS field_name, l.name AS location_name,
            mps.goals, mps.assists, mps.saves, CAST(mps.is_mvp AS UNSIGNED) AS is_mvp, mps.result
     FROM match_player_stats mps
     JOIN matches m ON m.id = mps.match_id
     LEFT JOIN fields f ON f.id = m.field_id
     LEFT JOIN locations l ON l.id = m.location_id
     WHERE mps.user_id = ? AND ${PLAYED_IN_PERIOD}`,
    [userId, start, end]
  );
  if (!myRows.length) return buildWrapped({ userId, year, periodStart: startDate });

  const matchIds = myRows.map((row) => Number(row.match_id));
  const placeholders = matchIds.map(() => '?').join(',');

  // Color de camiseta de cada jugador en cada partido. Si alguien tiene
  // entradas en los dos equipos (compró para otros y no las asignó), no se
  // sabe en cuál jugó → NULL y se deduce por el resultado.
  const [teamRows] = await db.query(
    `SELECT i.match_id, COALESCE(i.assigned_user_id, i.user_id) AS user_id,
            CASE WHEN MIN(i.ticket_type) = MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
     FROM inscriptions i
     WHERE i.match_id IN (${placeholders}) AND ${ACTIVE_INSCRIPTION}
     GROUP BY i.match_id, COALESCE(i.assigned_user_id, i.user_id)`,
    matchIds
  );
  const teamOf = new Map(teamRows.map((row) => [`${row.match_id}:${row.user_id}`, row.team]));

  const [otherRows] = await db.query(
    `SELECT mps.match_id, mps.user_id, u.name, u.avatar_url, mps.result
     FROM match_player_stats mps
     JOIN users u ON u.id = mps.user_id
     WHERE mps.match_id IN (${placeholders}) AND mps.user_id <> ?
       AND NOT EXISTS (SELECT 1 FROM user_blocks ub
         WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id) OR (ub.blocker_id = u.id AND ub.blocked_id = ?))`,
    [...matchIds, userId, userId, userId]
  );

  // Goles con asistencia en los que participó (como goleador o asistente).
  const [goalLinks] = await db.query(
    `SELECT e.user_id AS scorer_id, su.name AS scorer_name, su.avatar_url AS scorer_avatar,
            e.assist_user_id AS assister_id, au.name AS assister_name, au.avatar_url AS assister_avatar
     FROM match_live_events e
     JOIN users su ON su.id = e.user_id
     JOIN users au ON au.id = e.assist_user_id
     WHERE e.match_id IN (${placeholders}) AND e.type = 'goal'
       AND (e.user_id = ? OR e.assist_user_id = ?)`,
    [...matchIds, userId, userId]
  );

  // Posición por partidos jugados entre todos los jugadores del periodo.
  const [[ranking]] = await db.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(t.played > ?), 0) + 1 AS \`rank\`
     FROM (
       SELECT mps.user_id, COUNT(*) AS played
       FROM match_player_stats mps
       JOIN matches m ON m.id = mps.match_id
       WHERE ${PLAYED_IN_PERIOD}
       GROUP BY mps.user_id
     ) t`,
    [myRows.length, start, end]
  );

  const withTeam = (row) => ({ ...row, team: teamOf.get(`${row.match_id}:${row.user_id ?? userId}`) || null });
  const myMatches = myRows.map((row) => withTeam({ ...row, user_id: userId }));
  const wrapped = buildWrapped({
    userId,
    year,
    periodStart: startDate,
    myMatches,
    coPlayers: otherRows.map(withTeam),
    goalLinks,
    ranking,
  });

  // Marcador del mejor partido, si se apuntaron los goles en directo.
  if (wrapped.best_match) {
    const [scoreRows] = await db.query(
      `SELECT team_color, COUNT(*) AS goals FROM match_live_events
       WHERE match_id = ? AND type = 'goal' AND team_color IN ('white','black')
       GROUP BY team_color`,
      [wrapped.best_match.match_id]
    );
    const score = Object.fromEntries(scoreRows.map((row) => [row.team_color, Number(row.goals)]));
    if (score.white || score.black) wrapped.best_match.score = { white: score.white || 0, black: score.black || 0 };
  }

  return wrapped;
}
