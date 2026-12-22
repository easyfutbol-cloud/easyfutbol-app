// Lee de la base de datos lo que necesita el Informe del jugador (Plus). El
// cálculo está en playerReportRules.js. Quien no es Plus solo recibe un dato
// suyo de muestra: el resto no sale del servidor.
import { pool } from '../config/db.js';
import { partsInMadrid } from '../utils/madridDateTime.js';
import { visibleStatsFor } from './headToHeadService.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';
import { MIN_PEER_MATCHES, buildPlayerReport, buildReportSummary, buildTeaser, countLinks, matchHighlight, plusTenure, readMatches, savedResult, savesInContext } from './playerReportRules.js';
import { MATCH_LOCATION_ID_SQL, getUserSedeSlug } from './rankingScope.js';
import { createSocialNotification } from './socialService.js';
import { activePlusSql } from './subscriptionService.js';

const PLAYED = "m.starts_at<UTC_TIMESTAMP() AND COALESCE(m.status,'')<>'cancelled'";
/**
 * Avisos al móvil del paquete Plus: informe mensual, dato en el aviso del
 * resultado y subida de nivel de la carta. Apagados salvo PLUS_NOTICES=1 en el
 * .env; el informe y la carta funcionan igual.
 */
export const plusNoticesOn = () => process.env.PLUS_NOTICES === '1';

const MAX_LINKS = 3;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export async function isPlusUser(db, userId) {
  const [[row]] = await db.query(`SELECT ${activePlusSql('u.id')} AS on_plus FROM users u WHERE u.id=?`, [userId]);
  return Boolean(Number(row?.on_plus));
}

async function loadMatches(db, userId) {
  const [rows] = await db.query(
    `SELECT mps.match_id, m.title, m.starts_at, m.duration_min, f.name AS field_name, mps.result, mps.goals, mps.assists, mps.saves,
            CAST(mps.is_mvp AS UNSIGNED) AS is_mvp, t.team
     FROM match_player_stats mps
     JOIN matches m ON m.id=mps.match_id
     LEFT JOIN fields f ON f.id=m.field_id
     LEFT JOIN (
       SELECT i.match_id, CASE WHEN MIN(i.ticket_type)=MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
       FROM inscriptions i
       WHERE COALESCE(i.assigned_user_id,i.user_id)=? AND i.status IN ('confirmed','paid','active')
       GROUP BY i.match_id
     ) t ON t.match_id=mps.match_id
     WHERE mps.user_id=? AND ${PLAYED}
     ORDER BY m.starts_at DESC, m.id DESC`,
    [userId, userId]
  );
  return rows.map((row) => ({ ...row, match_id: Number(row.match_id) }));
}

async function loadEvents(db, matchIds) {
  if (!matchIds.length) return { goals: [], saves: [] };
  const [rows] = await db.query(
    "SELECT id, match_id, type, minute, occurred_at, user_id, guest_player_name, assist_user_id, team_color FROM match_live_events WHERE type IN ('goal','save') AND match_id IN (?)",
    [matchIds]
  );
  return { goals: rows.filter((row) => row.type === 'goal'), saves: rows.filter((row) => row.type === 'save') };
}

/** Equipo de cada jugador en esos partidos ("partido:jugador" → color), para reconocer goles en propia puerta. */
async function loadTeams(db, matchIds) {
  if (!matchIds.length) return new Map();
  const [rows] = await db.query(
    `SELECT match_id, COALESCE(assigned_user_id,user_id) AS user_id, MIN(ticket_type) AS team FROM inscriptions
     WHERE status IN ('confirmed','paid','active') AND match_id IN (?)
     GROUP BY match_id, COALESCE(assigned_user_id,user_id) HAVING MIN(ticket_type)=MAX(ticket_type)`,
    [matchIds]
  );
  return new Map(rows.map((row) => [`${Number(row.match_id)}:${Number(row.user_id)}`, row.team]));
}

/** Media por partido de quienes juegan en su misma posición y sede (sin él). null si no ha elegido posición. */
async function loadPeers(db, userId) {
  const [[user]] = await db.query('SELECT primary_position FROM users WHERE id=?', [userId]);
  if (!user?.primary_position) return null;
  const sede = (await getUserSedeSlug(db, userId)) === 'asturias' ? 2 : 1;
  const [[row]] = await db.query(
    `SELECT COUNT(*) AS players, AVG(t.goals) AS goals, AVG(t.assists) AS assists, AVG(t.saves) AS saves
     FROM (
       SELECT mps.user_id, AVG(mps.goals) AS goals, AVG(mps.assists) AS assists, AVG(mps.saves) AS saves
       FROM match_player_stats mps JOIN matches m ON m.id=mps.match_id JOIN users u ON u.id=mps.user_id
       WHERE ${PLAYED} AND ${MATCH_LOCATION_ID_SQL}=? AND u.primary_position=? AND u.id<>?
       GROUP BY mps.user_id HAVING COUNT(*)>=?
     ) t`,
    [sede, user.primary_position, userId, MIN_PEER_MATCHES]
  );
  return { ...row, position: user.primary_position };
}

/** Los que mejor se entienden con él, respetando bloqueos y lo que cada uno enseña de sus goles y asistencias. */
async function visiblePeople(db, userId, links, stats = ['goals', 'assists']) {
  if (!links.length) return [];
  const [people] = await db.query(
    `SELECT u.id, u.name, u.nickname, u.avatar_url FROM users u WHERE u.id IN (?)
       AND NOT EXISTS(SELECT 1 FROM user_blocks ub WHERE (ub.blocker_id=? AND ub.blocked_id=u.id) OR (ub.blocker_id=u.id AND ub.blocked_id=?))`,
    [links.map((link) => link.user_id), userId, userId]
  );
  const byId = new Map(people.map((person) => [Number(person.id), person]));
  const out = [];
  for (const link of links) {
    const person = byId.get(link.user_id);
    if (!person) continue;
    const show = await visibleStatsFor(db, userId, link.user_id);
    if (!stats.every((stat) => show[stat])) continue;
    out.push({ ...link, name: person.name, nickname: person.nickname, avatar_url: person.avatar_url });
    if (out.length === MAX_LINKS) break;
  }
  return out;
}

export async function getPlayerReport(db, userId) {
  const matches = await loadMatches(db, userId);
  const { goals, saves } = await loadEvents(db, matches.map((match) => match.match_id));
  const [plus, peers, teamIds, [[user]]] = await Promise.all([
    isPlusUser(db, userId), loadPeers(db, userId),
    loadTeams(db, matches.filter((match) => Number(match.saves) > 0).map((match) => match.match_id)),
    db.query('SELECT primary_position FROM users WHERE id=?', [userId]),
  ]);
  const report = buildPlayerReport({ userId, matches, goals, peers, saves, teamIds, position: user?.primary_position });
  const links = countLinks(goals, userId);
  if (!plus) return { locked: true, teaser: buildTeaser(report, links) };
  // Quién le marca más: solo jugadores que enseñan sus goles.
  if (report.keeper?.scorers) report.keeper.scorers = await visiblePeople(db, userId, report.keeper.scorers, ['goals']);
  return { locked: false, ...report, links: await visiblePeople(db, userId, links) };
}

/** Tarjeta de Inicio. Para un Plus basta con sus partidos: no lee los goles de cada uno. */
export async function getReportSummary(db, userId) {
  if (!(await isPlusUser(db, userId))) return getPlayerReport(db, userId);
  const [matches, [[user]]] = await Promise.all([loadMatches(db, userId), db.query('SELECT primary_position FROM users WHERE id=?', [userId])]);
  return { locked: false, summary: buildReportSummary({ matches, position: user?.primary_position }) };
}

/** El dato de un partido. { locked } si no es Plus: sabe que hay algo, no qué. */
export async function getMatchHighlight(db, { matchId, userId }) {
  const matches = await loadMatches(db, userId);
  const index = matches.findIndex((match) => match.match_id === Number(matchId));
  if (index < 0) return null;
  const match = matches[index];
  const { goals, saves } = await loadEvents(db, [match.match_id]);
  const read = readMatches([match], goals, Number(userId)).get(match.match_id);
  const kept = savedResult(read, savesInContext(match, read, saves, Number(userId)));
  const highlight = matchHighlight({ match, read, kept, previous: matches.slice(index + 1) });
  if (!highlight) return null;
  return (await isPlusUser(db, userId)) ? { locked: false, ...highlight } : { locked: true };
}

// ---------- socio ----------

/** Todos los periodos Plus de un jugador, de las dos tablas (también los regalados). */
export async function plusPeriods(db, userId) {
  const [rows] = await db.query(
    `SELECT COALESCE(us.started_at, us.created_at) AS start,
            CASE WHEN us.status IN ('active','trialing') THEN us.current_period_end
                 ELSE COALESCE(LEAST(us.ended_at, us.current_period_end), us.ended_at, us.current_period_end, us.updated_at) END AS end
     FROM user_subscriptions us JOIN subscription_plans sp ON sp.id=us.plan_id AND sp.code IN ('plus','pro')
     WHERE us.user_id=?
     UNION ALL
     SELECT created_at, COALESCE(current_period_end, IF(status IN ('active','trialing'), NULL, updated_at))
     FROM user_plus_subscriptions WHERE user_id=?`,
    [userId, userId]
  );
  return rows;
}

export const getPlusTenure = async (db, userId, now = new Date()) => plusTenure(await plusPeriods(db, userId), now);

/** Lo que enseña la pantalla de socio además del informe. */
export async function getPlusMember(db, userId, now = new Date()) {
  if (!(await isPlusUser(db, userId))) return null;
  const periods = await plusPeriods(db, userId);
  const starts = periods.map((p) => new Date(p.start).getTime()).filter(Number.isFinite);
  const [[grants]] = await db.query('SELECT COALESCE(SUM(easypass_amount),0) AS total FROM subscription_monthly_grants WHERE user_id=?', [userId]);
  const [[saved]] = await db.query("SELECT COALESCE(SUM(plus_discount_cents),0) AS cents FROM revenue_events WHERE user_id=? AND kind='easypass_pack' AND status='paid'", [userId]);
  return {
    since: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
    ...plusTenure(periods, now),
    easypass_received: Number(grants.total),
    saved_cents: Number(saved.cents),
  };
}

// ---------- informe mensual ----------

const REPORT_HOUR = 10;
const REPORT_LAST_DAY = 3;

/** Mes cuyo informe toca avisar ahora ('2026-12'), o null. Del día 1 a las 10:00 al 3, por si el servidor estaba caído. */
export function reportMonthDue(now = new Date()) {
  const p = partsInMadrid(now);
  const day = Number(p.day); const hour = Number(p.hour);
  if (day > REPORT_LAST_DAY || hour < REPORT_HOUR || hour >= 22) return null;
  const year = Number(p.year); const month = Number(p.month);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

/** Avisa a los Plus que jugaron ese mes. Una vez por jugador y mes (dedupeKey). */
export async function sendMonthlyReports({ db = pool, now = new Date() } = {}) {
  const month = reportMonthDue(now);
  if (!month) return { month: null, sent: 0 };
  const [rows] = await db.query(
    `SELECT mps.user_id, m.starts_at FROM match_player_stats mps JOIN matches m ON m.id=mps.match_id JOIN users u ON u.id=mps.user_id
     WHERE ${PLAYED} AND m.starts_at>=? AND ${activePlusSql('u.id')}`,
    [new Date(now.getTime() - 36 * 24 * 60 * 60 * 1000)]
  );
  const players = new Set(rows.filter((row) => { const p = partsInMadrid(row.starts_at); return `${p.year}-${p.month}` === month; }).map((row) => Number(row.user_id)));
  let sent = 0;
  for (const userId of players) {
    const ok = await createSocialNotification(db, {
      // Mismo tipo que las cartas: añadir uno obligaría a migrar la tabla.
      userId, type: 'weekly_card', entityType: 'user', entityId: userId,
      title: `📊 Tu informe de ${MONTHS[Number(month.slice(5)) - 1]}`,
      body: 'Ya puedes ver cuánto pesaste en tus partidos, con quién te entiendes mejor y cómo vas de forma. Solo para socios Plus.',
      data: { screen: 'PlusReport', month },
      dedupeKey: `plus-report:${month}:${userId}`,
    }).catch((error) => { console.error('[plus report notify]', error?.message || error); return false; });
    if (ok) sent += 1;
  }
  return { month, sent };
}

const SCHEDULER = 'plus-report';
let started = false;
let running = false;
export function startPlusReportScheduler() {
  if (started || !plusNoticesOn()) return;
  started = true;
  registerScheduler(SCHEDULER, { maxAgeSeconds: 40 * 60 });
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { month, sent } = await sendMonthlyReports();
      if (sent) console.log(`[plusReport] ${month}: ${sent} avisos`);
      markSchedulerSuccess(SCHEDULER);
    } catch (error) {
      markSchedulerFailure(SCHEDULER, error);
      console.error('[plusReportScheduler]', error?.message || error);
    } finally {
      running = false;
    }
  };
  tick();
  setInterval(tick, 15 * 60 * 1000).unref?.();
}
