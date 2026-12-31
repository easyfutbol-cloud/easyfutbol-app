// Cartas semanales: reparto automático, álbum y diseño puesto.
// Las reglas puras están en weeklyCardRules.js.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../config/db.js';
import { createSocialNotification } from './socialService.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';
import { computePlayerCard } from './playerCardService.js';
import { getSeasonStatsForUsers } from './profileShareService.js';
import { CARD_SEASON_START, getSnapshotStats } from './cardSeasonService.js';
import { concededInMatch, getDefenseIndex } from './defenseService.js';
import { getHallOfFameCardStats, getHallOfFameTotals, listHallOfFameMembers } from './hallOfFameService.js';
import { activePlusSql } from './subscriptionService.js';
import { getCardSignature, withPlusPaint } from './plusLookService.js';
import { getPlusTenure, plusNoticesOn } from './playerReportService.js';
import { weekKey, shiftWeek } from './engagementRules.js';
import { madridWallTimeToUtc, partsInMadrid, toMysqlUtc } from '../utils/madridDateTime.js';
import {
  ASTURIAS_FOUNDING_MATCHES, CARD_TITLES, CLUB_CARD_KEYS, clubCardsDue, CHALLENGES, FIRST_WEEK_2027, FOUNDERS_FROM, FOUNDERS_KEY, FOUNDERS_SLOT, FOUNDERS_TO, HOF_KEYS, HOF_SEASONS, hofSeason, nextHofNumber, sameHof, NICARAGUA_KEY, NICARAGUA_SLOT, PLUS_KEY, PLUS_SLOT, plusCardChanges, WELCOME_PLAYED_FROM, WELCOME_WEEK, addDays, weeksToGrant, cardForWeek, evaluateWeek, hasEventCover,
  isKnownCardKey, positionForWeek, sedeForWeek, sedeOf,
} from './weeklyCardRules.js';

const SCHEDULER = 'weekly-cards-scheduler';
const RUN_EVERY_MS = 30 * 60 * 1000;
/** Sábado desde las 10:00 (Madrid): aviso a quien le falta 1 partido. */
const REMIND_WEEKDAY = 6;
const REMIND_HOUR = 10;

const utcRange = (weekStart) => [
  toMysqlUtc(madridWallTimeToUtc(weekStart, '00:00')),
  toMysqlUtc(madridWallTimeToUtc(addDays(weekStart, 7), '00:00')),
];

const PLAYED = `COALESCE(m.status, '') <> 'cancelled' AND m.starts_at < ?`;
const LOCATION = `COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END)`;

/** Partidos jugados esa semana (con estadísticas), por jugador. */
async function loadWeekMatches(db, weekStart, userIds = null, now = new Date()) {
  const [from, to] = utcRange(weekStart);
  const params = [from, to, toMysqlUtc(now)];
  let only = '';
  if (userIds) {
    if (!userIds.length) return new Map();
    only = 'AND mps.user_id IN (?)';
    params.push(userIds);
  }
  const [rows] = await db.query(
    `SELECT mps.user_id, mps.match_id, m.starts_at, ${LOCATION} AS location_id,
            mps.goals, mps.assists, mps.saves, mps.result
     FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE m.starts_at >= ? AND m.starts_at < ? AND ${PLAYED} ${only}`,
    params
  );
  const defense = rows.length ? await getDefenseIndex(db) : null;
  const byUser = new Map();
  for (const row of rows) {
    const userId = Number(row.user_id);
    const list = byUser.get(userId) || [];
    list.push({ ...row, conceded: concededInMatch(defense, userId, row.match_id) });
    byUser.set(userId, list);
  }
  return byUser;
}

async function loadUsers(db, userIds) {
  if (!userIds.length) return new Map();
  const [rows] = await db.query(
    `SELECT id, primary_position, card_position_prev,
            DATE_FORMAT(card_position_week, '%Y-%m-%d') AS card_position_week
     FROM users WHERE id IN (?)`,
    [userIds]
  );
  return new Map(rows.map((row) => [Number(row.id), row]));
}

const weekPosition = (user, weekStart) => positionForWeek({
  position: user?.primary_position || null,
  previous: user?.card_position_prev || null,
  changedWeek: user?.card_position_week || null,
}, weekStart);

async function notifyEarned(db, userId, key, weekStart) {
  const title = CARD_TITLES[key] || 'de esta semana';
  const welcome = weekStart === WELCOME_WEEK;
  await createSocialNotification(db, {
    userId,
    type: 'weekly_card',
    entityType: 'user',
    entityId: userId,
    title: welcome ? '🃏 Tu primera carta: Fin de año 2026' : `🃏 ¡Carta conseguida: ${title}!`,
    body: welcome
      ? 'Gracias por jugar este año. Empieza tu álbum de cartas 2027 y estrena su portada.'
      : hasEventCover(key)
        ? `Ya tienes la carta «${title}» en tu álbum y su portada para tu perfil.`
        : `Ya tienes la carta «${title}» en tu álbum. Puedes ponértela en tu perfil.`,
    data: { screen: 'WeeklyCardsAlbum', card_key: key },
    dedupeKey: `weekly-card:${userId}:${weekStart}`,
  });
}

/**
 * Da la carta de una semana a quien ya la ha ganado y aún no la tiene.
 * Devuelve cuántas se han dado.
 */
export async function grantWeek(weekStart, { db = pool, notify = true, now = new Date() } = {}) {
  if (!cardForWeek(weekStart)) return 0;
  const byUser = await loadWeekMatches(db, weekStart, null, now);
  let candidates = [...byUser.keys()];
  let playedIn2026 = new Set();
  if (weekStart === WELCOME_WEEK) {
    const [, to] = utcRange(weekStart);
    const [rows] = await db.query(
      `SELECT DISTINCT mps.user_id FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
       WHERE m.starts_at >= ? AND m.starts_at < ? AND ${PLAYED}`,
      [WELCOME_PLAYED_FROM, to, toMysqlUtc(now)]
    );
    playedIn2026 = new Set(rows.map((row) => Number(row.user_id)));
    candidates = [...new Set([...candidates, ...playedIn2026])];
  }
  if (!candidates.length) return 0;

  const [owned] = await db.query(
    'SELECT user_id FROM user_weekly_cards WHERE week_start = ? AND user_id IN (?)',
    [weekStart, candidates]
  );
  const have = new Set(owned.map((row) => Number(row.user_id)));
  const pending = candidates.filter((id) => !have.has(id));
  if (!pending.length) return 0;

  const users = await loadUsers(db, pending);
  const winners = [];
  for (const userId of pending) {
    const matches = byUser.get(userId) || [];
    const sede = matches.length ? sedeForWeek(matches) : null;
    const card = cardForWeek(weekStart, sede || 'valladolid');
    const result = evaluateWeek({
      card, matches, position: weekPosition(users.get(userId), weekStart), playedIn2026: playedIn2026.has(userId),
    });
    if (result.earned) winners.push({ userId, card, sede, via: result.via });
  }
  if (!winners.length) return 0;

  // Las cartas de 2027 llevan la media de 2027; la de Fin de año, la de 2026.
  const stats = await getSeasonStatsForUsers(db, winners.map((w) => w.userId), weekStart >= FIRST_WEEK_2027 ? CARD_SEASON_START : null);
  let granted = 0;
  for (const { userId, card, sede, via } of winners) {
    const season = stats.get(userId);
    if (!season) continue;
    const snapshot = computePlayerCard(season, users.get(userId)?.primary_position || null);
    const [insert] = await db.query(
      `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
       VALUES (?, ?, ?, ?, ?, CAST(? AS JSON))`,
      [userId, weekStart, card.key, sede, via, JSON.stringify(snapshot)]
    );
    if (!insert.affectedRows) continue;
    granted += 1;
    if (notify) {
      await notifyEarned(db, userId, card.key, weekStart)
        .catch((error) => console.error('[weekly card notify]', error?.message || error));
    }
  }
  return granted;
}

/**
 * Founders: lista de fundadores con su número (orden de su primer partido
 * fundador). Con apply, les da la carta (una vez) y les avisa. El número no
 * cambia entre ejecuciones porque esos partidos ya están jugados.
 */
export async function grantFounders({ db = pool, apply = false, notify = true, now = new Date() } = {}) {
  const at = toMysqlUtc(now);
  const [asturias] = await db.query(
    `SELECT m.id FROM matches m WHERE ${LOCATION} = 2 AND ${PLAYED} ORDER BY m.starts_at, m.id LIMIT ?`,
    [at, ASTURIAS_FOUNDING_MATCHES]
  );
  const asturiasIds = asturias.map((row) => Number(row.id));
  const [rows] = await db.query(
    `SELECT mps.user_id, u.name, u.primary_position, m.id AS match_id, m.starts_at, ${LOCATION} AS location_id
     FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id JOIN users u ON u.id = mps.user_id
     WHERE ${PLAYED} AND ((m.starts_at >= ? AND m.starts_at < ?) ${asturiasIds.length ? 'OR m.id IN (?)' : ''})
     ORDER BY m.starts_at, m.id, mps.user_id`,
    [at, FOUNDERS_FROM, FOUNDERS_TO, ...(asturiasIds.length ? [asturiasIds] : [])]
  );
  const founders = [];
  const seen = new Set();
  for (const row of rows) {
    const userId = Number(row.user_id);
    if (seen.has(userId)) continue;
    seen.add(userId);
    founders.push({
      user_id: userId, name: row.name, position: row.primary_position || null, founder_no: founders.length + 1,
      first_match_id: Number(row.match_id), first_match_at: row.starts_at, sede: sedeOf(row.location_id),
    });
  }
  const result = { asturias_match_ids: asturiasIds, founders, granted: 0, skipped: [] };
  if (!apply || !founders.length) return result;

  const stats = await getSeasonStatsForUsers(db, founders.map((f) => f.user_id));
  for (const founder of founders) {
    const season = stats.get(founder.user_id);
    if (!season) { result.skipped.push(founder.user_id); continue; }
    const snapshot = { ...computePlayerCard(season, founder.position), founder_no: founder.founder_no, founders_total: founders.length };
    const [insert] = await db.query(
      `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
       VALUES (?, ?, ?, ?, 'founders', CAST(? AS JSON))`,
      [founder.user_id, FOUNDERS_SLOT, FOUNDERS_KEY, founder.sede, JSON.stringify(snapshot)]
    );
    if (!insert.affectedRows) continue;
    result.granted += 1;
    if (notify) {
      await createSocialNotification(db, {
        userId: founder.user_id,
        type: 'weekly_card',
        entityType: 'user',
        entityId: founder.user_id,
        title: `🧡 Eres Founder Nº ${founder.founder_no}`,
        body: 'Estuviste desde el principio. Tu carta de edición especial Founders ya está en tu álbum: póntela en el perfil.',
        data: { screen: 'WeeklyCardsAlbum', card_key: FOUNDERS_KEY },
        dedupeKey: `weekly-card:${founder.user_id}:${FOUNDERS_SLOT}`,
      }).catch((error) => console.error('[founders notify]', error?.message || error));
    }
  }
  return result;
}

/**
 * Founders a mano para un jugador que no entra por la regla (decisión del admin).
 * Si ya estaba en la lista usa su número; si no, recibe el siguiente libre y el
 * total de todas las cartas Founders se actualiza para que cuadre el «Nº x/total».
 */
export async function grantFounderTo(userId, { db = pool, apply = false, notify = true, now = new Date() } = {}) {
  userId = Number(userId);
  const [[user]] = await db.query('SELECT id, name, primary_position FROM users WHERE id = ?', [userId]);
  if (!user) return { status: 'no_user', user_id: userId };
  const [[owned]] = await db.query(
    `SELECT JSON_EXTRACT(card_json, '$.founder_no') AS founder_no FROM user_weekly_cards
     WHERE user_id = ? AND week_start = ? AND card_key = ?`,
    [userId, FOUNDERS_SLOT, FOUNDERS_KEY]
  );
  if (owned) return { status: 'already', user_id: userId, name: user.name, founder_no: Number(owned.founder_no) };

  const listed = (await grantFounders({ db, apply: false, now })).founders.find((f) => f.user_id === userId);
  const [[agg]] = await db.query(
    `SELECT COUNT(*) AS total, COALESCE(MAX(CAST(JSON_EXTRACT(card_json, '$.founder_no') AS UNSIGNED)), 0) AS max_no
     FROM user_weekly_cards WHERE week_start = ? AND card_key = ?`,
    [FOUNDERS_SLOT, FOUNDERS_KEY]
  );
  const founderNo = listed?.founder_no || Number(agg.max_no) + 1;
  const total = Math.max(Number(agg.total) + 1, founderNo);
  const [[first]] = await db.query(
    `SELECT ${LOCATION} AS location_id FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.user_id = ? AND ${PLAYED} ORDER BY m.starts_at, m.id LIMIT 1`,
    [userId, toMysqlUtc(now)]
  );
  const sede = listed?.sede || sedeOf(first?.location_id ?? 1);
  const result = { status: 'preview', user_id: userId, name: user.name, founder_no: founderNo, founders_total: total, sede, in_rule: Boolean(listed) };
  if (!apply) return result;

  const season = (await getSeasonStatsForUsers(db, [userId])).get(userId);
  if (!season) return { ...result, status: 'no_stats' };
  const snapshot = { ...computePlayerCard(season, user.primary_position || null), founder_no: founderNo, founders_total: total };
  const [insert] = await db.query(
    `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
     VALUES (?, ?, ?, ?, 'founders', CAST(? AS JSON))`,
    [userId, FOUNDERS_SLOT, FOUNDERS_KEY, sede, JSON.stringify(snapshot)]
  );
  if (!insert.affectedRows) return { ...result, status: 'already' };
  await db.query(
    `UPDATE user_weekly_cards SET card_json = JSON_SET(card_json, '$.founders_total', ?)
     WHERE week_start = ? AND card_key = ?`,
    [total, FOUNDERS_SLOT, FOUNDERS_KEY]
  );
  if (notify) {
    await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: `🧡 Eres Founder Nº ${founderNo}`,
      body: 'Estuviste desde el principio. Tu carta de edición especial Founders ya está en tu álbum: póntela en el perfil.',
      data: { screen: 'WeeklyCardsAlbum', card_key: FOUNDERS_KEY },
      dedupeKey: `weekly-card:${userId}:${FOUNDERS_SLOT}`,
    }).catch((error) => console.error('[founders notify]', error?.message || error));
  }
  return { ...result, status: 'granted' };
}

/** Sede (la de su último partido) y carta de hoy de un jugador, para guardar una edición especial. null si no ha jugado. */
async function editionCardBase(db, user) {
  const userId = Number(user.id);
  const [[last]] = await db.query(
    `SELECT ${LOCATION} AS location_id FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.user_id = ? AND ${PLAYED} ORDER BY m.starts_at DESC, m.id DESC LIMIT 1`,
    [userId, toMysqlUtc(new Date())]
  );
  const season = await getSnapshotStats(db, userId);
  if (!season) return null;
  return { sede: sedeOf(last?.location_id ?? 1), card: computePlayerCard(season, user.primary_position || null) };
}

/** La firma que ya nos mandó: la de otra de sus cartas o la última guardada (por si perdió la carta). */
async function savedHofSignature(db, userId) {
  const [[row]] = await db.query(
    `SELECT JSON_UNQUOTE(JSON_EXTRACT(card_json, '$.hof.signature_url')) AS url FROM user_weekly_cards
      WHERE user_id = ? AND card_key IN (?) AND JSON_TYPE(JSON_EXTRACT(card_json, '$.hof.signature_url')) = 'STRING' ORDER BY week_start DESC LIMIT 1`,
    [userId, [...HOF_KEYS]]
  );
  if (row?.url) return row.url;
  const files = await fs.readdir(path.resolve('uploads', 'hall-of-fame')).catch(() => []);
  const last = files.filter((f) => f.startsWith(`firma-${userId}-`) && f.endsWith('.png')).sort().pop();
  return last ? `/uploads/hall-of-fame/${last}` : null;
}

/**
 * Hall of Fame: carta de edición especial para un jugador con récord (lo
 * lanza el admin con el script hof:grant). Guarda sus totales y los récords
 * que tiene hoy (generales y de su sede), el número de entrada en el Hall of
 * Fame y la firma (ruta /uploads/... o URL), que puede llegar después: sin
 * firma la carta lleva su nombre en letra manuscrita.
 * Si ya la tiene y se pasa signatureUrl, solo cambia la firma.
 */
export async function grantHallOfFameTo(userId, { year = 2026, signatureUrl = null, db = pool, apply = false, notify = true, freshStats = true } = {}) {
  const { key, slot, auto } = hofSeason(year);
  userId = Number(userId);
  const [[user]] = await db.query('SELECT id, name, nickname, primary_position FROM users WHERE id = ?', [userId]);
  if (!user) return { status: 'no_user', user_id: userId };
  // Con firma vale cualquier carta Hall of Fame que tenga (la firma es la misma en todas)
  const [[owned]] = await db.query(
    `SELECT card_json FROM user_weekly_cards WHERE user_id = ? AND card_key IN (?) ORDER BY week_start LIMIT 1`,
    [userId, signatureUrl ? [...HOF_KEYS] : [key]]
  );
  if (owned) {
    const card = typeof owned.card_json === 'string' ? JSON.parse(owned.card_json) : owned.card_json;
    const result = { status: 'already', user_id: userId, name: user.name, hof: card?.hof || null };
    if (!signatureUrl) return result;
    if (!apply) return { ...result, status: 'preview_signature', signature_url: signatureUrl };
    await db.query(
      `UPDATE user_weekly_cards SET card_json = JSON_SET(card_json, '$.hof.signature_url', ?)
       WHERE user_id = ? AND card_key IN (?)`,
      [signatureUrl, userId, [...HOF_KEYS]]
    );
    return { ...result, status: 'signature_updated', signature_url: signatureUrl };
  }

  const stats = await getHallOfFameCardStats(userId, { year, db, fresh: freshStats });
  if (!stats) return { status: 'no_stats', user_id: userId, name: user.name };
  // El primer número libre: en 2027 la carta rota y los números se reutilizan.
  const [taken] = await db.query(
    `SELECT CAST(JSON_EXTRACT(card_json, '$.hof.no') AS UNSIGNED) AS no FROM user_weekly_cards WHERE week_start = ? AND card_key = ?`,
    [slot, key]
  );
  const no = nextHofNumber(taken.map((row) => Number(row.no)), auto);
  const signature = signatureUrl || await savedHofSignature(db, userId);
  const hof = { no, season: year, records: stats.records, totals: stats.totals, signature_url: signature };
  const base = await editionCardBase(db, user);
  if (!base) return { status: 'no_stats', user_id: userId, name: user.name };
  const { sede } = base;
  const snapshot = { ...base.card, hof };
  // card: la carta tal cual se guardará (para la vista previa con --json)
  const result = { status: 'preview', user_id: userId, name: user.name, nickname: user.nickname || null, sede, hof, card: snapshot };
  if (!apply) return result;
  // Sin firma también se da: la carta lleva su nombre en letra manuscrita hasta
  // que nos mande la firma (el mismo comando con --signature se la pone luego).
  const [insert] = await db.query(
    `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
     VALUES (?, ?, ?, ?, 'hall_of_fame', CAST(? AS JSON))`,
    [userId, slot, key, sede, JSON.stringify(snapshot)]
  );
  if (!insert.affectedRows) return { ...result, status: 'already' };
  if (notify) {
    await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: auto ? `🏆 Entras en el Hall of Fame ${year}` : '🏆 Entras en el Hall of Fame',
      body: auto
        ? `Tienes un récord de ${year} y la carta Hall of Fame ya está en tu álbum. Es tuya mientras nadie te supere: ¡defiéndela!`
        : signature
        ? 'Tu carta firmada de edición especial Hall of Fame ya está en tu álbum: póntela en el perfil.'
        : 'Tu carta de edición especial Hall of Fame ya está en tu álbum. Mándanos tu firma y la ponemos en tu carta.',
      data: { screen: 'WeeklyCardsAlbum', card_key: key },
      // Un solo aviso por temporada, aunque la pierda y la recupere
      dedupeKey: `weekly-card:${userId}:${slot}`,
    }).catch((error) => console.error('[hall of fame notify]', error?.message || error));
  }
  return { ...result, status: 'granted' };
}

/**
 * Nicaragua: carta de edición especial de grupo para un jugador (la lanza el
 * admin con nicaragua:grant). Sin apply solo dice qué pasaría, con sus partidos
 * y el primero que jugó, para comprobar que es la persona correcta.
 */
export async function grantNicaraguaTo(userId, { db = pool, apply = false, notify = true } = {}) {
  userId = Number(userId);
  const [[user]] = await db.query('SELECT id, name, primary_position FROM users WHERE id = ?', [userId]);
  if (!user) return { status: 'no_user', user_id: userId };
  const [[owned]] = await db.query('SELECT id FROM user_weekly_cards WHERE user_id = ? AND card_key = ?', [userId, NICARAGUA_KEY]);
  if (owned) return { status: 'already', user_id: userId, name: user.name };
  const base = await editionCardBase(db, user);
  if (!base) return { status: 'no_stats', user_id: userId, name: user.name };
  const [[played]] = await db.query(
    `SELECT COUNT(DISTINCT m.id) AS matches, DATE_FORMAT(MIN(m.starts_at), '%Y-%m-%d') AS first_match
     FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id WHERE mps.user_id = ? AND ${PLAYED}`,
    [userId, toMysqlUtc(new Date())]
  );
  const result = { status: 'preview', user_id: userId, name: user.name, sede: base.sede, matches: Number(played.matches), first_match: played.first_match };
  if (!apply) return result;
  const [insert] = await db.query(
    `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
     VALUES (?, ?, ?, ?, 'nicaragua', CAST(? AS JSON))`,
    [userId, NICARAGUA_SLOT, NICARAGUA_KEY, base.sede, JSON.stringify(base.card)]
  );
  if (!insert.affectedRows) return { ...result, status: 'already' };
  if (notify) {
    await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: '🌋 Nicaragua, tierra de lagos y volcanes',
      body: 'Tu grupo ya tiene carta propia en EasyFutbol. Está en tu álbum, con su portada: póntela en el perfil.',
      data: { screen: 'WeeklyCardsAlbum', card_key: NICARAGUA_KEY },
      dedupeKey: `weekly-card:${userId}:${NICARAGUA_SLOT}`,
    }).catch((error) => console.error('[nicaragua notify]', error?.message || error));
  }
  return { ...result, status: 'granted' };
}

/** Quita la carta Nicaragua a quien se le dio por error (y se la desequipa). Sin aviso. */
export async function revokeNicaraguaFrom(userId, { db = pool, apply = false } = {}) {
  userId = Number(userId);
  const [[owned]] = await db.query(
    'SELECT u.name FROM user_weekly_cards c JOIN users u ON u.id = c.user_id WHERE c.user_id = ? AND c.card_key = ?',
    [userId, NICARAGUA_KEY]
  );
  if (!owned) return { status: 'not_owned', user_id: userId };
  if (!apply) return { status: 'preview_revoke', user_id: userId, name: owned.name };
  await db.query('DELETE FROM user_weekly_cards WHERE user_id = ? AND week_start = ? AND card_key = ?', [userId, NICARAGUA_SLOT, NICARAGUA_KEY]);
  await db.query('UPDATE users SET equipped_card_key = NULL WHERE id = ? AND equipped_card_key = ?', [userId, NICARAGUA_KEY]);
  await db.query('UPDATE users SET equipped_cover = NULL WHERE id = ? AND equipped_cover = ?', [userId, `CARD:${NICARAGUA_KEY}`]);
  return { status: 'revoked', user_id: userId, name: owned.name };
}

/**
 * Panel → Cartas puestas: cuántos llevan cada carta, quién lleva cuál (y desde
 * cuándo, si el cambio está apuntado) y los últimos cambios. Sin la tabla del
 * historial (migración sin aplicar) sale igual, solo sin fechas ni cambios.
 */
export async function getCardEquipsReport({ db = pool, limit = 150 } = {}) {
  const [byCard] = await db.query(
    `SELECT equipped_card_key AS card_key, COUNT(*) AS players FROM users
      WHERE equipped_card_key IS NOT NULL GROUP BY equipped_card_key ORDER BY players DESC, card_key`
  );
  let hasLog = true;
  const [[{ classic }]] = await db.query(
    `SELECT COUNT(*) AS classic FROM users u WHERE u.equipped_card_key IS NULL
       AND EXISTS (SELECT 1 FROM user_weekly_cards c WHERE c.user_id = u.id)`
  );
  let wearing; let recent = []; let changes7d = 0;
  try {
    [wearing] = await db.query(
      `SELECT u.id AS user_id, u.name, u.avatar_url, u.equipped_card_key AS card_key,
              (SELECT MAX(l.created_at) FROM user_card_equip_log l WHERE l.user_id = u.id) AS since
         FROM users u WHERE u.equipped_card_key IS NOT NULL
        ORDER BY since IS NULL, since DESC, u.name`
    );
    [recent] = await db.query(
      `SELECT l.id, l.user_id, u.name, u.avatar_url, l.card_key, l.prev_card_key, l.created_at
         FROM user_card_equip_log l JOIN users u ON u.id = l.user_id
        ORDER BY l.id DESC LIMIT ?`,
      [limit]
    );
    [[{ changes7d }]] = await db.query('SELECT COUNT(*) AS changes7d FROM user_card_equip_log WHERE created_at >= UTC_TIMESTAMP() - INTERVAL 7 DAY');
  } catch (error) {
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
    hasLog = false;
    [wearing] = await db.query(
      `SELECT u.id AS user_id, u.name, u.avatar_url, u.equipped_card_key AS card_key, NULL AS since
         FROM users u WHERE u.equipped_card_key IS NOT NULL ORDER BY u.name`
    );
  }
  const num = (v) => Number(v || 0);
  return {
    has_log: hasLog,
    totals: { wearing: wearing.length, classic_with_cards: num(classic), changes_7d: num(changes7d) },
    by_card: byCard.map((r) => ({ card_key: r.card_key, players: num(r.players) })),
    wearing: wearing.map((r) => ({ user_id: num(r.user_id), name: r.name, avatar_url: r.avatar_url || null, card_key: r.card_key, since: r.since || null })),
    recent: recent.map((r) => ({ id: num(r.id), user_id: num(r.user_id), name: r.name, avatar_url: r.avatar_url || null, card_key: r.card_key || null, prev_card_key: r.prev_card_key || null, at: r.created_at })),
  };
}

/**
 * Quien tiene la carta Hall of Fame pero ya no tiene ningún récord (se lo han
 * superado) la pierde: se borra de su álbum y, si la llevaba puesta como carta
 * o como portada, vuelve a la de por defecto. Empatar no la quita. Sin aviso.
 * Solo en las temporadas que rotan (2027); las de 2026 no se quitan nunca.
 * memberIds: los que siguen con récord (de listHallOfFameMembers). Sin apply no
 * borra nada: solo dice a quién se le quitaría.
 */
export async function revokeLapsedHallOfFameCards(memberIds, { year, db = pool, apply = false }) {
  const { key, slot, auto } = hofSeason(year);
  if (!auto) return []; // las de 2026 son para siempre
  const keep = new Set([...memberIds].map(Number));
  const [rows] = await db.query(
    `SELECT c.user_id, u.name, CAST(JSON_EXTRACT(c.card_json, '$.hof.no') AS UNSIGNED) AS no
       FROM user_weekly_cards c JOIN users u ON u.id = c.user_id
      WHERE c.week_start = ? AND c.card_key = ?`,
    [slot, key]
  );
  const lapsed = rows.filter((row) => !keep.has(Number(row.user_id)))
    .map((row) => ({ user_id: Number(row.user_id), name: row.name, no: row.no == null ? null : Number(row.no) }));
  if (!apply) return lapsed.map((r) => ({ ...r, status: 'preview_revoke' }));
  const out = [];
  for (const r of lapsed) {
    await db.query('DELETE FROM user_weekly_cards WHERE user_id = ? AND week_start = ? AND card_key = ?', [r.user_id, slot, key]);
    await db.query('UPDATE users SET equipped_card_key = NULL WHERE id = ? AND equipped_card_key = ?', [r.user_id, key]);
    await db.query('UPDATE users SET equipped_cover = NULL WHERE id = ? AND equipped_cover = ?', [r.user_id, `CARD:${key}`]);
    out.push({ ...r, status: 'revoked' });
  }
  return out;
}

// Unos días de margen al acabar el año, por si el acta del último partido llega tarde.
const HOF_CLOSING_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Carta Hall of Fame 2027: se da a quien entra con un récord, se quita a quien
 * se queda sin ninguno y se pone al día la de quien sigue (récords, totales y
 * media de la temporada; conserva su número y su firma). Va sola en cada pasada
 * del reparto. Al acabar el año se queda como esté, para siempre.
 */
export async function syncHallOfFameCards({ db = pool, now = new Date() } = {}) {
  const at = new Date(now).getTime();
  const out = { granted: 0, revoked: 0, updated: 0 };
  for (const season of HOF_SEASONS) {
    if (!season.auto || at < Date.parse(season.from) || at >= Date.parse(season.to) + HOF_CLOSING_MS) continue;
    const { year, key, slot } = season;
    const members = await listHallOfFameMembers({ year, db, fresh: true });
    out.revoked += (await revokeLapsedHallOfFameCards(members.map((m) => m.user_id), { year, db, apply: true })).length;
    const [rows] = await db.query('SELECT user_id, card_json FROM user_weekly_cards WHERE week_start = ? AND card_key = ?', [slot, key]);
    const owned = new Map(rows.map((row) => [Number(row.user_id), typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json]));
    for (const { user_id: userId } of members) {
      const card = owned.get(userId);
      if (!card) {
        if ((await grantHallOfFameTo(userId, { year, db, apply: true, freshStats: false })).status === 'granted') out.granted += 1;
        continue;
      }
      const stats = await getHallOfFameCardStats(userId, { year, db });
      if (sameHof(card.hof, stats)) continue;
      const [[user]] = await db.query('SELECT id, name, nickname, primary_position FROM users WHERE id = ?', [userId]);
      const base = user && await editionCardBase(db, user);
      if (!base) continue;
      const next = { ...base.card, hof: { ...card.hof, records: stats.records, totals: stats.totals } };
      await db.query('UPDATE user_weekly_cards SET card_json = CAST(? AS JSON) WHERE user_id = ? AND week_start = ? AND card_key = ?', [JSON.stringify(next), userId, slot, key]);
      out.updated += 1;
    }
  }
  return out;
}

/**
 * Carta Plus: la tiene quien es Plus mientras lo sea (también el Plus regalado
 * y quien ha cancelado, hasta el último día pagado). A quien se hace Plus se le
 * da (con aviso); a quien deja de serlo se le quita del álbum y, si la llevaba
 * puesta como carta o como portada, vuelve a la de por defecto. Si renueva,
 * vuelve a tenerla. Quien aún no ha jugado ningún partido la recibe cuando juegue.
 * La carta guarda plus.since: desde cuándo es Plus (su primera suscripción).
 * userId: solo ese jugador (al abrir su álbum). Sin apply no cambia nada.
 */
/** La carta Plus va sola (scheduler y álbum) solo con PLUS_CARDS_AUTO=1: antes tiene que estar la app que la pinta. */
export const plusCardsAuto = () => process.env.PLUS_CARDS_AUTO === '1';

export async function syncPlusCards({ db = pool, apply = false, notify = true, userId = null } = {}) {
  const only = userId == null ? '' : ' AND u.id = ?';
  const args = userId == null ? [] : [Number(userId)];
  const [activeRows] = await db.query(
    `SELECT u.id FROM users u
      WHERE u.id IN (SELECT user_id FROM user_plus_subscriptions UNION SELECT user_id FROM user_subscriptions)
        AND ${activePlusSql('u.id')}${only}`,
    args
  );
  const [ownedRows] = await db.query(
    `SELECT user_id FROM user_weekly_cards WHERE week_start = ? AND card_key = ?${userId == null ? '' : ' AND user_id = ?'}`,
    [PLUS_SLOT, PLUS_KEY, ...args]
  );
  const { grant, revoke } = plusCardChanges(activeRows.map((r) => r.id), ownedRows.map((r) => r.user_id));
  const results = [];
  for (const id of grant) {
    const [[user]] = await db.query('SELECT id, name, primary_position FROM users WHERE id = ?', [id]);
    if (!user) continue;
    const [[since]] = await db.query(
      `SELECT DATE_FORMAT(MIN(d), '%Y-%m-%d') AS since FROM (
         SELECT created_at AS d FROM user_plus_subscriptions WHERE user_id = ?
         UNION ALL
         SELECT COALESCE(us.started_at, us.created_at) FROM user_subscriptions us JOIN subscription_plans sp ON sp.id = us.plan_id
          WHERE us.user_id = ? AND sp.code IN ('plus','pro')
       ) t`,
      [id, id]
    );
    const plus = { since: since?.since || null, tier: (await getPlusTenure(db, id)).tier };
    if (!apply) { results.push({ status: 'preview_grant', user_id: id, name: user.name, plus }); continue; }
    const base = await editionCardBase(db, user);
    if (!base) { results.push({ status: 'no_stats', user_id: id, name: user.name }); continue; }
    const [insert] = await db.query(
      `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
       VALUES (?, ?, ?, ?, 'plus', CAST(? AS JSON))`,
      [id, PLUS_SLOT, PLUS_KEY, base.sede, JSON.stringify({ ...base.card, plus })]
    );
    if (!insert.affectedRows) { results.push({ status: 'already', user_id: id, name: user.name }); continue; }
    if (notify) {
      const month = new Date().toISOString().slice(0, 7);
      await createSocialNotification(db, {
        userId: id,
        type: 'weekly_card',
        entityType: 'user',
        entityId: id,
        title: '➕ Tu carta Plus',
        body: 'Por ser Plus tienes una carta de edición especial en mármol amatista, con su portada. Ya está en tu álbum: póntela en el perfil.',
        data: { screen: 'WeeklyCardsAlbum', card_key: PLUS_KEY },
        // Una al mes como mucho, aunque entre y salga del Plus varias veces
        dedupeKey: `plus-card:${id}:${month}`,
      }).catch((error) => console.error('[plus card notify]', error?.message || error));
    }
    results.push({ status: 'granted', user_id: id, name: user.name, plus });
  }
  // Antigüedad: a los 3, 6 y 12 meses la carta gana detalles (plus.tier)
  const granted = new Set(grant.map(Number));
  const gone = new Set(revoke.map(Number));
  for (const id of ownedRows.map((r) => Number(r.user_id)).filter((id) => !granted.has(id) && !gone.has(id))) {
    const { tier } = await getPlusTenure(db, id);
    const current = Number((await loadPlusCard(db, id))?.plus?.tier || 0);
    if (tier === current) continue;
    if (!apply) { results.push({ status: 'preview_tier', user_id: id, tier }); continue; }
    await db.query(
      "UPDATE user_weekly_cards SET card_json = JSON_SET(card_json, '$.plus.tier', ?) WHERE user_id = ? AND week_start = ? AND card_key = ?",
      [tier, id, PLUS_SLOT, PLUS_KEY]
    );
    if (notify && plusNoticesOn() && tier > current) {
      await createSocialNotification(db, {
        userId: id, type: 'weekly_card', entityType: 'user', entityId: id,
        title: `💎 ${tier === 12 ? 'Un año' : `${tier} meses`} siendo Plus`,
        body: 'Tu carta Plus ha subido de nivel: tiene detalles nuevos que solo dan los meses. Míralos en tu pantalla de socio.',
        data: { screen: 'Plus' },
        dedupeKey: `plus-tier:${id}:${tier}`,
      }).catch((error) => console.error('[plus tier notify]', error?.message || error));
    }
    results.push({ status: 'tier', user_id: id, tier });
  }
  for (const id of revoke) {
    if (!apply) { results.push({ status: 'preview_revoke', user_id: id }); continue; }
    await db.query('DELETE FROM user_weekly_cards WHERE user_id = ? AND week_start = ? AND card_key = ?', [id, PLUS_SLOT, PLUS_KEY]);
    await db.query('UPDATE users SET equipped_card_key = NULL WHERE id = ? AND equipped_card_key = ?', [id, PLUS_KEY]);
    await db.query('UPDATE users SET equipped_cover = NULL WHERE id = ? AND equipped_cover = ?', [id, `CARD:${PLUS_KEY}`]);
    results.push({ status: 'revoked', user_id: id });
  }
  return results;
}

const CLUB_UNITS = { matches: 'partidos', goals: 'goles', mvps: 'MVP', saves: 'paradas' };
const clubTitle = (c) => `Club ${c.tier} ${CLUB_UNITS[c.club]}`;

/**
 * Cartas de los clubes del Hall of Fame: cada nivel con diseño al que ha
 * llegado un jugador (totales generales, paradas desde octubre). La carta
 * guarda club = { key, tier, value } con su total del momento. Un solo aviso
 * por jugador aunque le lleguen varias a la vez. Sin apply no da nada.
 * userId: solo ese jugador.
 */
export async function grantClubCards({ db = pool, apply = false, notify = true, userId = null, fresh = true } = {}) {
  const totals = await getHallOfFameTotals({ db, fresh });
  const scoped = userId ? new Map(totals.has(Number(userId)) ? [[Number(userId), totals.get(Number(userId))]] : []) : totals;
  const [ownedRows] = await db.query(
    `SELECT user_id, card_key FROM user_weekly_cards WHERE card_key IN (?)`,
    [[...CLUB_CARD_KEYS]]
  );
  const owned = new Set(ownedRows.map((row) => `${Number(row.user_id)}:${row.card_key}`));
  const byUser = new Map();
  for (const due of clubCardsDue(scoped, owned)) {
    if (!byUser.has(due.user_id)) byUser.set(due.user_id, []);
    byUser.get(due.user_id).push(due);
  }
  const results = [];
  for (const [id, dues] of byUser) {
    const [[user]] = await db.query('SELECT id, name, primary_position FROM users WHERE id = ?', [id]);
    if (!user) continue;
    const cards = dues.map((d) => ({ key: d.key, title: clubTitle(d), club: d.club, tier: d.tier, value: d.value }));
    if (!apply) { results.push({ status: 'preview', user_id: id, name: user.name, cards }); continue; }
    const base = await editionCardBase(db, user);
    if (!base) { results.push({ status: 'no_stats', user_id: id, name: user.name, cards }); continue; }
    const given = [];
    for (const due of dues) {
      const snapshot = { ...base.card, club: { key: due.club, tier: due.tier, value: due.value } };
      const [insert] = await db.query(
        `INSERT IGNORE INTO user_weekly_cards (user_id, week_start, card_key, sede, via, card_json)
         VALUES (?, ?, ?, ?, 'hall_of_fame_club', CAST(? AS JSON))`,
        [id, due.slot, due.key, base.sede, JSON.stringify(snapshot)]
      );
      if (insert.affectedRows) given.push(cards.find((c) => c.key === due.key));
    }
    if (given.length && notify) {
      const top = given[given.length - 1];
      await createSocialNotification(db, {
        userId: id,
        type: 'weekly_card',
        entityType: 'user',
        entityId: id,
        title: given.length === 1 ? `🏅 Entras en el ${top.title}` : `🏅 ${given.length} cartas de los clubes del Hall of Fame`,
        body: given.length === 1
          ? `Tu carta del ${top.title} ya está en tu álbum: póntela en el perfil.`
          : `${given.map((c) => c.title).join(', ')}: ya están en tu álbum.`,
        data: { screen: 'WeeklyCardsAlbum', card_key: top.key },
        // Corta (la columna es de 190): las 13 a la vez caben.
        dedupeKey: `club-card:${id}:${given.map((c) => c.key.replace('2026-club-', '')).join(',')}`,
      }).catch((error) => console.error('[club card notify]', error?.message || error));
    }
    results.push({ status: given.length ? 'granted' : 'already', user_id: id, name: user.name, cards: given });
  }
  return results;
}

// Datos propios de las cartas de edición especial (número de Founder, firma y
// récords del Hall of Fame): el perfil pinta la carta puesta con las
// estadísticas de hoy, y esto se le añade para que se vea igual que en el álbum.
const EDITION_FIELDS = { [FOUNDERS_KEY]: ['founder_no', 'founders_total'], ...Object.fromEntries([...HOF_KEYS].map((key) => [key, ['hof']])), [PLUS_KEY]: ['plus'] };

export async function equippedEditionExtras(db, userId, cardKey) {
  const fields = EDITION_FIELDS[cardKey] || (CLUB_CARD_KEYS.has(cardKey) ? ['club'] : null);
  if (!fields) return {};
  const [[row]] = await db.query('SELECT card_json FROM user_weekly_cards WHERE user_id = ? AND card_key = ? LIMIT 1', [userId, cardKey]);
  if (!row) return {};
  const card = stripPlusPrivate(typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json);
  const extras = Object.fromEntries(fields.filter((f) => card?.[f] != null).map((f) => [f, card[f]]));
  return cardKey === PLUS_KEY ? withPlusPaint(db, userId, extras) : extras;
}

/** Sábado: aviso a quien ha jugado 1 partido en una semana normal y aún no tiene la carta. */
export async function remindWeek(weekStart, { db = pool, now = new Date() } = {}) {
  const card = cardForWeek(weekStart);
  if (!card || card.legendary) return 0;
  const byUser = await loadWeekMatches(db, weekStart, null, now);
  const oneMatch = [...byUser.entries()].filter(([, list]) => list.length === 1).map(([id]) => id);
  if (!oneMatch.length) return 0;
  const [owned] = await db.query(
    'SELECT user_id FROM user_weekly_cards WHERE week_start = ? AND user_id IN (?)',
    [weekStart, oneMatch]
  );
  const have = new Set(owned.map((row) => Number(row.user_id)));
  let sent = 0;
  for (const userId of oneMatch.filter((id) => !have.has(id))) {
    const key = cardForWeek(weekStart, sedeForWeek(byUser.get(userId))).key;
    const ok = await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: `🃏 Te queda 1 partido para «${CARD_TITLES[key] || 'la carta de la semana'}»`,
      body: 'Juega otro partido antes del domingo y consigue la carta de esta semana para tu álbum.',
      data: { screen: 'WeeklyCardsAlbum' },
      dedupeKey: `weekly-card-remind:${userId}:${weekStart}`,
    }).catch((error) => { console.error('[weekly card remind]', error?.message || error); return false; });
    if (ok) sent += 1;
  }
  return sent;
}

/** Una pasada: semana actual y anterior (por si el acta llegó tarde), la de bienvenida desde el 26 de diciembre y el aviso del sábado. */
export async function runWeeklyCards(now = new Date(), { db = pool } = {}) {
  const current = weekKey(now);
  let granted = 0;
  for (const week of weeksToGrant(current, shiftWeek(current, -1), now)) granted += await grantWeek(week, { db, now });
  let reminded = 0;
  const parts = partsInMadrid(now);
  const weekday = new Date(`${parts.year}-${parts.month}-${parts.day}T12:00:00Z`).getUTCDay();
  if (weekday === REMIND_WEEKDAY && Number(parts.hour) >= REMIND_HOUR) reminded = await remindWeek(current, { db, now });
  // Cartas de club automáticas, solo si se activa (el primer reparto se hace a
  // mano con hof:clubs para revisarlo antes).
  let clubs = 0;
  if (process.env.HOF_CLUB_CARDS_AUTO === '1') {
    clubs = (await grantClubCards({ db, apply: true, fresh: false })).filter((r) => r.status === 'granted').length;
  }
  // Carta Plus: se da y se quita sola según la suscripción
  const plus = plusCardsAuto() ? await syncPlusCards({ db, apply: true }) : [];
  const plusGranted = plus.filter((r) => r.status === 'granted').length;
  const plusRevoked = plus.filter((r) => r.status === 'revoked').length;
  // Carta Hall of Fame de la temporada en juego: rota con los récords
  const hof = await syncHallOfFameCards({ db, now });
  return { granted, reminded, clubs, plusGranted, plusRevoked, hof };
}

let started = false;
let running = false;
export function startWeeklyCardsScheduler() {
  if (started) return;
  started = true;
  registerScheduler(SCHEDULER, { maxAgeSeconds: 70 * 60 });
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const { granted, reminded, plusGranted, plusRevoked, hof } = await runWeeklyCards();
      if (hof.granted || hof.revoked) console.log(`[weeklyCards] carta Hall of Fame: ${hof.granted} dadas, ${hof.revoked} quitadas`);
      if (granted || reminded) console.log(`[weeklyCards] cartas ${granted}, avisos ${reminded}`);
      if (plusGranted || plusRevoked) console.log(`[weeklyCards] carta Plus: ${plusGranted} dadas, ${plusRevoked} quitadas`);
      markSchedulerSuccess(SCHEDULER);
    } catch (error) {
      markSchedulerFailure(SCHEDULER, error);
      console.error('[weeklyCardsScheduler]', error?.message || error);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, RUN_EVERY_MS);
  timer.unref?.();
}

// --- Álbum ---

function presentCard(row) {
  const card = typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json;
  return {
    key: row.card_key,
    week_start: row.week_start,
    sede: row.sede,
    via: row.via,
    earned_at: row.earned_at,
    card,
  };
}

async function listCards(db, userId, { own = false } = {}) {
  const [rows] = await db.query(
    `SELECT card_key, DATE_FORMAT(week_start, '%Y-%m-%d') AS week_start, sede, via, card_json, earned_at
     FROM user_weekly_cards WHERE user_id = ? ORDER BY week_start`,
    [userId]
  );
  const cards = rows.map(presentCard);
  for (const item of cards) if (item.key === PLUS_KEY) item.card = await withPlusPaint(db, userId, item.card);
  return own ? cards : cards.map((c) => (c.key === PLUS_KEY ? { ...c, card: stripPlusPrivate(c.card) } : c));
}

/** Sede habitual del jugador (la de su último partido), para pintar huecos por sede. */
async function usualSede(db, userId, now = new Date()) {
  const [[row]] = await db.query(
    `SELECT ${LOCATION} AS location_id FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.user_id = ? AND ${PLAYED} ORDER BY m.starts_at DESC LIMIT 1`,
    [userId, toMysqlUtc(now)]
  );
  return row ? sedeOf(row.location_id) : 'valladolid';
}

/** Mi álbum: cartas, diseño puesto y cómo voy esta semana. */
/**
 * Carta de bienvenida (Fin de año 2026) para el adelanto de la app: cuántos
 * partidos cuentan ya para ella, con el mismo criterio que grantWeek. Solo
 * hasta que acaba su semana; después null.
 */
async function welcomeStatus(db, userId, now) {
  const [, to] = utcRange(WELCOME_WEEK);
  if (toMysqlUtc(now) >= to) return null;
  const [[row]] = await db.query(
    `SELECT COUNT(DISTINCT mps.match_id) AS n FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.user_id = ? AND m.starts_at >= ? AND m.starts_at < ? AND ${PLAYED}`,
    [userId, WELCOME_PLAYED_FROM, to, toMysqlUtc(now)]
  );
  const played = Number(row?.n) || 0;
  return { matches_played: played, eligible: played > 0, last_day: addDays(WELCOME_WEEK, 6) };
}

export async function getMyAlbum(userId, { db = pool, now = new Date() } = {}) {
  const weekStart = weekKey(now);
  const [[user]] = await db.query(
    `SELECT id, primary_position, card_position_prev, equipped_card_key,
            DATE_FORMAT(card_position_week, '%Y-%m-%d') AS card_position_week
     FROM users WHERE id = ?`,
    [userId]
  );
  if (!user) return null;
  // Carta Plus al momento: recién suscrito ya la ve; si ha dejado de ser Plus, ya no
  let equipped = user.equipped_card_key || null;
  if (plusCardsAuto()) try {
    const plus = await syncPlusCards({ db, apply: true, userId });
    if (plus.some((r) => r.status === 'revoked') && equipped === PLUS_KEY) equipped = null;
  } catch (error) {
    console.error('[plus card sync]', error?.message || error);
  }
  const isPlus = await db.query(`SELECT ${activePlusSql('?')} AS on_plus`, [userId, userId])
    .then(([[row]]) => Boolean(Number(row?.on_plus))).catch(() => null);
  const cards = await listCards(db, userId, { own: true });
  const sede = await usualSede(db, userId, now);
  const matches = (await loadWeekMatches(db, weekStart, [userId], now)).get(Number(userId)) || [];
  const weekSede = matches.length ? sedeForWeek(matches) : sede;
  const card = cardForWeek(weekStart, weekSede);
  const position = weekPosition(user, weekStart);
  const own = cards.find((c) => c.week_start === weekStart) || null;
  const progress = card ? evaluateWeek({ card, matches, position }) : null;
  return {
    sede,
    equipped_card_key: equipped,
    // Para el hueco "Carta Plus · Hazte Plus" del álbum (null si no se sabe)
    is_plus: isPlus,
    position: user.primary_position || null,
    // Si cambió de posición esta semana, la nueva cuenta desde el lunes siguiente.
    position_counts_from: position !== (user.primary_position || null) ? shiftWeek(weekStart, 1) : null,
    challenges: Object.fromEntries(Object.entries(CHALLENGES).map(([pos, c]) => [pos, c.text])),
    welcome: await welcomeStatus(db, userId, now),
    current: card ? {
      week_start: weekStart,
      ends_on: addDays(weekStart, 6),
      key: card.key,
      title: CARD_TITLES[card.key] || null,
      legendary: card.legendary,
      welcome: card.welcome,
      earned: Boolean(own),
      via: own?.via || null,
      matches_played: progress.matches_played,
      matches_needed: progress.matches_needed,
      challenge: position ? { position, text: CHALLENGES[position].text, met: progress.challenge_met } : null,
    } : null,
    signature: isPlus ? await getCardSignature(db, userId) : null, // si firma todas sus cartas
    cards,
  };
}

async function hiddenIdsFor(db, userId) {
  const [rows] = await db.query(
    'SELECT IF(blocker_id = ?, blocked_id, blocker_id) AS other_id FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
    [userId, userId, userId]
  );
  return new Set(rows.map((row) => Number(row.other_id)));
}

/** Álbum de otro jugador (solo lectura). null si hay bloqueo entre los dos. */
export async function getPlayerAlbum(viewerId, userId, { db = pool } = {}) {
  if ((await hiddenIdsFor(db, viewerId)).has(Number(userId))) return null;
  const [[user]] = await db.query('SELECT id, equipped_card_key FROM users WHERE id = ?', [userId]);
  if (!user) return null;
  return { sede: await usualSede(db, userId), equipped_card_key: user.equipped_card_key || null, signature: await getCardSignature(db, userId), cards: await listCards(db, userId) };
}

/**
 * Firma de la carta Plus. El jugador sube la foto desde la app (queda en
 * plus.signature_pending) y un admin la aprueba (pasa a plus.signature_url y
 * se ve en la carta) o la rechaza (plus.signature_rejected, con el motivo).
 * Lo pendiente y lo rechazado solo lo ve el dueño (stripPlusPrivate).
 */
export function stripPlusPrivate(card) {
  if (!card?.plus || (!card.plus.signature_pending && !card.plus.signature_rejected)) return card;
  const { signature_pending: _pending, signature_rejected: _rejected, ...plus } = card.plus;
  return { ...card, plus };
}

async function loadPlusCard(db, userId) {
  const [[row]] = await db.query(
    'SELECT card_json FROM user_weekly_cards WHERE user_id = ? AND week_start = ? AND card_key = ?',
    [userId, PLUS_SLOT, PLUS_KEY]
  );
  if (!row) return null;
  return typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json;
}

async function savePlus(db, userId, plus) {
  await db.query(
    `UPDATE user_weekly_cards SET card_json = JSON_SET(card_json, '$.plus', CAST(? AS JSON))
     WHERE user_id = ? AND week_start = ? AND card_key = ?`,
    [JSON.stringify(plus), userId, PLUS_SLOT, PLUS_KEY]
  );
}

/** El jugador manda su firma (url del PNG ya limpio). Sustituye a la que tuviera pendiente. */
export async function submitPlusSignature(userId, url, { db = pool, now = new Date() } = {}) {
  const card = await loadPlusCard(db, userId);
  if (!card) throw new WeeklyCardError(404, 'Solo puedes firmar tu carta Plus cuando la tengas en tu álbum.');
  const { signature_rejected: _rejected, ...plus } = card.plus || {};
  const replaced = plus.signature_pending?.url || null;
  await savePlus(db, userId, { ...plus, signature_pending: { url, at: now.toISOString() } });
  return { pending: { url, at: now.toISOString() }, replaced };
}

/** Panel: firmas pendientes de revisar, las más antiguas primero. */
export async function listPendingPlusSignatures({ db = pool } = {}) {
  const [rows] = await db.query(
    `SELECT u.id AS user_id, u.name, u.nickname, u.avatar_url, c.card_json
     FROM user_weekly_cards c JOIN users u ON u.id = c.user_id
     WHERE c.week_start = ? AND c.card_key = ? AND JSON_EXTRACT(c.card_json, '$.plus.signature_pending') IS NOT NULL`,
    [PLUS_SLOT, PLUS_KEY]
  );
  return rows.map((row) => {
    const card = typeof row.card_json === 'string' ? JSON.parse(row.card_json) : row.card_json;
    return {
      user_id: Number(row.user_id),
      name: row.name,
      nickname: row.nickname || null,
      avatar_url: row.avatar_url || null,
      pending: card.plus.signature_pending,
      current_url: card.plus.signature_url || null,
      card,
    };
  }).sort((x, y) => String(x.pending.at).localeCompare(String(y.pending.at)));
}

/** Panel: aprobar (la firma pasa a la carta) o rechazar (con motivo). Avisa al jugador. */
export async function reviewPlusSignature(userId, { approve, reason = null, db = pool, notify = true, now = new Date() } = {}) {
  const card = await loadPlusCard(db, userId);
  const pending = card?.plus?.signature_pending;
  if (!pending) throw new WeeklyCardError(404, 'Esta firma ya no está pendiente.');
  const { signature_pending: _pending, ...plus } = card.plus;
  const cleanReason = reason ? String(reason).trim().slice(0, 200) || null : null;
  const next = approve
    ? { ...plus, signature_url: pending.url, unsigned: 0 } // firma nueva: la carta Plus vuelve a ir firmada
    : { ...plus, signature_rejected: { at: now.toISOString(), reason: cleanReason } };
  await savePlus(db, userId, next);
  if (notify) {
    await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: approve ? '✍️ Tu carta Plus ya está firmada' : '✍️ Tu firma no se ha podido poner',
      body: approve
        ? 'Hemos puesto tu firma en tu carta Plus. Así la verán todos en tu perfil.'
        : `${cleanReason ? `${cleanReason}. ` : ''}Puedes subir otra foto de tu firma desde tu carta Plus.`,
      data: { screen: 'WeeklyCardsAlbum', card_key: PLUS_KEY },
      dedupeKey: `plus-signature:${userId}:${pending.at}`,
    }).catch((error) => console.error('[plus signature notify]', error?.message || error));
  }
  // discard: el archivo que ya no usa nadie (la firma anterior, o la rechazada)
  return { status: approve ? 'approved' : 'rejected', user_id: Number(userId), signature_url: approve ? pending.url : plus.signature_url || null, discard: approve ? plus.signature_url || null : pending.url };
}

/** Jugadores con carta Plus, para que un admin elija a quién poner una firma recibida por WhatsApp. */
export async function listPlusCardHolders({ db = pool } = {}) {
  const [rows] = await db.query(
    `SELECT u.id AS user_id, u.name, u.nickname, u.avatar_url,
            JSON_UNQUOTE(JSON_EXTRACT(c.card_json, '$.plus.signature_url')) AS signature_url
     FROM user_weekly_cards c JOIN users u ON u.id = c.user_id
     WHERE c.week_start = ? AND c.card_key = ?
     ORDER BY u.name`,
    [PLUS_SLOT, PLUS_KEY]
  );
  return rows.map((r) => ({ ...r, user_id: Number(r.user_id), signature_url: r.signature_url && r.signature_url !== 'null' ? r.signature_url : null }));
}

/**
 * Un admin pone la firma de un jugador (la foto le llegó por WhatsApp): queda
 * aprobada directamente y sustituye a la que tuviera, pendiente o puesta.
 */
export async function setPlusSignatureByAdmin(userId, url, { db = pool, notify = true, now = new Date() } = {}) {
  const card = await loadPlusCard(db, userId);
  if (!card) throw new WeeklyCardError(404, 'Este jugador no tiene la carta Plus.');
  const { signature_pending: pending, signature_rejected: _rejected, ...plus } = card.plus || {};
  await savePlus(db, userId, { ...plus, signature_url: url, unsigned: 0 });
  if (notify) {
    await createSocialNotification(db, {
      userId,
      type: 'weekly_card',
      entityType: 'user',
      entityId: userId,
      title: '✍️ Tu carta Plus ya está firmada',
      body: 'Hemos puesto tu firma en tu carta Plus. Así la verán todos en tu perfil.',
      data: { screen: 'WeeklyCardsAlbum', card_key: PLUS_KEY },
      dedupeKey: `plus-signature:${userId}:${now.toISOString()}`,
    }).catch((error) => console.error('[plus signature notify]', error?.message || error));
  }
  // discard: los archivos que ya no usa nadie (la firma anterior y la pendiente)
  return { user_id: Number(userId), signature_url: url, discard: [plus.signature_url, pending?.url].filter((u) => u && u !== url) };
}

export class WeeklyCardError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Ponerse una carta ganada (o null para volver a la clásica). */
export async function equipCard(userId, key, { db = pool } = {}) {
  if (key !== null) {
    if (!isKnownCardKey(key)) throw new WeeklyCardError(400, 'Carta no válida');
    const [[own]] = await db.query('SELECT id FROM user_weekly_cards WHERE user_id = ? AND card_key = ?', [userId, key]);
    if (!own) throw new WeeklyCardError(403, 'Solo puedes ponerte cartas que hayas conseguido');
  }
  const [[before]] = await db.query('SELECT equipped_card_key FROM users WHERE id = ?', [userId]);
  const prev = before?.equipped_card_key || null;
  await db.query('UPDATE users SET equipped_card_key = ? WHERE id = ?', [key, userId]);
  // Historial para el Panel (Cartas puestas). Si falla (p. ej. la tabla aún no
  // existe) el cambio de carta vale igual.
  if (prev !== key) {
    await db.query('INSERT INTO user_card_equip_log (user_id, card_key, prev_card_key) VALUES (?, ?, ?)', [userId, key, prev])
      .catch((error) => console.error('[card equip log]', error?.code || error?.message || error));
  }
  return key;
}

/**
 * Al cambiar la posición principal: guarda la que tenía al empezar la semana
 * para que el reto nuevo cuente desde el lunes siguiente.
 */
export async function recordPositionChange(db, userId, nextPosition, now = new Date()) {
  const [[user]] = await db.query(
    `SELECT primary_position, card_position_prev, DATE_FORMAT(card_position_week, '%Y-%m-%d') AS card_position_week
     FROM users WHERE id = ?`,
    [userId]
  );
  if (!user || (user.primary_position || null) === (nextPosition || null)) return;
  const weekStart = weekKey(now);
  if (user.card_position_week !== weekStart) {
    // Primer cambio de la semana: la de antes es la que cuenta hasta el domingo.
    await db.query('UPDATE users SET card_position_prev = ?, card_position_week = ? WHERE id = ?',
      [user.primary_position || null, weekStart, userId]);
  } else if (!user.card_position_prev && user.primary_position) {
    // Eligió por primera vez esta semana y ahora cambia: se queda la primera.
    await db.query('UPDATE users SET card_position_prev = ? WHERE id = ?', [user.primary_position, userId]);
  }
}
