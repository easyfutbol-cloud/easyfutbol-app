// Gol y parada de la semana: el admin elige al ganador; desde AWARD_REWARD_FROM_WEEK
// se le da 1 EasyPass en la sede que elija el admin y se le avisa.
import { pool } from '../config/db.js';
import { createSocialNotification } from './socialService.js';
import {
  AWARD_CATEGORIES, AWARD_EASYPASS, AWARD_FIRST_WEEK, canReward, currentWeekStart,
  normalizeVideoUrl, normalizeWeekStart, summarizeAwards, weekLabel,
} from './weeklyAwardsRules.js';

const SELECT = `
  SELECT wa.id, wa.category, DATE_FORMAT(wa.week_start, '%Y-%m-%d') AS week_start, wa.location_id,
         l.name AS location_name, wa.user_id, u.name, u.avatar_url, wa.video_url,
         CAST(wa.rewarded AS UNSIGNED) AS rewarded, wa.created_at
  FROM weekly_awards wa
  JOIN users u ON u.id = wa.user_id
  LEFT JOIN locations l ON l.id = wa.location_id`;

function present(row) {
  return {
    id: Number(row.id),
    category: row.category,
    ...AWARD_CATEGORIES[row.category],
    week_start: row.week_start,
    week_label: weekLabel(row.week_start),
    location_id: Number(row.location_id),
    location_name: row.location_name || null,
    user: { id: Number(row.user_id), name: row.name, avatar_url: row.avatar_url || null },
    video_url: row.video_url || null,
    rewarded: Boolean(Number(row.rewarded)),
  };
}

async function hiddenIdsFor(db, userId) {
  const [rows] = await db.query(
    'SELECT IF(blocker_id = ?, blocked_id, blocker_id) AS other_id FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
    [userId, userId, userId]
  );
  return new Set(rows.map((row) => Number(row.other_id)));
}

/** Todos los ganadores (para la pantalla pública y la del admin). */
export async function listAwards({ viewerId = null, locationId = null, db = pool } = {}) {
  const params = [];
  let where = '';
  if (locationId) { where = 'WHERE wa.location_id = ?'; params.push(locationId); }
  const [rows] = await db.query(`${SELECT} ${where} ORDER BY wa.week_start DESC, wa.location_id, wa.category`, params);
  const hidden = viewerId ? await hiddenIdsFor(db, viewerId) : new Set();
  return rows.filter((row) => !hidden.has(Number(row.user_id))).map(present);
}

/** Premios de un jugador para su perfil. null si hay bloqueo entre ambos. */
export async function getPlayerAwards(viewerId, userId, { db = pool } = {}) {
  if ((await hiddenIdsFor(db, viewerId)).has(userId)) return null;
  const [rows] = await db.query(`${SELECT} WHERE wa.user_id = ?`, [userId]);
  return summarizeAwards(rows);
}

export class AwardError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/**
 * Crea el premio. Si reward y la semana lo permite, abona 1 EasyPass en la
 * sede (saldo por sede + total + movimiento) y avisa al ganador.
 */
export async function createAward({ category, weekStart, locationId, userId, videoUrl, reward, adminId }, { db = pool } = {}) {
  if (!AWARD_CATEGORIES[category]) throw new AwardError(400, 'Categoría no válida');
  const week = normalizeWeekStart(weekStart);
  if (!week) throw new AwardError(400, 'La semana tiene que empezar en lunes');
  if (week < AWARD_FIRST_WEEK) throw new AwardError(400, 'Los premios empiezan en abril de 2026');
  if (week > currentWeekStart()) throw new AwardError(400, 'Esa semana todavía no ha llegado');
  const video = normalizeVideoUrl(videoUrl);
  if (video === false) throw new AwardError(400, 'El enlace del vídeo tiene que empezar por https://');
  const giveReward = Boolean(reward);
  if (giveReward && !canReward(week)) throw new AwardError(400, 'Las semanas anteriores se guardan sin EasyPass ni aviso');

  const conn = await db.getConnection();
  let awardId;
  try {
    await conn.beginTransaction();
    const [[user]] = await conn.query('SELECT id, name FROM users WHERE id = ? LIMIT 1', [userId]);
    if (!user) throw new AwardError(400, 'Ese jugador no existe');
    const [[location]] = await conn.query('SELECT id, name FROM locations WHERE id = ? LIMIT 1', [locationId]);
    if (!location) throw new AwardError(400, 'Sede no válida');

    // El premio es nacional: un ganador por semana entre todas las sedes. La sede
    // solo dice dónde se abona el EasyPass.
    const [[existing]] = await conn.query(
      'SELECT id FROM weekly_awards WHERE category = ? AND week_start = ? LIMIT 1 FOR UPDATE',
      [category, week]
    );
    if (existing) throw new AwardError(409, 'Esa semana ya tiene ganador. Quítalo antes de poner otro.');

    const [result] = await conn.query(
      `INSERT INTO weekly_awards (category, week_start, location_id, user_id, video_url, rewarded, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [category, week, locationId, userId, video, giveReward ? 1 : 0, adminId || null]
    );
    awardId = Number(result.insertId);

    if (giveReward) {
      const { title } = AWARD_CATEGORIES[category];
      await conn.query(
        `INSERT INTO user_easypass_balances (user_id, location_id, balance)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)`,
        [userId, locationId, AWARD_EASYPASS]
      );
      await conn.query('UPDATE users SET easypass_balance = COALESCE(easypass_balance, 0) + ? WHERE id = ?', [AWARD_EASYPASS, userId]);
      await conn.query(
        `INSERT INTO easypass_transactions (user_id, type, amount, description, payment_reference, created_at)
         VALUES (?, 'weekly_award', ?, ?, ?, NOW())`,
        [userId, AWARD_EASYPASS, `Premio: ${title} (${weekLabel(week)})`, `weekly_award:${awardId}`]
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error?.code === 'ER_DUP_ENTRY') throw new AwardError(409, 'Esa semana ya tiene ganador');
    throw error;
  } finally {
    conn.release();
  }

  const [[row]] = await db.query(`${SELECT} WHERE wa.id = ?`, [awardId]);
  const award = present(row);
  if (giveReward) {
    const { emoji, title, best } = AWARD_CATEGORIES[category];
    try {
      await createSocialNotification(db, {
        userId,
        type: 'weekly_award',
        entityType: 'user',
        entityId: userId,
        title: `${emoji} ¡${title}!`,
        body: `Has ganado con ${best} de la semana (${award.week_label}). Te hemos sumado ${AWARD_EASYPASS} EasyPass en ${award.location_name || 'tu sede'}.`,
        data: { screen: 'WeeklyAwards' },
        dedupeKey: `weekly-award:${awardId}`,
      });
    } catch (error) {
      // El EasyPass ya está dado: que falle el aviso no deshace el premio.
      console.error('[weekly award notify]', error?.message || error);
    }
  }
  return award;
}

/** Quita el premio. El EasyPass ya entregado no se retira. */
export async function deleteAward(id, { db = pool } = {}) {
  const [result] = await db.query('DELETE FROM weekly_awards WHERE id = ?', [id]);
  return result.affectedRows > 0;
}
