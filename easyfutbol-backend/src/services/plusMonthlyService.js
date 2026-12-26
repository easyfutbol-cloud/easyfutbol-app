// Pieza del mes: quién la ha ganado. Se apunta al publicar el acta y, por si
// algo falló o se hizo Plus después de jugar, también al abrir la pantalla.
import { activePlusSql } from './subscriptionService.js';
import { getPlayedMatches } from './engagementService.js';
import { monthKey } from './engagementRules.js';
import { buildSets, publicLook } from './plusLookRules.js';
import { MATCHES_NEEDED, MONTHLY_PIECES, monthEnd, monthlyView, monthsToCheck, pieceOfMonth, playedInMonth } from './plusMonthlyRules.js';

/** { active, since }: si tiene Plus ahora y desde cuándo. */
async function getPlus(db, userId) {
  const [[row]] = await db.query(
    `SELECT ${activePlusSql('u.id')} AS active,
            DATE_FORMAT(LEAST(
              COALESCE((SELECT MIN(created_at) FROM user_plus_subscriptions WHERE user_id = u.id), '9999-01-01'),
              COALESCE((SELECT MIN(created_at) FROM user_subscriptions WHERE user_id = u.id), '9999-01-01')
            ), '%Y-%m-%d %H:%i:%s') AS since
     FROM users u WHERE u.id = ?`,
    [userId]
  );
  return { active: Number(row?.active) === 1, since: row?.since || null };
}

/** Códigos que ya son suyos, aunque ahora no tenga Plus. */
export async function getOwnedPieces(db, userId) {
  const [rows] = await db.query('SELECT piece FROM user_plus_pieces WHERE user_id = ?', [userId]);
  return rows.map((row) => row.piece);
}

/** Apunta las piezas ganadas en `months`. Idempotente: cada pieza se gana una sola vez. */
export async function syncMonthlyPieces(db, userId, { now = new Date(), months = monthsToCheck(now) } = {}) {
  const plus = await getPlus(db, userId);
  const matches = await getPlayedMatches(db, userId);
  if (plus.active) {
    for (const key of months) {
      const piece = pieceOfMonth(key);
      if (!piece || playedInMonth(matches, key) < MATCHES_NEEDED || plus.since >= monthEnd(key)) continue;
      await db.query('INSERT IGNORE INTO user_plus_pieces (user_id, piece, month) VALUES (?, ?, ?)', [userId, piece.code, key]);
    }
  }
  return { isPlus: plus.active, matches };
}

/** Pieza ganada que todavía no se le ha enseñado, o null. */
async function pendingPiece(db, userId) {
  const [[row]] = await db.query('SELECT piece FROM user_plus_pieces WHERE user_id = ? AND seen_at IS NULL ORDER BY earned_at, month LIMIT 1', [userId]);
  return MONTHLY_PIECES.find((piece) => piece.code === row?.piece) || null;
}

/** Todo lo de la pantalla "Pieza del mes", con el conjunto puesto para verla con lo suyo. */
export async function getMonthly(db, userId, now = new Date()) {
  const { isPlus, matches } = await syncMonthlyPieces(db, userId, { now });
  const [owned, pending, [rows]] = await Promise.all([
    getOwnedPieces(db, userId),
    isPlus ? pendingPiece(db, userId) : null,
    db.query('SELECT slot, active, plate, frame, paint, title, goal, counter FROM user_plus_looks WHERE user_id = ?', [userId]),
  ]);
  const { active, sets } = buildSets(rows);
  return {
    is_plus: isPlus,
    ...monthlyView({ now, owned, played: playedInMonth(matches, monthKey(now)) }),
    celebrate: pending,
    slot: active,
    set: sets[active - 1],
    look: publicLook(sets[active - 1]),
  };
}

/** Resumen para el vestuario: sus piezas y cómo va la de este mes. */
export async function getMonthlySummary(db, userId, now = new Date()) {
  const { matches } = await syncMonthlyPieces(db, userId, { now });
  const owned = await getOwnedPieces(db, userId);
  const { current, next } = monthlyView({ now, owned, played: playedInMonth(matches, monthKey(now)) });
  return { owned, current, next };
}

/** Tras un partido: la pieza recién ganada sin enseñar, o null. */
export async function newPieceAfterMatch(db, userId, startsAt) {
  const { isPlus } = await syncMonthlyPieces(db, userId, { months: [monthKey(startsAt)] });
  return isPlus ? pendingPiece(db, userId) : null;
}

export async function markPieceSeen(db, userId, code) {
  await db.query('UPDATE user_plus_pieces SET seen_at = NOW() WHERE user_id = ? AND piece = ? AND seen_at IS NULL', [userId, String(code || '')]);
}

/** Al publicar un acta. Un fallo con un jugador no afecta al resto. */
export async function syncMonthlyAfterMatch(db, matchId) {
  const [players] = await db.query(
    `SELECT mps.user_id, m.starts_at FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.match_id = ? AND mps.result IS NOT NULL AND ${activePlusSql('mps.user_id')}`,
    [matchId]
  );
  for (const player of players) {
    try {
      await syncMonthlyPieces(db, Number(player.user_id), { months: [monthKey(player.starts_at)] });
    } catch (error) {
      console.error('[plus pieza del mes]', { userId: player.user_id, matchId, error: error?.message || error });
    }
  }
}
