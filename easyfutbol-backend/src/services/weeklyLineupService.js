// "El 8 de la semana": lógica de semanas, cierre automático y recuento de
// votos. La apertura es manual (la hace un admin) mientras se rodan las
// primeras semanas; el cierre sigue siendo automático a la hora fijada.
import { pool } from '../config/db.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';
import { computeLineupCard } from './playerCardService.js';
import { getSeasonStats, getSeasonStatsForUsers } from './profileShareService.js';
import { madridWallTimeToUtc, toMysqlUtc } from '../utils/madridDateTime.js';
import { activePlusSql } from './subscriptionService.js';
import { createSocialNotification } from './socialService.js';
import { equippedEditionExtras } from './weeklyCardService.js';

export const POSITIONS = ['portero', 'defensa', 'centrocampista', 'delantero'];
// Cuántos gana cada posición (y, a la vez, cuántos tiene que elegir cada
// votante en esa posición) — suman 8, de ahí "el 8 de la semana".
export const POSITION_SLOTS = { portero: 1, defensa: 3, centrocampista: 2, delantero: 2 };
// Tamaño máximo del grupo de candidatos que el admin puede poner por posición.
export const POSITION_CANDIDATE_POOL = { portero: 3, defensa: 5, centrocampista: 4, delantero: 4 };
export const POSITION_LABELS = {
  portero: 'Portero',
  defensa: 'Defensa',
  centrocampista: 'Centrocampista',
  delantero: 'Delantero',
};

const LOCATION_LABELS = { valladolid: 'Valladolid', asturias: 'Asturias' };
export function formatLocationLabel(value) {
  const key = String(value || '').trim().toLowerCase();
  return LOCATION_LABELS[key] || null;
}

// Muchas cuentas se crearon antes de que existiera el filtro de ciudad
// (preferred_location), así que si no lo tienen puesto deducimos su ciudad
// habitual por dónde han jugado la mayoría de sus partidos.
export const INFERRED_LOCATION_JOIN_SQL = `
  LEFT JOIN (
    SELECT user_id, location_slug FROM (
      SELECT mps.user_id,
             COALESCE(l.slug, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'asturias' ELSE 'valladolid' END) AS location_slug,
             ROW_NUMBER() OVER (PARTITION BY mps.user_id ORDER BY COUNT(*) DESC) AS rn
      FROM match_player_stats mps
      JOIN matches m ON m.id = mps.match_id
      LEFT JOIN locations l ON l.id = m.location_id
      GROUP BY mps.user_id, location_slug
    ) ranked WHERE rn = 1
  ) inferred_loc ON inferred_loc.user_id = u.id
`;

export function resolveLocationLabel(preferredLocation, inferredLocationSlug) {
  return formatLocationLabel(preferredLocation) || formatLocationLabel(inferredLocationSlug);
}

const MADRID_TZ = 'Europe/Madrid';

function madridDateParts(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: MADRID_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value])
  );
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

function toDateString(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Lunes-domingo (en calendario, no en huso) de la semana que contiene `date`. */
export function getWeekBounds(date = new Date()) {
  const { year, month, day } = madridDateParts(date);
  const asUtc = new Date(Date.UTC(year, month - 1, day));
  const isoWeekday = asUtc.getUTCDay() === 0 ? 7 : asUtc.getUTCDay(); // 1=lunes..7=domingo
  const monday = new Date(asUtc);
  monday.setUTCDate(asUtc.getUTCDate() - (isoWeekday - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    weekStart: toDateString(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()),
    weekEnd: toDateString(sunday.getUTCFullYear(), sunday.getUTCMonth() + 1, sunday.getUTCDate()),
  };
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return toDateString(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Ventana de votación de una semana: se vota sobre la semana ya jugada, del
 * lunes 19:00 al miércoles 19:00 siguientes, hora de Madrid.
 */
export function computeVotingWindow(weekStart) {
  const opensAt = madridWallTimeToUtc(addDays(weekStart, 7), '19:00');
  const closesAt = madridWallTimeToUtc(addDays(weekStart, 9), '19:00');
  return { opensAt, closesAt };
}

/** La semana (lunes `weekStart`) ya ha terminado: hoy, en Madrid, es su lunes siguiente o después. */
export function isWeekPlayed(weekStart, now = new Date()) {
  return getWeekBounds(now).weekStart >= addDays(weekStart, 7);
}

function formatShortDate(dateStr) {
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

const windowParams = (weekStart) => {
  const { opensAt, closesAt } = computeVotingWindow(weekStart);
  return [opensAt ? toMysqlUtc(opensAt) : null, closesAt ? toMysqlUtc(closesAt) : null];
};

/** Crea (si no existe) el borrador de la próxima semana para que el admin pueda ir preparando candidatos. */
export async function ensureUpcomingDraftPoll() {
  const { weekStart: currentWeekStart, weekEnd: currentWeekEnd } = getWeekBounds();
  const nextWeekStart = addDays(currentWeekStart, 7);
  const nextWeekEnd = addDays(nextWeekStart, 6);

  for (const [weekStart, weekEnd] of [[currentWeekStart, currentWeekEnd], [nextWeekStart, nextWeekEnd]]) {
    const [[existing]] = await pool.query('SELECT id, status FROM weekly_lineup_polls WHERE week_start=? LIMIT 1', [weekStart]);
    if (existing) {
      if (existing.status === 'draft') {
        await pool.query(
          'UPDATE weekly_lineup_polls SET scheduled_open_at=?, scheduled_close_at=? WHERE id=?',
          [...windowParams(weekStart), existing.id]
        );
      }
      continue;
    }

    await pool.query(
      `INSERT IGNORE INTO weekly_lineup_polls (week_start, week_end, scheduled_open_at, scheduled_close_at, status)
       VALUES (?,?,?,?,'draft')`,
      [weekStart, weekEnd, ...windowParams(weekStart)]
    );
  }
}

/**
 * Abre una votación a mano (mientras no automaticemos la apertura). Exige que
 * cada posición tenga al menos un candidato.
 */
export async function openPoll(pollId) {
  const [[poll]] = await pool.query(
    "SELECT id, status, DATE_FORMAT(week_start,'%Y-%m-%d') AS week_start FROM weekly_lineup_polls WHERE id=?",
    [pollId]
  );
  if (!poll) return { ok: false, msg: 'Votación no encontrada' };
  if (poll.status !== 'draft') return { ok: false, msg: 'Solo se puede abrir una votación que esté en borrador' };

  const [rows] = await pool.query(
    'SELECT position, COUNT(*) AS total FROM weekly_lineup_candidates WHERE poll_id=? GROUP BY position',
    [pollId]
  );
  const counts = Object.fromEntries(rows.map((r) => [r.position, r.total]));
  const missing = POSITIONS.filter((position) => Number(counts[position] || 0) < 1);
  if (missing.length) {
    return { ok: false, msg: `Falta al menos un candidato en: ${missing.map((p) => POSITION_LABELS[p]).join(', ')}` };
  }

  // Se vota la semana ya jugada: no se puede abrir una que aún no ha terminado
  // (así no se abre por error la de la semana que viene).
  if (!isWeekPlayed(poll.week_start)) {
    return { ok: false, msg: `Esa semana aún no se ha jugado: se vota a partir del lunes ${formatShortDate(addDays(poll.week_start, 7))}` };
  }

  // Abrirla fuera de plazo haría que el cierre automático la cerrase enseguida.
  const { closesAt } = computeVotingWindow(poll.week_start);
  if (closesAt && closesAt.getTime() <= Date.now()) {
    return { ok: false, msg: 'El plazo de votación de esa semana ya ha terminado' };
  }

  await pool.query(
    "UPDATE weekly_lineup_polls SET status='open', opened_at=NOW(), scheduled_open_at=?, scheduled_close_at=? WHERE id=?",
    [...windowParams(poll.week_start), pollId]
  );
  // La votación ya está abierta: que falle un aviso no la deshace.
  const notified = await notifyNominees(pollId).catch((error) => {
    console.error('[weekly lineup nominees]', error?.message || error);
    return 0;
  });
  // Aviso a toda la comunidad, en segundo plano (son muchos y no debe frenar al admin).
  notifyVotingOpen(pollId)
    .then((sent) => console.log(`[weekly lineup open] poll ${pollId}: ${sent} avisos`))
    .catch((error) => console.error('[weekly lineup open]', error?.message || error));
  return { ok: true, notified, community: true };
}

/**
 * Avisa a todos los que tienen las notificaciones activadas de que ya se puede
 * votar El 8; al pulsar el aviso se abre la votación. Uno por jugador y
 * votación (dedupe), así que repetirlo solo llega a quien no lo tenía.
 */
export async function notifyVotingOpen(pollId, { db = pool, notify = createSocialNotification, concurrency = 8 } = {}) {
  const [rows] = await db.query(
    `SELECT DISTINCT user_id FROM (
       SELECT user_id FROM push_tokens WHERE is_active=1
       UNION SELECT id AS user_id FROM users WHERE push_token IS NOT NULL
     ) t WHERE user_id IS NOT NULL`
  );
  const userIds = rows.map((row) => Number(row.user_id)).filter(Boolean);
  let sent = 0;
  let next = 0;
  const worker = async () => {
    while (next < userIds.length) {
      const userId = userIds[next++];
      try {
        const ok = await notify(db, {
          userId,
          type: 'weekly_lineup_open',
          entityType: 'weekly_lineup_poll',
          entityId: pollId,
          title: '🗳️ ¡Ya puedes votar El 8 de la semana!',
          body: 'Elige a tu portero, defensas, medios y delanteros. La votación cierra el miércoles a las 19:00.',
          data: { screen: 'WeeklyLineupVote' },
          dedupeKey: `weekly-lineup-open:${pollId}:${userId}`,
        });
        if (ok) sent += 1;
      } catch (error) {
        console.error('[weekly lineup open user]', userId, error?.message || error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, userIds.length) }, worker));
  return sent;
}

/**
 * Avisa a cada nominado de que está en El 8 y de que puede pedir el voto en
 * Instagram. Un aviso por jugador y votación (dedupe), aunque se reabra.
 */
export async function notifyNominees(pollId, { db = pool, notify = createSocialNotification } = {}) {
  const [rows] = await db.query(
    'SELECT user_id, MIN(position) AS position FROM weekly_lineup_candidates WHERE poll_id=? GROUP BY user_id',
    [pollId]
  );
  let sent = 0;
  for (const row of rows) {
    const label = (POSITION_LABELS[row.position] || row.position).toLowerCase();
    try {
      const created = await notify(db, {
        userId: row.user_id,
        type: 'weekly_lineup_nominee',
        entityType: 'user',
        entityId: row.user_id,
        title: '⭐ ¡Estás nominado al 8 de la semana!',
        body: `Eres candidato a ${label}. Tienes listo un vídeo para pedir el voto en Instagram: la votación cierra el miércoles a las 19:00.`,
        data: { screen: 'WeeklyLineupNominee' },
        dedupeKey: `weekly-lineup-nominee:${pollId}:${row.user_id}`,
      });
      if (created) sent += 1;
    } catch (error) {
      console.error('[weekly lineup nominee notify]', row.user_id, error?.message || error);
    }
  }
  return sent;
}

/** Si el usuario es candidato en esa votación: su posición y su carta para pedir el voto. */
export async function getMyNomination(pollId, userId, { db = pool } = {}) {
  const [[row]] = await db.query(
    `SELECT c.id, c.position, u.name, u.nickname, u.avatar_url, u.primary_position, u.equipped_card_key
       FROM weekly_lineup_candidates c JOIN users u ON u.id = c.user_id
      WHERE c.poll_id=? AND c.user_id=? ORDER BY c.id LIMIT 1`,
    [pollId, userId]
  );
  if (!row) return null;
  let card = null;
  try {
    card = computeLineupCard(await getSeasonStats(db, userId), row.primary_position, row.position);
    // La carta especial que lleva puesta (firma, número de fundador, club…), como en su perfil.
    if (row.equipped_card_key) Object.assign(card, await equippedEditionExtras(db, userId, row.equipped_card_key).catch(() => ({})));
  } catch {
    card = null;
  }
  return {
    candidate_id: row.id,
    position: row.position,
    position_label: POSITION_LABELS[row.position] || row.position,
    name: row.name,
    nickname: row.nickname || null,
    avatar_url: row.avatar_url,
    equipped_card_key: row.equipped_card_key || null,
    card,
  };
}

/** Cierra las votaciones abiertas cuya hora de cierre ya ha pasado. */
export async function closeDuePolls() {
  await pool.query(
    "UPDATE weekly_lineup_polls SET status='closed', closed_at=NOW() WHERE status='open' AND scheduled_close_at IS NOT NULL AND scheduled_close_at<=UTC_TIMESTAMP()"
  );
}

let started = false;
let running = false;

export function startWeeklyLineupScheduler() {
  if (started) return;
  started = true;
  registerScheduler('weekly-lineup-scheduler', { maxAgeSeconds: 20 * 60 });
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await ensureUpcomingDraftPoll();
      await closeDuePolls();
      markSchedulerSuccess('weekly-lineup-scheduler');
    } catch (error) {
      markSchedulerFailure('weekly-lineup-scheduler', error);
      console.error('[weeklyLineupScheduler]', error?.message || error);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, 15 * 60 * 1000);
  timer.unref?.();
}

/** Candidatos de un poll agrupados por posición, con nombre de usuario, foto y votos. */
export async function getPollWithCandidates(pollId) {
  const [[poll]] = await pool.query('SELECT * FROM weekly_lineup_polls WHERE id=?', [pollId]);
  if (!poll) return null;

  const [rows] = await pool.query(
    `SELECT c.id, c.position, c.user_id, u.name, u.avatar_url, u.preferred_location, inferred_loc.location_slug AS inferred_location_slug,
            ${activePlusSql('u.id')} AS is_plus,
            (SELECT COUNT(*) FROM weekly_lineup_votes v WHERE v.candidate_id=c.id) AS votes
     FROM weekly_lineup_candidates c
     JOIN users u ON u.id = c.user_id
     ${INFERRED_LOCATION_JOIN_SQL}
     WHERE c.poll_id=?
     ORDER BY c.position, votes DESC, c.id ASC`,
    [pollId]
  );

  const candidates = {};
  for (const position of POSITIONS) candidates[position] = [];
  for (const row of rows) {
    candidates[row.position]?.push({
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      avatar_url: row.avatar_url,
      is_plus: Boolean(Number(row.is_plus)),
      location: resolveLocationLabel(row.preferred_location, row.inferred_location_slug),
      votes: Number(row.votes),
    });
  }

  return { poll, candidates };
}

/**
 * Añade a cada candidato (agrupados por posición) su carta del 8: la media de
 * su perfil en la posición en la que compite, sin atributos, y la carta
 * especial que lleve puesta con sus detalles (firma, número, club…).
 */
export async function attachLineupCards(byPosition, db = pool) {
  const list = Object.entries(byPosition || {}).flatMap(([position, items]) => (items || []).map((item) => ({ position, item })));
  if (!list.length) return byPosition;
  const userIds = [...new Set(list.map(({ item }) => item.user_id))];
  const [profiles] = await db.query('SELECT id, nickname, primary_position, equipped_card_key FROM users WHERE id IN (?)', [userIds]);
  const profileById = new Map(profiles.map((profile) => [Number(profile.id), profile]));
  const statsById = await getSeasonStatsForUsers(db, userIds);
  await Promise.all(list.map(async ({ position, item }) => {
    const profile = profileById.get(Number(item.user_id));
    item.nickname = profile?.nickname || null;
    try {
      const stats = statsById.get(item.user_id) || statsById.get(Number(item.user_id)) || await getSeasonStats(db, item.user_id);
      item.card = computeLineupCard(stats, profile?.primary_position, position);
    } catch {
      item.card = null;
      return;
    }
    item.equipped_card_key = profile?.equipped_card_key || null;
    if (item.equipped_card_key) {
      Object.assign(item.card, await equippedEditionExtras(db, item.user_id, item.equipped_card_key).catch(() => ({})));
    }
  }));
  return byPosition;
}

/** Alineación ganadora de un poll cerrado (top-N candidatos por posición según sus huecos). */
export async function getPollWinners(pollId) {
  const { candidates } = (await getPollWithCandidates(pollId)) || { candidates: {} };
  const winners = {};
  for (const position of POSITIONS) {
    winners[position] = (candidates[position] || [])
      .slice()
      .sort((a, b) => b.votes - a.votes)
      .slice(0, POSITION_SLOTS[position]);
  }

  await attachLineupCards(winners);
  return winners;
}

/**
 * Cuántas veces ha sido candidato al 8 (semanas ya publicadas) y cuántas ha
 * entrado en la alineación ganadora (semanas cerradas). Gana igual que en
 * getPollWinners: más votos y, si empatan, el candidato más antiguo.
 */
export async function getLineupRecord(db, userId) {
  const slotsCase = `CASE ranked.position ${POSITIONS.map((p) => `WHEN '${p}' THEN ${POSITION_SLOTS[p]}`).join(' ')} ELSE 0 END`;
  const [rows] = await db.query(
    `SELECT ranked.poll_id, MAX(ranked.status = 'closed' AND ranked.rn <= ${slotsCase}) AS won
     FROM (
       SELECT c.poll_id, c.user_id, c.position, p.status,
              ROW_NUMBER() OVER (
                PARTITION BY c.poll_id, c.position
                ORDER BY (SELECT COUNT(*) FROM weekly_lineup_votes v WHERE v.candidate_id = c.id) DESC, c.id ASC
              ) AS rn
       FROM weekly_lineup_candidates c
       JOIN weekly_lineup_polls p ON p.id = c.poll_id
       JOIN users u ON u.id = c.user_id
       WHERE p.status IN ('open', 'closed')
         AND c.poll_id IN (SELECT poll_id FROM weekly_lineup_candidates WHERE user_id = ?)
     ) ranked
     WHERE ranked.user_id = ?
     GROUP BY ranked.poll_id`,
    [userId, userId]
  );
  return {
    nominations: rows.length,
    wins: rows.filter((row) => Number(row.won)).length,
  };
}
