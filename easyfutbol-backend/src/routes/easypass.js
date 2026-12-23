import express from 'express';
import Stripe from 'stripe';
import { pool } from '../config/db.js';
import * as authMiddleware from '../middlewares/auth.js';
import { getPlusFairPlayStatus } from '../services/plusFairPlayService.js';
import { getUserEntitlements } from '../services/subscriptionService.js';
import { createSocialNotification } from '../services/socialService.js';
import { getPackPricing, getValladolidPackCampaign } from '../services/easypassCampaignService.js';
import { canGiftEasyPass, GIFT_NOT_PLAYED_CODE, GIFT_NOT_PLAYED_MSG } from '../services/giftEligibilityService.js';
import { PERSONAL_EASYPASS_CODE, PERSONAL_GIFT_MSG, personalEasyPassInBalance } from '../services/personalEasyPassService.js';
import { getSitePromo, serializeSitePromo } from '../services/sitePromoService.js';

const requireAuth =
  authMiddleware.default ||
  authMiddleware.requireAuth ||
  authMiddleware.auth;

if (!requireAuth) {
  throw new Error("No se pudo resolver el middleware de auth desde ../middlewares/auth.js");
}

const router = express.Router();

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

const APP_BASE_URL =
  process.env.APP_BASE_URL ||
  process.env.FRONTEND_URL ||
  'https://easyfutbol.es';

async function getSubscriptionDiscount(userId) {
  try {
    const entitlements=await getUserEntitlements(pool,userId);
    const percent=entitlements.benefits_active ? Number(entitlements.benefits?.easypass_discount_percent || 0) : 0;
    return { percent,plan:entitlements.plan,isActive:percent>0 };
  } catch {
    const status=await getPlusFairPlayStatus(pool,userId);
    return { percent:status.eligible ? 10 : 0,plan:status.eligible ? 'plus' : null,isActive:status.eligible };
  }
}

async function getFirstPackDiscountRow(userId) {
  try {
    const [[row]] = await pool.query(
      'SELECT stripe_session_id, status FROM easypass_first_pack_discounts WHERE user_id=? LIMIT 1',
      [userId]
    );
    return { row: row || null, used: row?.status === 'used' };
  } catch (e) {
    // Sin la tabla (migración pendiente) no podemos limitarlo a una vez: no lo ofrecemos.
    console.error('[FIRST PACK DISCOUNT]', e?.message || e);
    return { row: null, used: true };
  }
}

// Descuento personal de un solo uso (tabla user_purchase_discounts). Sin la tabla
// (migración pendiente) no se ofrece nada.
async function getPersonalDiscountRow(userId) {
  try {
    const [[row]] = await pool.query(
      `SELECT id, percent, status, stripe_session_id
       FROM user_purchase_discounts
       WHERE user_id=?
         AND status IN ('available','pending')
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY percent DESC, id ASC
       LIMIT 1`,
      [userId]
    );
    return row ? { ...row, active: true, percent: Number(row.percent) } : null;
  } catch (e) {
    console.error('[PERSONAL DISCOUNT]', e?.message || e);
    return null;
  }
}

/**
 * Sedes disponibles para EasyPass
 */
router.get('/locations', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, slug
       FROM locations
       WHERE active = 1
       ORDER BY id ASC`
    );

    return res.json({
      ok: true,
      data: rows.map((row) => ({
        id: Number(row.id),
        name: row.name,
        slug: row.slug,
      })),
    });
  } catch (e) {
    console.error('[GET /locations]', e);
    return res.status(500).json({ ok:false, msg:'Error obteniendo sedes EasyPass' });
  }
});

/**
 * Packs de EasyPass disponibles
 */
router.get('/packs', requireAuth, async (req, res) => {
  try {
    const discount = await getSubscriptionDiscount(req.user.id);
    const firstPack = await getFirstPackDiscountRow(req.user.id);
    const personalDiscount = await getPersonalDiscountRow(req.user.id);
    const sitePromo = getSitePromo();
    const requestedLocationId = Number(req.query.location_id || req.query.locationId || 1);
    const locationId = Number.isInteger(requestedLocationId) && requestedLocationId > 0
      ? requestedLocationId
      : 1;

    const [[location]] = await pool.query(
      `SELECT id, name, slug
       FROM locations
       WHERE id = ?
         AND active = 1
       LIMIT 1`,
      [locationId]
    );

    if (!location) {
      return res.status(404).json({ ok:false, msg:'Sede no encontrada' });
    }

    const [rows] = await pool.query(
      `SELECT ep.id, ep.location_id, ep.name, ep.credits AS easyPassAmount, ep.price_cents,
              l.slug AS locationSlug
       FROM easypass_packs ep
       INNER JOIN locations l ON l.id = ep.location_id
       WHERE ep.is_active = 1
         AND ep.location_id = ?
       ORDER BY ep.credits ASC`,
      [locationId]
    );

    return res.json({
      ok: true,
      location: {
        id: Number(location.id),
        name: location.name,
        slug: location.slug,
      },
      is_plus: discount.isActive,
      subscription_plan:discount.plan,
      discount_percent:discount.percent,
      site_promo: serializeSitePromo(sitePromo),
      personal_discount: personalDiscount ? { active: true, percent: personalDiscount.percent } : { active: false },
      data: rows.map((row) => {
        const campaign = getValladolidPackCampaign(row);
        const pricing = getPackPricing(row, { subscriptionPercent: discount.percent, firstPackDiscountUsed: firstPack.used, sitePromo, personalDiscount });
        return {
          ...row,
          id: Number(row.id),
          location_id: Number(row.location_id),
          locationId: Number(row.location_id),
          easyPassAmount: Number(row.easyPassAmount || 0),
          credits: Number(row.easyPassAmount || 0),
          original_price_cents: pricing.originalPriceCents,
          regular_price_cents: pricing.regularPriceCents,
          price_cents: pricing.priceCents,
          plus_discount_applied: pricing.subscriptionDiscountApplied,
          first_pack_discount_applied: pricing.firstPackDiscountApplied,
          first_pack_discount_percent: pricing.firstPackDiscountPercent,
          site_promo_applied: pricing.sitePromoApplied,
          site_promo_percent: pricing.sitePromoPercent,
          personal_discount_applied: pricing.personalDiscountApplied,
          personal_discount_percent: pricing.personalDiscountPercent,
          campaign_discount_applied: false,
          promotion_code_available: campaign.active && !pricing.firstPackDiscountApplied && !pricing.sitePromoApplied && !pricing.personalDiscountApplied,
          discount_percent: discount.percent,
          subscription_discount_percent: discount.percent,
        };
      }),
    });
  } catch (e) {
    console.error('[GET /packs]', e);
    return res.status(500).json({ ok:false, msg:'Error obteniendo packs EasyPass' });
  }
});

/**
 * Historial de movimientos de EasyPass del usuario autenticado
 */
router.get('/me/credits/history', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;

    const [rows] = await pool.query(
      `SELECT et.id,et.type,et.amount,et.description,et.event_id,et.pack_id,et.payment_reference,et.created_at,
              ep.name pack_name,ep.credits pack_credits,ep.is_active pack_active,
              COALESCE(pl.name,ml.name,gl.name) location_name,COALESCE(ep.location_id,m.location_id,g.location_id) location_id,m.title match_title
       FROM easypass_transactions et
       LEFT JOIN easypass_packs ep ON ep.id=et.pack_id LEFT JOIN locations pl ON pl.id=ep.location_id
       LEFT JOIN matches m ON m.id=et.event_id LEFT JOIN locations ml ON ml.id=m.location_id
       -- Los regalos guardan la sede en easypass_gifts; el movimiento la enlaza como 'gift:<id>'.
       LEFT JOIN easypass_gifts g ON et.type IN ('gift_sent','gift_received') AND et.payment_reference=CONCAT('gift:',g.id)
       LEFT JOIN locations gl ON gl.id=g.location_id
       WHERE et.user_id = ?
       ORDER BY et.created_at DESC
       LIMIT 100`,
      [userId]
    );

    return res.json({
      ok: true,
      data: rows.map((row) => {
        const amount=Number(row.amount||0),type=String(row.type||'');
        const copy=type==='purchase'?['Compra de EasyPass',row.pack_name||'Pack comprado']
          :type==='spend'?['Reserva de partido',row.match_title||'EasyPass utilizado para jugar']
          :type==='refund'?['Devolución',row.match_title?`Cancelación de ${row.match_title}`:'EasyPass devuelto']
          :type==='gift_sent'?['EasyPass regalado',row.description||'Transferencia enviada a un amigo']
          :type==='gift_received'?['Regalo recibido',row.description||'EasyPass recibido de un amigo']
          :type.includes('grant')?['Beneficio de suscripción','EasyPass mensual incluido en tu plan']
          :amount>0?['Bonificación','EasyPass añadido a tu cuenta']:['Ajuste de saldo','Movimiento de EasyPass'];
        return {...row,amount,easyPassAmount:amount,event_id:row.event_id?Number(row.event_id):null,pack_id:row.pack_id?Number(row.pack_id):null,
          location_id:row.location_id?Number(row.location_id):null,title:copy[0],explanation:copy[1],direction:amount>=0?'in':'out',can_repeat:Boolean(row.pack_id&&row.pack_active),
        };
      }),
    });
  } catch (e) {
    console.error('[GET /me/credits/history]', e);
    return res.status(500).json({ ok:false, msg:'Error obteniendo movimientos EasyPass' });
  }
});

/**
 * ¿Puede regalar EasyPass? La app lo consulta antes de abrir el regalo.
 */
router.get('/me/credits/gift/eligibility', requireAuth, async (req, res) => {
  try {
    const canGift = await canGiftEasyPass(pool, Number(req.user.id));
    if (!canGift) return res.json({ ok: true, can_gift: false, reserved: 0, msg: GIFT_NOT_PLAYED_MSG });
    // Con sede: cuántos EasyPass de su saldo no se pueden regalar (el de primera compra).
    const locationId = Number(req.query.location_id);
    const reserved = locationId > 0 ? await personalEasyPassInBalance(pool, Number(req.user.id), locationId) : 0;
    return res.json({ ok: true, can_gift: true, reserved, msg: reserved ? PERSONAL_GIFT_MSG : null });
  } catch (e) {
    console.error('[GIFT ELIGIBILITY]', e);
    return res.status(500).json({ ok: false, msg: 'No se pudo comprobar si puedes regalar' });
  }
});

/**
 * Regalar EasyPass de una sede a una amistad aceptada (hay que haber jugado antes).
 */
router.post('/me/credits/gift', requireAuth, async (req,res) => {
  const senderId=Number(req.user.id);
  const recipientId=Number(req.body?.recipient_id);
  const locationId=Number(req.body?.location_id);
  const amount=Number(req.body?.amount);
  const requestKey=String(req.body?.request_key||'').trim().slice(0,80);
  if(!Number.isInteger(recipientId)||recipientId<=0||recipientId===senderId)return res.status(400).json({ok:false,msg:'Destinatario no válido'});
  if(!Number.isInteger(locationId)||locationId<=0)return res.status(400).json({ok:false,msg:'Sede no válida'});
  if(!Number.isInteger(amount)||amount<1||amount>20)return res.status(400).json({ok:false,msg:'Puedes regalar entre 1 y 20 EasyPass'});
  if(requestKey.length<12)return res.status(400).json({ok:false,msg:'Identificador de transferencia no válido'});

  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Lo primero: así el resto de lecturas ya ven lo que otro regalo o cesión acabe de guardar.
    const [lockedUsers]=await conn.query('SELECT id,name FROM users WHERE id IN (?,?) ORDER BY id FOR UPDATE',[senderId,recipientId]);
    const [[existing]]=await conn.query('SELECT id FROM easypass_gifts WHERE request_key=? AND sender_id=?',[requestKey,senderId]);
    if(existing){await conn.commit();return res.json({ok:true,already_processed:true,gift_id:Number(existing.id)});}
    if(!await canGiftEasyPass(conn,senderId)){await conn.rollback();return res.status(403).json({ok:false,code:GIFT_NOT_PLAYED_CODE,msg:GIFT_NOT_PLAYED_MSG});}
    const [[friendship]]=await conn.query(
      `SELECT id FROM friendships WHERE status='accepted' AND user_low_id=LEAST(?,?) AND user_high_id=GREATEST(?,?) LIMIT 1`,
      [senderId,recipientId,senderId,recipientId]
    );
    if(!friendship){await conn.rollback();return res.status(403).json({ok:false,msg:'Solo puedes regalar EasyPass a tus amigos'});}
    const [[location]]=await conn.query('SELECT id,name FROM locations WHERE id=? AND active=1 LIMIT 1',[locationId]);
    if(!location){await conn.rollback();return res.status(404).json({ok:false,msg:'Sede no encontrada'});}
    const sender=lockedUsers.find(user=>Number(user.id)===senderId);
    const recipient=lockedUsers.find(user=>Number(user.id)===recipientId);
    if(!recipient){await conn.rollback();return res.status(404).json({ok:false,msg:'Usuario no encontrado'});}
    const [[balance]]=await conn.query('SELECT balance FROM user_easypass_balances WHERE user_id=? AND location_id=? FOR UPDATE',[senderId,locationId]);
    const currentBalance=Number(balance?.balance||0);
    if(currentBalance<amount){await conn.rollback();return res.status(409).json({ok:false,msg:`No tienes ${amount} EasyPass disponibles en ${location.name}`});}
    const giftable=currentBalance-await personalEasyPassInBalance(conn,senderId,locationId);
    if(giftable<amount){await conn.rollback();return res.status(403).json({ok:false,code:PERSONAL_EASYPASS_CODE,giftable:Math.max(giftable,0),msg:giftable>0?`${PERSONAL_GIFT_MSG} Puedes regalar hasta ${giftable}.`:PERSONAL_GIFT_MSG});}

    const [giftResult]=await conn.query(
      'INSERT INTO easypass_gifts(request_key,sender_id,recipient_id,location_id,amount) VALUES (?,?,?,?,?)',
      [requestKey,senderId,recipientId,locationId,amount]
    );
    await conn.query('UPDATE user_easypass_balances SET balance=balance-? WHERE user_id=? AND location_id=?',[amount,senderId,locationId]);
    await conn.query(
      `INSERT INTO user_easypass_balances(user_id,location_id,balance) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE balance=balance+VALUES(balance)`,
      [recipientId,locationId,amount]
    );
    await conn.query('UPDATE users SET easypass_balance=GREATEST(COALESCE(easypass_balance,0)-?,0) WHERE id=?',[amount,senderId]);
    await conn.query('UPDATE users SET easypass_balance=COALESCE(easypass_balance,0)+? WHERE id=?',[amount,recipientId]);
    await conn.query(
      `INSERT INTO easypass_transactions(user_id,type,amount,description,payment_reference,created_at)
       VALUES (?,'gift_sent',?,? ,?,NOW()),(?,'gift_received',?,?,?,NOW())`,
      [senderId,-amount,`Para ${recipient.name} · ${location.name}`,`gift:${giftResult.insertId}`,recipientId,amount,`De ${sender.name} · ${location.name}`,`gift:${giftResult.insertId}`]
    );
    await conn.commit();
    try {
      await createSocialNotification(pool, {
        userId: recipientId,
        actorId: senderId,
        type: 'easypass_gift',
        entityType: 'easypass_gift',
        entityId: Number(giftResult.insertId),
        title: 'Has recibido EasyPass',
        body: `${sender.name} te ha regalado ${amount} EasyPass de ${location.name}.`,
        data: { screen: 'EasyPass', locationId, giftId: Number(giftResult.insertId) },
        dedupeKey: `easypass-gift:${giftResult.insertId}`,
      });
    } catch (notificationError) {
      console.error('[EASYPASS GIFT NOTIFICATION]', notificationError?.message || notificationError);
    }
    res.status(201).json({ok:true,gift_id:Number(giftResult.insertId),balance:currentBalance-amount,msg:`Has regalado ${amount} EasyPass a ${recipient.name}`});
  } catch(error) {
    await conn.rollback();
    if(error?.code==='ER_DUP_ENTRY')return res.json({ok:true,already_processed:true});
    console.error('[EASYPASS GIFT]',error);
    res.status(500).json({ok:false,msg:'No se pudo completar el regalo'});
  } finally { conn.release(); }
});

/**
 * Crear checkout de Stripe para comprar un pack EasyPass
 */
router.post('/packs/:id/checkout', requireAuth, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(500).json({ ok:false, msg:'Stripe no está configurado en el backend' });
    }

    const userId = req.user.id;
    const packId = Number(req.params.id);

    if (!Number.isInteger(packId) || packId <= 0) {
      return res.status(400).json({ ok:false, msg:'Pack inválido' });
    }

    const [[pack]] = await pool.query(
      `SELECT ep.id, ep.location_id, ep.name, ep.credits AS easyPassAmount, ep.price_cents, ep.is_active,
              l.name AS locationName, l.slug AS locationSlug
       FROM easypass_packs ep
       LEFT JOIN locations l ON l.id = ep.location_id
       WHERE ep.id = ?
       LIMIT 1`,
      [packId]
    );

    if (!pack || Number(pack.is_active) !== 1) {
      return res.status(404).json({ ok:false, msg:'Pack no encontrado' });
    }

    const discount = await getSubscriptionDiscount(userId);
    const campaign = getValladolidPackCampaign(pack);
    const firstPack = await getFirstPackDiscountRow(userId);
    let personalDiscount = await getPersonalDiscountRow(userId);
    const sitePromo = getSitePromo();
    let firstPackUsed = firstPack.used;
    let pricing = getPackPricing(pack, { subscriptionPercent: discount.percent, firstPackDiscountUsed: firstPackUsed, sitePromo, personalDiscount });

    // Un solo checkout abierto con el descuento por usuario: caducamos el anterior
    // para que no se puedan pagar dos a mitad de precio. Si el anterior ya se
    // pagó (webhook aún en camino), el descuento está gastado.
    const previousSessionId = firstPack.row?.status === 'pending' ? firstPack.row.stripe_session_id : null;
    if (pricing.firstPackDiscountApplied && previousSessionId) {
      try {
        const previous = await stripe.checkout.sessions.retrieve(previousSessionId);
        if (previous.status === 'complete') {
          firstPackUsed = true;
          pricing = getPackPricing(pack, { subscriptionPercent: discount.percent, firstPackDiscountUsed: firstPackUsed, sitePromo, personalDiscount });
        } else if (previous.status === 'open') {
          await stripe.checkout.sessions.expire(previousSessionId);
        }
      } catch (e) {
        console.error('[FIRST PACK DISCOUNT expire]', e?.message || e);
      }
    }

    // Lo mismo con el descuento personal: un solo checkout abierto con él.
    const previousPersonalSessionId = personalDiscount?.status === 'pending' ? personalDiscount.stripe_session_id : null;
    if (pricing.personalDiscountApplied && previousPersonalSessionId) {
      try {
        const previous = await stripe.checkout.sessions.retrieve(previousPersonalSessionId);
        if (previous.status === 'complete') {
          personalDiscount = null;
          pricing = getPackPricing(pack, { subscriptionPercent: discount.percent, firstPackDiscountUsed: firstPackUsed, sitePromo });
        } else if (previous.status === 'open') {
          await stripe.checkout.sessions.expire(previousPersonalSessionId);
        }
      } catch (e) {
        console.error('[PERSONAL DISCOUNT expire]', e?.message || e);
      }
    }

    // Los códigos también valen con Plus (Stripe los aplica sobre el precio ya
    // rebajado), pero no sobre el 50% del primer EasyPass ni durante la promo general.
    const allowValladolidPromotionCode = campaign.active && !pricing.firstPackDiscountApplied && !pricing.sitePromoApplied && !pricing.personalDiscountApplied;
    const displayedPriceCents = pricing.priceCents;
    const appliedSubscriptionPercent = pricing.subscriptionDiscountApplied ? discount.percent : 0;

    const baseUrl = String(APP_BASE_URL || 'https://easyfutbol.es').replace(/\/$/, '');
    const successUrl = `${baseUrl}/pago-ok/?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/pago-cancelado/`;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      ...(allowValladolidPromotionCode ? { allow_promotion_codes: true } : {}),
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: `${pack.name || `${Number(pack.easyPassAmount || 0)} EasyPass`}${pricing.sitePromoApplied ? ` · ${sitePromo.label} −${pricing.sitePromoPercent}%` : ''}${pricing.personalDiscountApplied ? ` · Descuento −${pricing.personalDiscountPercent}%` : ''}`,
              description: `Pack de ${Number(pack.easyPassAmount || 0)} EasyPass - ${pack.locationName || 'EasyFutbol'}`,
            },
            unit_amount: displayedPriceCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId: String(userId),
        packId: String(pack.id),
        packEasyPassAmount: String(Number(pack.easyPassAmount || 0)),
        locationId: String(pack.location_id || 1),
        locationSlug: String(pack.locationSlug || 'valladolid'),
        kind: 'easypass_pack',
        subscriptionPlan:discount.plan || '',
        subscriptionDiscountPercent:String(appliedSubscriptionPercent),
        plusDiscountPercent:String(appliedSubscriptionPercent),
        firstPackDiscount: pricing.firstPackDiscountApplied ? '1' : '',
        firstPackDiscountPercent: String(pricing.firstPackDiscountPercent),
        sitePromo: pricing.sitePromoApplied ? '1' : '',
        sitePromoPercent: String(pricing.sitePromoPercent),
        personalDiscount: pricing.personalDiscountApplied ? '1' : '',
        personalDiscountId: pricing.personalDiscountApplied ? String(personalDiscount.id) : '',
        personalDiscountPercent: String(pricing.personalDiscountPercent),
        campaign: allowValladolidPromotionCode ? 'valladolid_promotion_code' : '',
        campaignDiscountPercent: allowValladolidPromotionCode ? String(campaign.percent) : '0',
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    if (pricing.firstPackDiscountApplied) {
      await pool.query(
        `INSERT INTO easypass_first_pack_discounts (user_id, stripe_session_id, status)
         VALUES (?, ?, 'pending')
         ON DUPLICATE KEY UPDATE stripe_session_id = IF(status = 'pending', VALUES(stripe_session_id), stripe_session_id)`,
        [userId, session.id]
      );
    }

    if (pricing.personalDiscountApplied) {
      await pool.query(
        `UPDATE user_purchase_discounts SET status='pending', stripe_session_id=? WHERE id=? AND status<>'used'`,
        [session.id, personalDiscount.id]
      );
    }

    return res.json({
      ok: true,
      url: session.url,
      checkout_url: session.url,
      session_id: session.id,
      pack: {
        id: Number(pack.id),
        location_id: Number(pack.location_id || 1),
        locationId: Number(pack.location_id || 1),
        locationName: pack.locationName || null,
        name: pack.name,
        easyPassAmount: Number(pack.easyPassAmount || 0),
        credits: Number(pack.easyPassAmount || 0),
        original_price_cents: pricing.originalPriceCents,
        regular_price_cents: pricing.regularPriceCents,
        price_cents: displayedPriceCents,
        plus_discount_applied:pricing.subscriptionDiscountApplied,
        first_pack_discount_applied:pricing.firstPackDiscountApplied,
        first_pack_discount_percent:pricing.firstPackDiscountPercent,
        site_promo_applied:pricing.sitePromoApplied,
        site_promo_percent:pricing.sitePromoPercent,
        personal_discount_applied:pricing.personalDiscountApplied,
        personal_discount_percent:pricing.personalDiscountPercent,
        campaign_discount_applied:false,
        promotion_code_available:allowValladolidPromotionCode,
        subscription_plan:discount.plan,
        subscription_discount_percent:appliedSubscriptionPercent,
        discount_percent:appliedSubscriptionPercent,
      },
    });
  } catch (e) {
    console.error('[POST /packs/:id/checkout]', e);
    return res.status(500).json({ ok:false, msg:'Error creando checkout de EasyPass' });
  }
});

/**
 * Confirmación manual temporal para pruebas sin depender del webhook de Stripe
 */
router.post('/packs/:id/confirm', requireAuth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const userId = req.user.id;
    const packId = Number(req.params.id);
    const paymentReference = req.body?.payment_reference || `manual_${Date.now()}`;

    if (!Number.isInteger(packId) || packId <= 0) {
      return res.status(400).json({ ok:false, msg:'Pack inválido' });
    }

    await conn.beginTransaction();

    const [[existingTx]] = await conn.query(
      `SELECT id
       FROM easypass_transactions
       WHERE user_id=?
         AND type='purchase'
         AND pack_id=?
         AND payment_reference=?
       LIMIT 1`,
      [userId, packId, paymentReference]
    );

    if (existingTx) {
      await conn.rollback();
      return res.json({ ok:true, alreadyProcessed:true });
    }

    const [[pack]] = await conn.query(
      `SELECT ep.id, ep.location_id, ep.name, ep.credits AS easyPassAmount, ep.is_active,
              l.name AS locationName, l.slug AS locationSlug
       FROM easypass_packs ep
       LEFT JOIN locations l ON l.id = ep.location_id
       WHERE ep.id=?
       LIMIT 1`,
      [packId]
    );

    if (!pack || Number(pack.is_active) !== 1) {
      await conn.rollback();
      return res.status(404).json({ ok:false, msg:'Pack no encontrado' });
    }

    const easyPassAmount = Number(pack.easyPassAmount || 0);

    const locationId = Number(pack.location_id || 1);
    const locationName = pack.locationName || (locationId === 2 ? 'Asturias' : 'Valladolid');

    await conn.query(
      `INSERT INTO user_easypass_balances (user_id, location_id, balance)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)`,
      [userId, locationId, easyPassAmount]
    );

    await conn.query(
      `UPDATE users
       SET easypass_balance = COALESCE(easypass_balance, 0) + ?
       WHERE id = ?`,
      [easyPassAmount, userId]
    );

    await conn.query(
      `INSERT INTO easypass_transactions
        (user_id, type, amount, description, pack_id, payment_reference, created_at)
       VALUES (?, 'purchase', ?, ?, ?, ?, NOW())`,
      [userId, easyPassAmount, `Compra pack ${pack.name || `#${packId}`} - ${locationName}`, packId, paymentReference]
    );

    const [[updatedUser]] = await conn.query(
      'SELECT easypass_balance AS easyPassBalance FROM users WHERE id=? LIMIT 1',
      [userId]
    );

    await conn.commit();

    return res.json({
      ok: true,
      alreadyProcessed: false,
      easyPassAmountAdded: easyPassAmount,
      credits_added: easyPassAmount,
      location_id: Number(pack.location_id || 1),
      locationId: Number(pack.location_id || 1),
      locationName: pack.locationName || null,
      easyPassBalance: Number(updatedUser?.easyPassBalance || 0),
      credits: Number(updatedUser?.easyPassBalance || 0),
    });
  } catch (e) {
    await conn.rollback();
    console.error('[POST /packs/:id/confirm]', e);
    return res.status(500).json({ ok:false, msg:'Error confirmando compra EasyPass' });
  } finally {
    conn.release();
  }
});

export default router;
