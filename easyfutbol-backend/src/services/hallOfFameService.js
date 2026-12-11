// Hall of Fame: lee los partidos jugados en la app (desde abril de 2026, sin
// el 4 de abril, igual que el wrapped) y calcula récords y clubes en general y
// por sede. Es igual para todos, así que se guarda unos minutos en memoria.
import { pool } from '../config/db.js';
import { madridWallTimeToUtc } from '../utils/madridDateTime.js';
import { MATCH_LOCATION_ID_SQL } from './rankingScope.js';
import { activePlusSql } from './subscriptionService.js';
import { excludedDaysSql } from './wrappedService.js';
import { HOF_KEY as HOF_CARD_KEY } from './weeklyCardRules.js';
import { buildHallOfFame, hallOfFameCardStats, hallOfFameMembers, playerPlaques, presentHallOfFame } from './hallOfFameRules.js';

export const HOF_START_DATE = process.env.HOF_START_DATE || process.env.WRAPPED_APP_LAUNCH_DATE || '2026-04-01';
// Primer día en que se apuntan todas las paradas.
export const HOF_SAVES_SINCE = process.env.HOF_SAVES_SINCE || '2026-10-01';
const CACHE_TTL_MS = 10 * 60 * 1000;
let cache = null;

export function clearHallOfFameCache() { cache = null; }

async function loadBase(db) {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) return cache.base;
  const [rows] = await db.query(
    `SELECT m.id AS match_id, m.title, m.starts_at, ${MATCH_LOCATION_ID_SQL} AS location_id, mps.user_id,
            mps.goals, mps.assists, mps.saves, CAST(mps.is_mvp AS UNSIGNED) AS is_mvp, mps.result
     FROM match_player_stats mps
     JOIN matches m ON m.id = mps.match_id
     JOIN users u ON u.id = mps.user_id
     WHERE m.starts_at >= ? AND m.starts_at < UTC_TIMESTAMP() - INTERVAL 2 HOUR
       AND COALESCE(m.status, '') <> 'cancelled' ${excludedDaysSql()}`,
    [madridWallTimeToUtc(HOF_START_DATE, '00:00')]
  );
  const [userRows] = rows.length ? await db.query(
    `SELECT u.id, u.name, u.nickname, u.avatar_url, ${activePlusSql('u.id')} AS is_plus FROM users u WHERE u.id IN (?)`,
    [[...new Set(rows.map((row) => row.user_id))]]
  ) : [[]];
  const [locationRows] = await db.query('SELECT id, name FROM locations ORDER BY id');
  const options = { savesSince: madridWallTimeToUtc(HOF_SAVES_SINCE, '00:00') };
  const base = {
    users: new Map(userRows.map((user) => [Number(user.id), user])),
    all: buildHallOfFame(rows, options),
    byLocation: new Map(),
    locations: [],
  };
  for (const location of locationRows) {
    const own = rows.filter((row) => Number(row.location_id) === Number(location.id));
    if (!own.length) continue;
    base.locations.push({ id: Number(location.id), name: location.name });
    base.byLocation.set(Number(location.id), buildHallOfFame(own, options));
  }
  cache = { at: now, base };
  return base;
}

async function hiddenIdsFor(db, userId) {
  const [rows] = await db.query(
    'SELECT IF(blocker_id = ?, blocked_id, blocker_id) AS other_id FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
    [userId, userId, userId]
  );
  return new Set(rows.map((row) => Number(row.other_id)));
}

/** null si la sede pedida no existe o no tiene partidos. */
export async function getHallOfFame(viewerId, { locationId = null, db = pool } = {}) {
  const base = await loadBase(db);
  const hall = locationId ? base.byLocation.get(locationId) : base.all;
  if (!hall) return null;
  const hiddenIds = await hiddenIdsFor(db, viewerId);
  return {
    since: HOF_START_DATE,
    saves_since: HOF_SAVES_SINCE,
    location_id: locationId,
    locations: base.locations,
    ...presentHallOfFame(hall, { users: base.users, viewerId, hiddenIds }),
  };
}

/** null si hay bloqueo entre los dos. */
export async function getPlayerPlaques(viewerId, userId, { db = pool } = {}) {
  if ((await hiddenIdsFor(db, viewerId)).has(userId)) return null;
  let visibleStats = null;
  if (viewerId !== userId) {
    const [[privacy]] = await db.query('SELECT visible_stats FROM user_social_privacy WHERE user_id = ?', [userId]);
    visibleStats = String(privacy?.visible_stats || '').split(',').map((s) => s.trim()).filter(Boolean);
  }
  const base = await loadBase(db);
  const plaques = playerPlaques(base.all, userId, { visibleStats });
  const held = new Set(plaques.map((plaque) => plaque.key));
  // El récord de la sede solo se añade si no lo tiene ya en general.
  for (const location of base.locations) {
    plaques.push(...playerPlaques(base.byLocation.get(location.id), userId, { visibleStats, place: location.name })
      .filter((plaque) => !held.has(plaque.key)));
  }
  return plaques;
}

const sedeHalls = (base) => base.locations.map((location) => ({ hall: base.byLocation.get(location.id), place: location.name }));

/** Totales y récords (generales y de sede) de un jugador, para su carta Hall of Fame (null si no ha jugado). */
export async function getHallOfFameCardStats(userId, { db = pool, fresh = false } = {}) {
  if (fresh) clearHallOfFameCache();
  const base = await loadBase(db);
  return hallOfFameCardStats(base.all, userId, sedeHalls(base));
}

/** Totales generales de cada jugador (partidos, goles, MVP, paradas…), para las cartas de club. */
export async function getHallOfFameTotals({ db = pool, fresh = false } = {}) {
  if (fresh) clearHallOfFameCache();
  const base = await loadBase(db);
  return base.all.totals;
}

/** Todos los que tienen algún récord (general o de Valladolid/Asturias), con su nombre. */
export async function listHallOfFameMembers({ db = pool, fresh = false } = {}) {
  if (fresh) clearHallOfFameCache();
  const base = await loadBase(db);
  return hallOfFameMembers([{ hall: base.all, place: null }, ...sedeHalls(base)])
    .map((member) => ({ ...member, name: base.users.get(member.user_id)?.name || null }));
}

/** Las cartas Hall of Fame ya dadas, por Nº, para enseñarlas en la pantalla (sin los bloqueados). */
export async function listHallOfFameCards(viewerId, { db = pool } = {}) {
  const hiddenIds = await hiddenIdsFor(db, viewerId);
  const [rows] = await db.query(
    `SELECT c.user_id, c.sede, c.card_json, u.name, u.nickname, u.avatar_url
       FROM user_weekly_cards c JOIN users u ON u.id = c.user_id
      WHERE c.card_key = ?`,
    [HOF_CARD_KEY]
  );
  return rows
    .filter((row) => !hiddenIds.has(Number(row.user_id)))
    .map((row) => {
      const card = typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json;
      return { user_id: Number(row.user_id), name: row.name, nickname: row.nickname || null, avatar_url: row.avatar_url || null, sede: row.sede || null, card };
    })
    .sort((a, b) => (a.card?.hof?.no || 999) - (b.card?.hof?.no || 999));
}
