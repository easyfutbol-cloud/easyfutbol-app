
import { Router } from 'express';
import crypto from 'crypto';
import Stripe from 'stripe';
import { pool } from '../config/db.js';
import { activePlusSql } from '../services/subscriptionService.js';
import { attachPlusLooks } from '../services/plusLookService.js';
import { getOptionalUser, requireAuth } from '../middlewares/auth.js';
import { canViewPrivateMatch, getWaitlistBookingBlock } from '../services/waitlistService.js';
import { applySitePromo, getSitePromo } from '../services/sitePromoService.js';

const stripeSecret = process.env.STRIPE_SECRET_KEY;
if (!stripeSecret) {
  throw new Error('Falta STRIPE_SECRET_KEY en el .env del backend');
}

const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });

const STRIPE_SUCCESS_URL = process.env.STRIPE_SUCCESS_URL || 'https://easyfutbol.es/pago-ok';
const STRIPE_CANCEL_URL = process.env.STRIPE_CANCEL_URL || 'https://easyfutbol.es/pago-cancelado';
const MAX_TICKETS_PER_PURCHASE = 8;

const router = Router();

const normalizeCity = (value = '') => String(value || '').trim().toLowerCase();

const getFallbackLocationFromCity = (city = '') => {
  const normalized = normalizeCity(city);
  if (['avilés', 'aviles', 'oviedo', 'gijón', 'gijon', 'asturias'].includes(normalized)) {
    return { id: 2, name: 'Asturias', slug: 'asturias' };
  }
  return { id: 1, name: 'Valladolid', slug: 'valladolid' };
};

const decorateMatchLocation = (row) => {
  const fallback = getFallbackLocationFromCity(row?.city);
  const locationId = Number(row?.location_id || row?.locationId || fallback.id);
  const locationName = row?.location_name || row?.locationName || fallback.name;
  const locationSlug = row?.location_slug || row?.locationSlug || fallback.slug;

  return {
    ...row,
    location_id: locationId,
    locationId,
    location_name: locationName,
    locationName,
    location_slug: locationSlug,
    locationSlug,
    easypass_cost: Number(row?.easypass_cost || 1),
    easyPassCost: Number(row?.easypass_cost || 1),
  };
};

const getLocationName = async (conn, locationId, fallbackName) => {
  const [[locationRow]] = await conn.query(
    `SELECT name FROM locations WHERE id = ? LIMIT 1`,
    [locationId]
  );
  return locationRow?.name || fallbackName;
};

router.get('/matches', async (req, res) => {
  try {
    const onlyOpen = req.query.only_open === '1';

    const [rows] = await pool.query(
      `SELECT m.id,
              m.title,
              m.city,
              COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END) AS location_id,
              COALESCE(l.name, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'Asturias' ELSE 'Valladolid' END) AS location_name,
              COALESCE(l.slug, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'asturias' ELSE 'valladolid' END) AS location_slug,
              m.starts_at,
              m.duration_min,
              m.price_eur,
              COALESCE(m.easypass_cost, 1) AS easypass_cost,
              m.capacity,
              m.spots_taken,
              m.status,
              COALESCE(m.has_aftergame, 0) AS has_aftergame,
              (m.capacity - m.spots_taken - (SELECT COUNT(*) FROM match_waitlist mw WHERE mw.match_id=m.id AND mw.status='offered' AND mw.offer_expires_at > NOW())) AS spots_remaining,
              CASE WHEN m.status = 'full' OR m.spots_taken + (SELECT COUNT(*) FROM match_waitlist mw WHERE mw.match_id=m.id AND mw.status='offered' AND mw.offer_expires_at > NOW()) >= m.capacity THEN 1 ELSE 0 END AS is_full,
              f.name AS field_name,
              f.address AS field_address,
              f.maps_url AS field_maps_url,
              f.image_url AS field_image_url,
              f.arrival_instructions AS field_arrival_instructions
       FROM matches m
       JOIN fields f ON f.id = m.field_id
       LEFT JOIN locations l ON l.id = m.location_id
       WHERE COALESCE(m.is_private, 0) = 0
       ${onlyOpen ? "AND m.status IN ('scheduled','open','full')" : ''}
       ORDER BY m.starts_at ASC`
    );

    const data = rows.map((row) => {
      const decorated = decorateMatchLocation(row);
      return {
        ...decorated,
        spots_remaining: Math.max(0, Number(row.spots_remaining) || 0),
        is_full: Number(row.is_full) === 1,
      };
    });

    return res.json({ ok: true, data });
  } catch (e) {
    console.error('Error listando partidos', e);
    return res.status(500).json({ ok: false, msg: 'Error listando partidos' });
  }
});

router.get('/matches/:id/attendees', async (req, res) => {
  try {
    const matchId = Number(req.params.id);

    if (!Number.isInteger(matchId) || matchId <= 0) {
      return res.status(400).json({ ok: false, msg: 'ID de partido inválido' });
    }

    const [[m]] = await pool.query('SELECT id FROM matches WHERE id=? LIMIT 1', [matchId]);
    if (!m) {
      return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    }

    const [rows] = await pool.query(
      `SELECT
              u.id AS user_id,
              u.name AS username,
              u.avatar_url,
              u.primary_position,
              ${activePlusSql('u.id')} AS is_plus,
              SUM(CASE WHEN i.ticket_type = 'white' THEN 1 ELSE 0 END) AS white_tickets,
              SUM(CASE WHEN i.ticket_type = 'black' THEN 1 ELSE 0 END) AS black_tickets,
              CASE
                WHEN SUM(CASE WHEN i.ticket_type = 'white' THEN 1 ELSE 0 END) > 0
                 AND SUM(CASE WHEN i.ticket_type = 'black' THEN 1 ELSE 0 END) > 0
                  THEN 'mixed'
                WHEN SUM(CASE WHEN i.ticket_type = 'white' THEN 1 ELSE 0 END) > 0
                  THEN 'white'
                WHEN SUM(CASE WHEN i.ticket_type = 'black' THEN 1 ELSE 0 END) > 0
                  THEN 'black'
                ELSE 'orange'
              END AS ticket_color
       FROM inscriptions i
       JOIN users u ON u.id = COALESCE(i.assigned_user_id, i.user_id)
       WHERE i.match_id=?
         AND TRIM(REPLACE(i.status, '.', '')) = 'confirmed'
       GROUP BY
         u.id,
         u.name,
         u.avatar_url,
         u.primary_position
       ORDER BY
         CASE ticket_color
           WHEN 'white' THEN 0
           WHEN 'black' THEN 1
           WHEN 'mixed' THEN 2
           ELSE 3
         END,
         u.name ASC`,
      [matchId]
    );

    await attachPlusLooks(pool, rows, 'user_id');
    return res.json({ ok: true, data: { attendees: rows } });
  } catch (e) {
    console.error('Error listando asistentes', e);
    return res.status(500).json({ ok: false, msg: 'Error listando asistentes' });
  }
});

router.get('/matches/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, msg: 'ID de partido inválido' });
    }

    const [rows] = await pool.query(
      `SELECT m.id,
              m.title,
              m.city,
              COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END) AS location_id,
              COALESCE(l.name, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'Asturias' ELSE 'Valladolid' END) AS location_name,
              COALESCE(l.slug, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'asturias' ELSE 'valladolid' END) AS location_slug,
              m.starts_at,
              m.duration_min,
              m.price_eur,
              COALESCE(m.easypass_cost, 1) AS easypass_cost,
              m.capacity,
              m.spots_taken,
              m.status,
              COALESCE(m.has_aftergame, 0) AS has_aftergame,
              COALESCE(m.is_private, 0) AS is_private,
              (m.capacity - m.spots_taken - (SELECT COUNT(*) FROM match_waitlist mw WHERE mw.match_id=m.id AND mw.status='offered' AND mw.offer_expires_at > NOW())) AS spots_remaining,
              CASE WHEN m.spots_taken + (SELECT COUNT(*) FROM match_waitlist mw WHERE mw.match_id=m.id AND mw.status='offered' AND mw.offer_expires_at > NOW()) >= m.capacity THEN 1 ELSE 0 END AS is_full,
              f.name AS field_name,
              f.address AS field_address,
              f.maps_url AS field_maps_url,
              f.image_url AS field_image_url,
              f.arrival_instructions AS field_arrival_instructions,
              CONCAT(mo.first_name, ' ', mo.last_name) AS organizer_name,
              mo.photo_url AS organizer_photo_url
       FROM matches m
       JOIN fields f ON f.id = m.field_id
       LEFT JOIN locations l ON l.id = m.location_id
       LEFT JOIN match_organizers mo ON mo.id = m.organizer_id
       WHERE m.id=?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    }

    if (Number(rows[0].is_private) === 1 && !await canViewPrivateMatch(pool, id, getOptionalUser(req))) {
      return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    }

    const match = decorateMatchLocation(rows[0]);
    match.spots_remaining = Math.max(0, Number(match.spots_remaining) || 0);
    match.is_full = Number(match.is_full) === 1;
    match.has_aftergame = Number(match.has_aftergame) === 1;
    match.is_admin = req.user?.role === 'admin';

    const capacity = Number(match.capacity) || 0;
    const perColorLimit = capacity ? Math.floor(capacity / 2) : 8;

    const [[whiteRow]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM inscriptions
       WHERE match_id=? AND ticket_type='white' AND status IN ('pending','confirmed')`,
      [id]
    );

    const [[blackRow]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM inscriptions
       WHERE match_id=? AND ticket_type='black' AND status IN ('pending','confirmed')`,
      [id]
    );

    match.white_remaining = Math.max(0, perColorLimit - (Number(whiteRow.count) || 0));
    match.black_remaining = Math.max(0, perColorLimit - (Number(blackRow.count) || 0));

    return res.json({ ok: true, data: match });
  } catch (e) {
    console.error('Error obteniendo partido', e);
    return res.status(500).json({ ok: false, msg: 'Error obteniendo partido' });
  }
});

router.post('/matches/:id/join-with-easypass', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const matchId = Number(req.params.id);
  const { ticketType, ticket_type, shirtColor, quantity } = req.body || {};
  const rawTicketType = ticketType || ticket_type || shirtColor || 'white';
  const finalTicketType = ['white', 'black'].includes(rawTicketType) ? rawTicketType : 'white';
  const safeQuantity = Math.max(1, Math.min(Number(quantity) || 1, MAX_TICKETS_PER_PURCHASE));

  console.log('POST /matches/:id/join-with-easypass LOCALIZADO', { userId, matchId, quantity: safeQuantity, ticketType: finalTicketType });

  if (!Number.isInteger(matchId) || matchId <= 0) {
    return res.status(400).json({ ok: false, msg: 'ID de partido inválido' });
  }

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[match]] = await conn.query(
      `SELECT id,
              title,
              city,
              COALESCE(location_id, CASE WHEN LOWER(city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END) AS location_id,
              COALESCE(easypass_cost, 1) AS easypass_cost,
              capacity,
              spots_taken,
              status,
              COALESCE(is_private, 0) AS is_private
       FROM matches
       WHERE id=?
       FOR UPDATE`,
      [matchId]
    );

    if (!match) {
      await conn.rollback();
      return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    }

    if (!['scheduled', 'open'].includes(match.status)) {
      await conn.rollback();
      return res.status(400).json({ ok: false, msg: 'El partido no está disponible' });
    }

    const bookingBlock = await getWaitlistBookingBlock(conn, match, userId);
    if (bookingBlock) {
      await conn.rollback();
      return res.status(bookingBlock.status).json({ ok: false, code: bookingBlock.code, msg: bookingBlock.msg });
    }

    const capacity = Number(match.capacity) || 0;
    const spotsTaken = Number(match.spots_taken) || 0;

    await conn.query(
      `UPDATE match_waitlist SET status='expired'
       WHERE match_id = ? AND status='offered' AND offer_expires_at <= NOW()`,
      [matchId]
    );
    const [[ownOffer]] = await conn.query(
      `SELECT id FROM match_waitlist
       WHERE match_id = ? AND user_id = ? AND status='offered' AND offer_expires_at > NOW()
       LIMIT 1 FOR UPDATE`,
      [matchId, userId]
    );
    const [[otherOffers]] = await conn.query(
      `SELECT COUNT(*) AS count FROM match_waitlist
       WHERE match_id = ? AND user_id <> ? AND status='offered' AND offer_expires_at > NOW()`,
      [matchId, userId]
    );
    const availableAfterReservedOffers = capacity - spotsTaken - Number(otherOffers?.count || 0);

    if (capacity <= 0 || availableAfterReservedOffers < safeQuantity) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        code: ownOffer ? 'WAITLIST_OFFER_LIMIT' : 'WAITLIST_RESERVED',
        msg: ownOffer
          ? 'Tu oferta de lista de espera permite reservar una plaza en este momento'
          : 'Las plazas libres están reservadas temporalmente para la lista de espera',
      });
    }

    const [[pendingAlready]] = await conn.query(
      `SELECT id FROM inscriptions
       WHERE user_id = ? AND match_id = ? AND status = 'pending'
       LIMIT 1`,
      [userId, matchId]
    );

    if (pendingAlready) {
      await conn.rollback();
      return res.status(400).json({ ok: false, msg: 'Tienes una inscripción pendiente para este partido' });
    }

    const [[colorRow]] = await conn.query(
      `SELECT COUNT(*) AS count
       FROM inscriptions
       WHERE match_id=? AND ticket_type=? AND status IN ('pending','confirmed')`,
      [matchId, finalTicketType]
    );

    const perColorLimit = capacity ? Math.floor(capacity / 2) : 8;
    const remainingForColor = perColorLimit - (Number(colorRow.count) || 0);

    if (remainingForColor <= 0 || safeQuantity > remainingForColor) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        msg: finalTicketType === 'white'
          ? 'No quedan plazas suficientes con camiseta blanca para este partido'
          : 'No quedan plazas suficientes con camiseta negra para este partido',
      });
    }

    const fallbackLocation = getFallbackLocationFromCity(match.city);
    const locationId = Number(match.location_id || fallbackLocation.id);
    const locationName = await getLocationName(conn, locationId, fallbackLocation.name);
    const totalEasyPassCost = Math.max(1, Number(match.easypass_cost || 1)) * safeQuantity;

    const [[balanceRow]] = await conn.query(
      `SELECT balance
       FROM user_easypass_balances
       WHERE user_id = ? AND location_id = ?
       FOR UPDATE`,
      [userId, locationId]
    );

    const currentLocationBalance = Number(balanceRow?.balance || 0);
    const [[globalBalanceRow]] = await conn.query(
      `SELECT u.easypass_balance AS global_balance,
              COALESCE((SELECT SUM(balance) FROM user_easypass_balances WHERE user_id=u.id), 0) AS located_balance
       FROM users u WHERE u.id=? LIMIT 1 FOR UPDATE`,
      [userId]
    );
    const universalBalance = Math.max(
      Number(globalBalanceRow?.global_balance || 0) - Number(globalBalanceRow?.located_balance || 0),
      0
    );
    const availableEasyPass = currentLocationBalance + universalBalance;
    if (availableEasyPass < totalEasyPassCost) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        msg: `No tienes EasyPass suficientes para este partido de ${locationName}.`,
        location_id: locationId,
        locationId,
        locationName,
        requiredEasyPass: totalEasyPassCost,
        currentEasyPass: availableEasyPass,
      });
    }

    const locationAmountToUse = Math.min(currentLocationBalance, totalEasyPassCost);
    if (locationAmountToUse > 0) {
      await conn.query(
        `UPDATE user_easypass_balances
         SET balance = balance - ?
         WHERE user_id = ? AND location_id = ?`,
        [locationAmountToUse, userId, locationId]
      );
    }

    await conn.query(
      `UPDATE users
       SET easypass_balance = GREATEST(COALESCE(easypass_balance, 0) - ?, 0)
       WHERE id = ?`,
      [totalEasyPassCost, userId]
    );

    // Cada plaza lleva su propio enlace para decidir quién juega (uno mismo,
    // o se manda el enlace a otra persona para que enlace su perfil).
    const inscriptionIds = [];
    const claimTokens = [];
    for (let i = 0; i < safeQuantity; i += 1) {
      const claimToken = crypto.randomBytes(16).toString('hex');
      const [insertRes] = await conn.query(
        `INSERT INTO inscriptions (user_id, match_id, status, ticket_type, claim_token)
         VALUES (?,?, 'confirmed', ?, ?)`,
        [userId, matchId, finalTicketType, claimToken]
      );
      inscriptionIds.push(insertRes.insertId);
      claimTokens.push(claimToken);
    }

    await conn.query(`UPDATE matches SET spots_taken = spots_taken + ? WHERE id = ?`, [safeQuantity, matchId]);

    if (ownOffer) {
      await conn.query(
        `UPDATE match_waitlist SET status='claimed', offer_expires_at=NULL
         WHERE id = ?`,
        [ownOffer.id]
      );
    }

    await conn.query(
      `INSERT INTO easypass_transactions
        (user_id, type, amount, description, event_id, payment_reference, created_at)
       VALUES (?, 'spend', ?, ?, ?, ?, NOW())`,
      [userId, -totalEasyPassCost, `Inscripción partido ${match.title || `#${matchId}`} - EasyPass ${locationName}`, matchId, `match_${matchId}_${userId}_${Date.now()}`]
    );

    await conn.commit();

    return res.json({
      ok: true,
      paidWithEasyPass: true,
      inscription_ids: inscriptionIds,
      inscription_id: inscriptionIds[0] || null,
      tickets: claimTokens.map((claim_token, index) => ({ inscription_id: inscriptionIds[index], claim_token })),
      easyPassSpent: totalEasyPassCost,
      location_id: locationId,
      locationId,
      locationName,
      msg: safeQuantity > 1 ? `Has reservado ${safeQuantity} plazas usando ${totalEasyPassCost} EasyPass de ${locationName}` : `Te has apuntado usando ${totalEasyPassCost} EasyPass de ${locationName}`,
    });
  } catch (e) {
    await conn.rollback();
    console.error('Error apuntándose con EasyPass por localización', e);
    return res.status(500).json({ ok: false, msg: 'Error apuntándose con EasyPass' });
  } finally {
    conn.release();
  }
});

router.post('/matches/:id/pay', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const matchId = Number(req.params.id);
  const { ticketType, quantity } = req.body || {};
  const finalTicketType = ['white', 'black'].includes(ticketType) ? ticketType : 'white';
  const safeQuantity = Math.max(1, Math.min(Number(quantity) || 1, MAX_TICKETS_PER_PURCHASE));

  if (!Number.isInteger(matchId) || matchId <= 0) {
    return res.status(400).json({ ok: false, msg: 'ID de partido inválido' });
  }

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[match]] = await conn.query(
      `SELECT id,
              title,
              city,
              COALESCE(location_id, CASE WHEN LOWER(city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END) AS location_id,
              starts_at,
              price_eur,
              COALESCE(easypass_cost, 1) AS easypass_cost,
              capacity,
              spots_taken,
              status,
              COALESCE(is_private, 0) AS is_private
       FROM matches
       WHERE id=?
       FOR UPDATE`,
      [matchId]
    );

    if (!match) {
      await conn.rollback();
      return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    }

    if (!['scheduled', 'open'].includes(match.status)) {
      await conn.rollback();
      return res.status(400).json({ ok: false, msg: 'El partido no está disponible para pago' });
    }

    const bookingBlock = await getWaitlistBookingBlock(conn, match, userId);
    if (bookingBlock) {
      await conn.rollback();
      return res.status(bookingBlock.status).json({ ok: false, code: bookingBlock.code, msg: bookingBlock.msg });
    }

    const capacity = Number(match.capacity) || 0;
    const spotsTaken = Number(match.spots_taken) || 0;

    if (capacity <= 0 || spotsTaken >= capacity || spotsTaken + safeQuantity > capacity) {
      await conn.rollback();
      return res.status(400).json({ ok: false, msg: 'No hay plazas suficientes para este partido' });
    }

    const price = Number(match.price_eur ?? 0);
    const fallbackLocation = getFallbackLocationFromCity(match.city);
    const locationId = Number(match.location_id || fallbackLocation.id);
    const locationName = await getLocationName(conn, locationId, fallbackLocation.name);

    const [[colorRow]] = await conn.query(
      `SELECT COUNT(*) AS count
       FROM inscriptions
       WHERE match_id=? AND ticket_type=? AND status IN ('pending','confirmed')`,
      [matchId, finalTicketType]
    );

    const perColorLimit = capacity ? Math.floor(capacity / 2) : 8;
    const remainingForColor = perColorLimit - (Number(colorRow.count) || 0);

    if (remainingForColor <= 0 || safeQuantity > remainingForColor) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        msg: finalTicketType === 'white'
          ? 'No quedan plazas suficientes con camiseta blanca para este partido'
          : 'No quedan plazas suficientes con camiseta negra para este partido',
      });
    }

    if (!Number.isFinite(price) || price <= 0) {
      await conn.rollback();
      return res.status(400).json({
        ok: false,
        msg: `Este partido se paga con EasyPass de ${locationName}. Usa la inscripción con EasyPass.`,
        location_id: locationId,
        locationId,
        locationName,
      });
    }

    const [insertRes] = await conn.query(
      `INSERT INTO inscriptions (user_id, match_id, status, ticket_type)
       VALUES (?,?, 'pending', ?)`,
      [userId, matchId, finalTicketType]
    );
    const inscriptionId = insertRes.insertId;

    const sitePromo = getSitePromo();
    const unitAmountCents = applySitePromo(Math.round(price * 100), sitePromo);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          quantity: safeQuantity,
          price_data: {
            currency: 'eur',
            unit_amount: unitAmountCents,
            product_data: {
              name: finalTicketType === 'white'
                ? (match.title || 'Partido EasyFutbol') + ' · Camiseta blanca' + (sitePromo.active ? ` · ${sitePromo.label} −${sitePromo.percent}%` : '')
                : (match.title || 'Partido EasyFutbol') + ' · Camiseta negra' + (sitePromo.active ? ` · ${sitePromo.label} −${sitePromo.percent}%` : ''),
              description: `${match.city || ''} · ${new Date(match.starts_at).toLocaleString('es-ES')}`.trim(),
            },
          },
        },
      ],
      metadata: {
        match_id: String(matchId),
        user_id: String(userId),
        inscription_id: String(inscriptionId),
        ticket_type: finalTicketType,
        quantity: String(safeQuantity),
        location_id: String(locationId),
        locationName: String(locationName),
        sitePromo: sitePromo.active ? '1' : '',
        sitePromoPercent: String(sitePromo.percent),
      },
      success_url: STRIPE_SUCCESS_URL,
      cancel_url: STRIPE_CANCEL_URL,
    });

    await conn.query(`UPDATE inscriptions SET stripe_session_id=? WHERE id=?`, [session.id, inscriptionId]);
    await conn.commit();

    return res.json({ ok: true, checkoutUrl: session.url });
  } catch (e) {
    await conn.rollback();
    console.error('Error iniciando pago', e);
    return res.status(500).json({ ok: false, msg: 'Error iniciando pago' });
  } finally {
    conn.release();
  }
});

export default router;
