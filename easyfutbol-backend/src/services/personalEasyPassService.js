// El EasyPass comprado con el descuento de la primera compra es personal: ni se regala
// ni se pasa la plaza a otra persona. El saldo es un número único, así que en vez de
// marcar "cuál" es, exigimos que tras cada regalo o cesión su dueño siga teniendo en esa
// sede un EasyPass en saldo o una plaza para él reservada después de la compra. Cuando
// juega con una plaza suya, la condición queda cumplida para siempre.
export const PERSONAL_EASYPASS_CODE = 'PERSONAL_EASYPASS';
export const PERSONAL_GIFT_MSG = 'El EasyPass de tu primera compra con descuento es personal y no se puede regalar.';
export const PERSONAL_TICKET_MSG = 'Esta plaza está reservada con el EasyPass de primera compra con descuento, que es personal: solo puede jugarla quien lo compró.';

async function getDiscountedPurchase(db, userId) {
  try {
    const [[row]] = await db.query(
      `SELECT d.used_at, ep.location_id
       FROM easypass_first_pack_discounts d
       LEFT JOIN easypass_transactions et
         ON et.user_id = d.user_id AND et.type = 'purchase' AND BINARY et.payment_reference = BINARY d.stripe_session_id
       LEFT JOIN easypass_packs ep ON ep.id = et.pack_id
       WHERE d.user_id = ? AND d.status = 'used'
       LIMIT 1`,
      [userId]
    );
    return row || null;
  } catch (e) {
    // Sin la tabla no se ha podido vender ninguno con descuento.
    if (e?.code === 'ER_NO_SUCH_TABLE') return null;
    throw e;
  }
}

const MATCH_LOCATION = "COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END)";
const PAID_WITH_EASYPASS_AFTER = "i.status IN ('confirmed','paid','active') AND i.stripe_session_id IS NULL AND i.created_at >= ?";

async function keepsOwnSeat(db, userId, purchase, exceptInscriptionId = 0) {
  const [[row]] = await db.query(
    `SELECT i.id FROM inscriptions i JOIN matches m ON m.id = i.match_id
     WHERE i.user_id = ? AND COALESCE(i.assigned_user_id, i.user_id) = i.user_id
       AND ${PAID_WITH_EASYPASS_AFTER} AND i.id <> ?
       AND m.status <> 'cancelled' AND (? IS NULL OR ${MATCH_LOCATION} = ?)
     LIMIT 1`,
    [userId, purchase.used_at, exceptInscriptionId, purchase.location_id, purchase.location_id]
  );
  return Boolean(row);
}

async function balanceAt(db, userId, locationId) {
  const [[row]] = await db.query(
    'SELECT COALESCE(SUM(balance), 0) AS balance FROM user_easypass_balances WHERE user_id = ? AND (? IS NULL OR location_id = ?)',
    [userId, locationId, locationId]
  );
  return Number(row?.balance || 0);
}

/** Cuántos EasyPass de esa sede tiene que quedarse el usuario al regalar (0 o 1). */
export async function personalEasyPassInBalance(db, userId, locationId) {
  const purchase = await getDiscountedPurchase(db, userId);
  if (!purchase) return 0;
  if (purchase.location_id != null && Number(purchase.location_id) !== Number(locationId)) return 0;
  return (await keepsOwnSeat(db, userId, purchase)) ? 0 : 1;
}

/** ¿Puede ocupar esta plaza alguien distinto de quien la compró? */
export async function canShareTicket(db, inscriptionId) {
  const [[ticket]] = await db.query(
    `SELECT i.user_id, i.stripe_session_id, i.created_at, ${MATCH_LOCATION} AS location_id
     FROM inscriptions i JOIN matches m ON m.id = i.match_id WHERE i.id = ? LIMIT 1`,
    [inscriptionId]
  );
  if (!ticket || ticket.stripe_session_id) return true;
  const purchase = await getDiscountedPurchase(db, ticket.user_id);
  if (!purchase || new Date(ticket.created_at) < new Date(purchase.used_at)) return true;
  if (purchase.location_id != null && Number(purchase.location_id) !== Number(ticket.location_id)) return true;
  if (await keepsOwnSeat(db, ticket.user_id, purchase, inscriptionId)) return true;
  return (await balanceAt(db, ticket.user_id, purchase.location_id)) >= 1;
}
