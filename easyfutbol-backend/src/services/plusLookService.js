// Vestuario Plus: leer y guardar lo que lleva cada socio, y ponérselo a las
// listas de jugadores que ya traen `is_plus`.
import { activePlusSql } from './subscriptionService.js';
import { getPlayedMatches } from './engagementService.js';
import { getCoverMetrics } from './profileCoverService.js';
import { getMonthlySummary, getOwnedPieces } from './plusMonthlyService.js';
import { COUNTERS, buildSets, counterValue, evaluateTitles, goalsByWeekday, parseLook, publicLook } from './plusLookRules.js';

export class LockerError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const LOOK_COLUMNS = 'user_id, slot, active, plate, frame, paint, title, goal, counter';
const METRICS = Object.keys(COUNTERS);
const TOTALS = METRICS.map((metric) => `COALESCE(SUM(${COUNTERS[metric][0]}), 0) AS ${metric}`).join(', ');

/** Contadores de varios jugadores: Map "usuario:métrica" → { value, unit }. Sin estrenar = 0. */
async function readCounters(db, ids) {
  const [[totals], [bases]] = await Promise.all([
    db.query(`SELECT user_id, ${TOTALS} FROM match_player_stats WHERE user_id IN (?) GROUP BY user_id`, [ids]),
    db.query('SELECT user_id, metric, base FROM user_plus_counters WHERE user_id IN (?)', [ids]),
  ]);
  const totalOf = new Map(totals.map((row) => [Number(row.user_id), row]));
  const started = new Map(bases.map((row) => [`${Number(row.user_id)}:${row.metric}`, Number(row.base)]));
  return new Map(ids.flatMap((id) => METRICS.map((metric) => {
    const key = `${id}:${metric}`;
    const total = Number(totalOf.get(id)?.[metric] || 0);
    return [key, counterValue(metric, total, started.has(key) ? started.get(key) : total)];
  })));
}

/**
 * Añade `look` a cada fila con Plus activo (null al resto). Es un adorno: si
 * falla, p. ej. sin la migración, la lista sale igual pero sin placas.
 */
export async function attachPlusLooks(db, rows, idKey = 'id') {
  const members = rows.filter((row) => Number(row.is_plus) === 1);
  for (const row of rows) row.look = null;
  if (!members.length) return rows;
  try {
    const ids = [...new Set(members.map((row) => Number(row[idKey])))];
    const [saved] = await db.query(`SELECT ${LOOK_COLUMNS} FROM user_plus_looks WHERE user_id IN (?) AND active = 1`, [ids]);
    const looks = new Map(saved.map((look) => [Number(look.user_id), look]));
    const counting = [...looks.values()].filter((look) => COUNTERS[look.counter]).map((look) => Number(look.user_id));
    const counters = counting.length ? await readCounters(db, counting) : new Map();
    for (const row of members) {
      const look = looks.get(Number(row[idKey]));
      row.look = publicLook(look, counters.get(`${Number(row[idKey])}:${look?.counter}`) || null);
    }
  } catch (error) {
    console.error('[plus looks]', error?.message || error);
  }
  return rows;
}

/**
 * La carta y la portada Plus van en la pintura del conjunto puesto: devuelve
 * `card` con `plus.paint`. Sin vestuario guardado, o si falla, en la de serie.
 */
export async function withPlusPaint(db, userId, card) {
  let paint = null;
  try {
    const [[row]] = await db.query('SELECT paint FROM user_plus_looks WHERE user_id = ? AND active = 1 LIMIT 1', [userId]);
    paint = row?.paint;
  } catch (error) {
    console.error('[plus paint]', error?.message || error);
  }
  return { ...card, plus: { ...card?.plus, paint: publicLook(paint ? { paint } : null).paint } };
}

async function getTitles(db, userId) {
  const [metrics, matches, [owned]] = await Promise.all([
    getCoverMetrics(db, userId),
    getPlayedMatches(db, userId),
    db.query('SELECT item_code FROM user_cosmetics WHERE user_id = ?', [userId]),
  ]);
  return evaluateTitles(metrics, goalsByWeekday(matches), owned.map((row) => row.item_code));
}

const isPlus = async (db, userId) => {
  const [[row]] = await db.query(`SELECT ${activePlusSql('u.id')} AS on_plus FROM users u WHERE u.id = ?`, [userId]);
  return Number(row?.on_plus) === 1;
};

/** Los tres conjuntos (o los de serie), cuál lleva puesto, sus títulos y cuánto marcaría cada contador. */
export async function getLocker(db, userId) {
  const [plus, titles, [rows], counters, monthly] = await Promise.all([
    isPlus(db, userId),
    getTitles(db, userId),
    db.query(`SELECT ${LOOK_COLUMNS} FROM user_plus_looks WHERE user_id = ?`, [userId]),
    readCounters(db, [userId]),
    getMonthlySummary(db, userId),
  ]);
  return {
    is_plus: plus,
    ...buildSets(rows),
    titles,
    counters: Object.fromEntries(METRICS.map((metric) => [metric, counters.get(`${userId}:${metric}`)])),
    monthly,
  };
}

/** Guarda un conjunto y se lo pone. El contador empieza la primera vez que se elige. */
export async function saveLocker(db, userId, body) {
  if (!await isPlus(db, userId)) throw new LockerError(403, 'El vestuario es para socios Plus');
  const { slot, look, error, status } = parseLook(body, body.title ? await getTitles(db, userId) : [], await getOwnedPieces(db, userId));
  if (error) throw new LockerError(status, error);
  if (look.counter) {
    await db.query(
      `INSERT IGNORE INTO user_plus_counters (user_id, metric, base)
       SELECT ?, ?, COALESCE(SUM(${COUNTERS[look.counter][0]}), 0) FROM match_player_stats WHERE user_id = ?`,
      [userId, look.counter, userId]
    );
  }
  await db.query(
    `INSERT INTO user_plus_looks (user_id, slot, active, plate, frame, paint, title, goal, counter) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE active=1, plate=VALUES(plate), frame=VALUES(frame), paint=VALUES(paint), title=VALUES(title), goal=VALUES(goal), counter=VALUES(counter)`,
    [userId, slot, look.plate, look.frame, look.paint, look.title, look.goal, look.counter]
  );
  // Primero se pone el nuevo y luego se quitan los demás: nunca se queda sin ninguno.
  await db.query('UPDATE user_plus_looks SET active = 0 WHERE user_id = ? AND slot <> ?', [userId, slot]);
  const counters = look.counter ? await readCounters(db, [userId]) : null;
  return publicLook(look, counters?.get(`${userId}:${look.counter}`) || null);
}
