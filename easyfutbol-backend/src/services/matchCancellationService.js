import { pool } from '../config/db.js';
import { createSocialNotification } from './socialService.js';
import { releaseWaitlistHolds, sendWaitlistPushes } from './waitlistService.js';

const ASTURIAS_CITIES = ['avilés', 'aviles', 'oviedo', 'gijón', 'gijon', 'asturias'];

/**
 * El partido lo cancela o lo borra la organización: devuelve el 100% de los
 * EasyPass, libera la lista de espera y cancela las entradas.
 *
 * Debe ejecutarse dentro de una transacción y con el partido bloqueado. Se puede
 * repetir sin devolver dos veces: solo devuelve lo gastado menos lo ya devuelto.
 * Devuelve lo necesario para avisar tras el commit con notifyMatchCancelled.
 */
export async function refundCancelledMatch(conn, match, description) {
  const matchId = Number(match.id);
  const locationId = Number(
    match.location_id || (ASTURIAS_CITIES.includes(String(match.city || '').toLowerCase()) ? 2 : 1)
  );

  const [players] = await conn.query(
    `SELECT user_id FROM inscriptions
     WHERE match_id=? AND status IN ('pending','confirmed') AND user_id IS NOT NULL
     UNION
     SELECT assigned_user_id FROM inscriptions
     WHERE match_id=? AND status IN ('pending','confirmed') AND assigned_user_id IS NOT NULL`,
    [matchId, matchId]
  );
  // Los pagos directos con tarjeta no se reembolsan aquí: hay que hacerlo en Stripe.
  const [[card]] = await conn.query(
    `SELECT COUNT(*) AS total FROM inscriptions
     WHERE match_id=? AND status='confirmed' AND stripe_session_id IS NOT NULL`,
    [matchId]
  );

  // Primero se liberan las retenciones de la lista de espera (tienen su propio
  // spend/refund con event_id = partido), para que el cálculo de abajo no las cuente.
  const waitlistPushes = await releaseWaitlistHolds(conn, match, 'cancelled');

  // Lo que se debe a cada uno = EasyPass gastados en este partido menos lo ya devuelto.
  // No se usa inscriptions.payment_type porque la inscripción normal con EasyPass no lo guarda.
  const [buyers] = await conn.query(
    `SELECT user_id, -SUM(amount) AS owed
     FROM easypass_transactions
     WHERE event_id=? AND type IN ('spend', 'refund')
     GROUP BY user_id
     HAVING -SUM(amount) > 0`,
    [matchId]
  );

  for (const buyer of buyers) {
    const amount = Number(buyer.owed);
    await conn.query(
      `INSERT INTO user_easypass_balances (user_id, location_id, balance)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)`,
      [buyer.user_id, locationId, amount]
    );
    await conn.query(
      'UPDATE users SET easypass_balance = COALESCE(easypass_balance, 0) + ? WHERE id=?',
      [amount, buyer.user_id]
    );
    await conn.query(
      `INSERT INTO easypass_transactions (user_id, type, amount, description, event_id, created_at)
       VALUES (?, 'refund', ?, ?, ?, NOW())`,
      [buyer.user_id, amount, `${description}: devolución de ${amount} EasyPass`, matchId]
    );
  }

  await conn.query(
    `UPDATE match_waitlist SET status='expired', held_easypass=0, held_from_location=0
     WHERE match_id=? AND status IN ('waiting','offered')`,
    [matchId]
  );
  // Las entradas quedan canceladas: si siguieran activas, el jugador podría
  // cancelarlas después y recibir una segunda devolución.
  await conn.query(
    `UPDATE inscriptions SET status='cancelled' WHERE match_id=? AND status IN ('pending','confirmed')`,
    [matchId]
  );
  await conn.query('UPDATE matches SET spots_taken=0 WHERE id=?', [matchId]);

  const refundedIds = buyers.map((buyer) => Number(buyer.user_id));
  return {
    refundedIds,
    otherPlayerIds: players.map((player) => Number(player.user_id)).filter((id) => !refundedIds.includes(id)),
    waitlistPushes,
    cardPayments: Number(card.total),
  };
}

/** Avisos tras el commit. Un fallo al avisar no debe parecer un fallo al cancelar. */
export async function notifyMatchCancelled(match, result, { deleted = false } = {}) {
  const verb = deleted ? 'eliminado' : 'cancelado';
  const matchId = Number(match.id);
  await sendWaitlistPushes(result.waitlistPushes);

  const notify = (userId, body) => createSocialNotification(pool, {
    userId,
    type: 'match_cancelled',
    entityType: 'match',
    entityId: matchId,
    title: `Partido ${verb}`,
    body,
    data: { type: 'match_cancelled', screen: 'Home' },
    dedupeKey: `admin-match:${verb}:${matchId}:${userId}:${Date.now()}`,
  }).catch((error) => console.error('[MATCH CANCEL notify]', error?.message || error));

  const text = `${match.title} ha sido ${verb} por la organización.`;
  await Promise.all([
    ...result.refundedIds.map((userId) => notify(userId, `${text} Se te ha devuelto el EasyPass.`)),
    ...result.otherPlayerIds.map((userId) => notify(userId, text)),
  ]);
}

export function cancellationSummary(result, verb = 'cancelado') {
  const card = result.cardPayments > 0
    ? ` Hay ${result.cardPayments} entrada(s) pagada(s) con tarjeta: reembólsalas en Stripe.`
    : '';
  return `Partido ${verb}. ${result.refundedIds.length} jugador(es) reembolsado(s).${card}`;
}
