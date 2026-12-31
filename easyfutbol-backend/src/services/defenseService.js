// Goles encajados por cada jugador, para la media de los defensas. Solo cuentan
// los partidos con marcador fiable: todos los goles apuntados con equipo y un
// marcador que coincide con el resultado oficial del jugador.
const CACHE_MS = 10 * 60 * 1000;
const cached = new Map(); // since ('' = todos los partidos) → { at, index }

/**
 * goalRows: { match_id, white, black, unknown }  (goles por equipo en cada partido)
 * playerRows: { match_id, user_id, result, team }
 * → { average, matches, byUser: Map(user_id → { matches, conceded }) }
 * average: goles que encaja un equipo de media en un partido.
 */
export function buildDefenseIndex(goalRows, playerRows) {
  const scores = new Map();
  for (const row of goalRows) {
    const white = Number(row.white || 0);
    const black = Number(row.black || 0);
    if (Number(row.unknown || 0) > 0 || white + black === 0) continue;
    scores.set(Number(row.match_id), { white, black });
  }

  // Si algún resultado contradice el marcador, faltan goles por apuntar: fuera el partido entero.
  const expected = (own, against) => (own > against ? 'win' : own < against ? 'loss' : 'draw');
  const broken = new Set();
  const usable = [];
  for (const row of playerRows) {
    const matchId = Number(row.match_id);
    const score = scores.get(matchId);
    if (!score || !row.result || !['white', 'black'].includes(row.team)) continue;
    const own = score[row.team];
    const against = score[row.team === 'white' ? 'black' : 'white'];
    if (row.result !== expected(own, against)) broken.add(matchId);
    else usable.push({ matchId, userId: Number(row.user_id), against });
  }

  const byUser = new Map();
  // Goles encajados por jugador en cada partido que cuenta, para poder quitar uno
  // (la carta "antes de este partido" tras el acta).
  const byUserMatch = new Map();
  const counted = new Set();
  for (const { matchId, userId, against } of usable) {
    if (broken.has(matchId)) continue;
    counted.add(matchId);
    const entry = byUser.get(userId) || { matches: 0, conceded: 0 };
    entry.matches += 1;
    entry.conceded += against;
    byUser.set(userId, entry);
    byUserMatch.set(`${userId}:${matchId}`, against);
  }
  let goals = 0;
  for (const id of counted) goals += scores.get(id).white + scores.get(id).black;
  return { average: counted.size ? goals / (counted.size * 2) : 0, matches: counted.size, byUser, byUserMatch };
}

async function loadIndex(db, since) {
  const [goalRows] = await db.query(
    `SELECT match_id, SUM(team_color='white') AS white, SUM(team_color='black') AS black,
            SUM(team_color IS NULL) AS \`unknown\`
     FROM match_live_events WHERE type='goal'${since ? ' AND match_id IN (SELECT id FROM matches WHERE starts_at >= ?)' : ''} GROUP BY match_id`,
    since ? [since] : []
  );
  if (!goalRows.length) return buildDefenseIndex([], []);
  // Quien tiene entradas de los dos equipos sin asignar queda sin equipo y no cuenta.
  const [playerRows] = await db.query(
    `SELECT mps.match_id, mps.user_id, mps.result, t.team
     FROM match_player_stats mps
     JOIN (
       SELECT i.match_id, COALESCE(i.assigned_user_id, i.user_id) AS user_id,
              CASE WHEN MIN(i.ticket_type) = MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
       FROM inscriptions i
       WHERE i.status IN ('confirmed','paid','active') AND i.match_id IN (?)
       GROUP BY i.match_id, COALESCE(i.assigned_user_id, i.user_id)
     ) t ON t.match_id = mps.match_id AND t.user_id = mps.user_id
     WHERE mps.match_id IN (?)`,
    [goalRows.map((row) => row.match_id), goalRows.map((row) => row.match_id)]
  );
  return buildDefenseIndex(goalRows, playerRows);
}

/** Índice con caché de 10 minutos (since: solo partidos desde esa fecha). Si falla, la media se calcula como antes. */
export async function getDefenseIndex(db, since = null) {
  const hit = cached.get(since || '');
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.index;
  try {
    const index = await loadIndex(db, since);
    cached.set(since || '', { at: Date.now(), index });
    return index;
  } catch (error) {
    console.error('[defenseService]', error?.message || error);
    return { average: 0, matches: 0, byUser: new Map(), byUserMatch: new Map() };
  }
}

/** Datos de defensa de un jugador, listos para computePlayerCard. */
export function defenseOf(index, userId) {
  const entry = index.byUser.get(Number(userId));
  return entry ? { ...entry, average: index.average } : null;
}

/** Goles que encajó el equipo del jugador en ese partido, o null si el partido no cuenta para su defensa. */
export function concededInMatch(index, userId, matchId) {
  const value = index?.byUserMatch?.get(`${Number(userId)}:${Number(matchId)}`);
  return value === undefined ? null : value;
}
