// Para regalar EasyPass hay que haber jugado antes al menos un partido. Evita crear
// cuentas nuevas solo para comprar con el descuento de la primera compra y pasarlo.
export const GIFT_NOT_PLAYED_CODE = 'GIFT_REQUIRES_MATCH';
export const GIFT_NOT_PLAYED_MSG = 'Podrás regalar EasyPass cuando hayas jugado tu primer partido.';

// Cuenta la plaza de quien juega (no la de quien la compró para otro) en partidos ya
// empezados y no cancelados, o cualquier partido con estadísticas registradas.
export async function canGiftEasyPass(db, userId) {
  const [[row]] = await db.query(
    `SELECT (
       EXISTS(
         SELECT 1 FROM inscriptions i JOIN matches m ON m.id = i.match_id
         WHERE COALESCE(i.assigned_user_id, i.user_id) = ?
           AND i.status IN ('confirmed','paid','active')
           AND m.status <> 'cancelled' AND m.starts_at < NOW()
       )
       OR EXISTS(SELECT 1 FROM match_player_stats WHERE user_id = ?)
     ) AS has_played`,
    [userId, userId]
  );
  return Number(row?.has_played) === 1;
}
