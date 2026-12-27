import express from 'express';
import Stripe from 'stripe';
import { pool } from '../config/db.js';
import { requireAdmin, requireAuth } from '../middlewares/auth.js';
import { getPlusFairPlayStatus } from '../services/plusFairPlayService.js';
import { getPlayerReport, getPlusMember, getReportSummary } from '../services/playerReportService.js';
import { LockerError, getLocker, saveLocker, setSignAll } from '../services/plusLookService.js';
import { getMonthly, markPieceSeen } from '../services/plusMonthlyService.js';
import { getSitePromo, getSitePromoStripeCouponId } from '../services/sitePromoService.js';

const router = express.Router();
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const APP_BASE_URL = String(process.env.APP_BASE_URL || process.env.FRONTEND_URL || 'https://easyfutbol.es').replace(/\/$/, '');
const ACTIVE_STATUSES = new Set(['active', 'trialing']);

// Un Plus sigue activo solo mientras no haya pasado su fecha de fin (los Plus regalados no tienen Stripe que los caduque).
const isActivePlusRow = (row) => {
  if (!ACTIVE_STATUSES.has(String(row?.status || '').toLowerCase())) return false;
  if (!row?.current_period_end) return true;
  return new Date(row.current_period_end).getTime() > Date.now();
};

const serializeSubscription = (row, fairPlay = {}) => {
  const isActive = isActivePlusRow(row);
  const benefitsActive = isActive && !fairPlay.suspended;
  return {
    is_plus: isActive,
    isPlus: isActive,
    status: isActive ? row.status : (row?.status && ACTIVE_STATUSES.has(String(row.status).toLowerCase()) ? 'expired' : row?.status || 'inactive'),
    is_gift: isActive && !row?.stripe_subscription_id,
    current_period_start: row?.current_period_start || null,
    current_period_end: row?.current_period_end || null,
    cancel_at_period_end: Boolean(row?.cancel_at_period_end),
    plus_benefits_suspended: Boolean(fairPlay.suspended),
    fair_play_warnings: Number(fairPlay.warningCount || 0),
    fair_play_warnings_remaining: Number(fairPlay.warningsRemaining ?? 3),
    benefits: {
      monthly_easypass: 1,
      easypass_discount_percent: 10,
      waitlist_priority: benefitsActive,
      cancellation_deadline_hours: benefitsActive ? 4 : 8,
      golden_name: benefitsActive,
    },
  };
};

router.get('/status', requireAuth, async (req, res) => {
  try {
    const [[subscription]] = await pool.query(
      `SELECT status, stripe_subscription_id, current_period_start, current_period_end, cancel_at_period_end
       FROM user_plus_subscriptions
       WHERE user_id = ?
       LIMIT 1`,
      [req.user.id]
    );
    const fairPlay = await getPlusFairPlayStatus(pool, req.user.id);
    return res.json({ ok: true, data: serializeSubscription(subscription, fairPlay) });
  } catch (error) {
    console.error('[GET /plus/status]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo consultar EasyFutbol Plus' });
  }
});

/** GET /api/plus/member — antigüedad y lo que ha recibido el socio (null si no es Plus). */
router.get('/member', requireAuth, async (req, res) => {
  try {
    return res.json({ ok: true, data: await getPlusMember(pool, Number(req.user.id)) });
  } catch (error) {
    console.error('[GET /plus/member]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudieron cargar tus datos de socio' });
  }
});

/** GET /api/plus/report — Informe del jugador. Sin Plus: { locked: true, teaser }. ?summary=1: solo la tarjeta de Inicio. */
router.get('/report', requireAuth, async (req, res) => {
  try {
    return res.json({ ok: true, data: await (req.query.summary ? getReportSummary : getPlayerReport)(pool, Number(req.user.id)) });
  } catch (error) {
    console.error('[GET /plus/report]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo cargar tu informe' });
  }
});

/** GET /api/plus/locker — Vestuario: sus tres conjuntos, cuál lleva puesto, títulos y contadores. Sin Plus se puede mirar y probar. */
router.get('/locker', requireAuth, async (req, res) => {
  try {
    return res.json({ ok: true, data: await getLocker(pool, Number(req.user.id)) });
  } catch (error) {
    console.error('[GET /plus/locker]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo abrir tu vestuario' });
  }
});

/** PUT /api/plus/locker — { slot: 1..3, plate, frame, paint, title, goal, counter, sign_all }: guarda ese conjunto y se lo pone. sign_all (opcional): firmar todas sus cartas. Todo menos la pintura admite null. */
router.put('/locker', requireAuth, async (req, res) => {
  try {
    return res.json({ ok: true, data: { look: await saveLocker(pool, Number(req.user.id), req.body || {}) } });
  } catch (error) {
    if (error instanceof LockerError) return res.status(error.status).json({ ok: false, msg: error.message });
    console.error('[PUT /plus/locker]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo guardar tu vestuario' });
  }
});

/** PUT /api/plus/signature — { on }: firmar todas sus cartas o no (interruptor del perfil). */
router.put('/signature', requireAuth, async (req, res) => {
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ ok: false, msg: 'Falta si quieres firmar tus cartas' });
  try {
    return res.json({ ok: true, data: await setSignAll(pool, Number(req.user.id), req.body.on) });
  } catch (error) {
    if (error instanceof LockerError) return res.status(error.status).json({ ok: false, msg: error.message });
    console.error('[PUT /plus/signature]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo cambiar tu firma' });
  }
});

/** GET /api/plus/monthly — pieza del mes, progreso, colección y la recién ganada (celebrate). */
router.get('/monthly', requireAuth, async (req, res) => {
  try {
    return res.json({ ok: true, data: await getMonthly(pool, Number(req.user.id)) });
  } catch (error) {
    console.error('[GET /plus/monthly]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo cargar la pieza del mes' });
  }
});

/** POST /api/plus/monthly/seen — { piece }: ya ha visto la celebración. */
router.post('/monthly/seen', requireAuth, async (req, res) => {
  try {
    await markPieceSeen(pool, Number(req.user.id), req.body?.piece);
    return res.json({ ok: true });
  } catch (error) {
    console.error('[POST /plus/monthly/seen]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo guardar' });
  }
});

// Lista para admin de quién tiene Plus activo ahora mismo. Se leen las dos tablas porque
// el checkout antiguo escribe en user_plus_subscriptions y el nuevo solo en user_subscriptions.
router.get('/admin/subscribers', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.avatar_url,
              MAX(s.stripe_subscription_id IS NOT NULL) AS is_paid,
              MAX(s.cancel_at_period_end) AS cancel_at_period_end,
              MIN(s.current_period_start) AS current_period_start,
              MAX(s.current_period_end) AS current_period_end
       FROM (
         SELECT user_id, stripe_subscription_id, cancel_at_period_end, current_period_start, current_period_end
         FROM user_plus_subscriptions
         WHERE status IN ('active','trialing') AND (current_period_end IS NULL OR current_period_end > NOW())
         UNION ALL
         SELECT us.user_id, us.stripe_subscription_id, us.cancel_at_period_end, us.current_period_start, us.current_period_end
         FROM user_subscriptions us JOIN subscription_plans sp ON sp.id = us.plan_id
         WHERE sp.code = 'plus' AND us.status IN ('active','trialing') AND (us.current_period_end IS NULL OR us.current_period_end > NOW())
       ) s
       JOIN users u ON u.id = s.user_id
       GROUP BY u.id, u.name, u.email, u.avatar_url
       ORDER BY is_paid DESC, current_period_end ASC`
    );
    const subscribers = rows.map((row) => ({
      ...row,
      type: Number(row.is_paid) ? 'paid' : 'gift',
      is_paid: undefined,
      cancel_at_period_end: Boolean(Number(row.cancel_at_period_end)),
    }));
    const paid = subscribers.filter((row) => row.type === 'paid').length;
    return res.json({ ok: true, data: { total: subscribers.length, paid, gift: subscribers.length - paid, subscribers } });
  } catch (error) {
    console.error('[GET /plus/admin/subscribers]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudieron cargar los suscriptores Plus' });
  }
});

router.post('/checkout', requireAuth, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ ok: false, msg: 'Stripe no está configurado' });

    const userId = req.user.id;
    const [[user]] = await pool.query('SELECT id, name, email FROM users WHERE id = ? LIMIT 1', [userId]);
    const [[existing]] = await pool.query(
      'SELECT stripe_customer_id, status, current_period_end FROM user_plus_subscriptions WHERE user_id = ? LIMIT 1',
      [userId]
    );

    if (isActivePlusRow(existing)) {
      return res.status(409).json({ ok: false, msg: 'Ya tienes EasyFutbol Plus activo' });
    }

    const priceId = process.env.STRIPE_PLUS_PRICE_ID;
    const lineItem = priceId
      ? { price: priceId, quantity: 1 }
      : {
          price_data: {
            currency: 'eur',
            unit_amount: 999,
            recurring: { interval: 'month' },
            product_data: {
              name: 'EasyFutbol Plus',
              description: 'Membresía mensual para jugadores EasyFutbol',
            },
          },
          quantity: 1,
        };

    // Durante la promo general, la primera cuota lleva el descuento (cupón de un solo uso).
    const promoCouponId = await getSitePromoStripeCouponId(stripe, getSitePromo());
    const metadata = {
      kind: 'easyfutbol_plus',
      userId: String(userId),
      // Renueva cada mes desde el día de alta (sin renewalAnchor ya no se mueve al día 1).
    };
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: existing?.stripe_customer_id || undefined,
      customer_email: existing?.stripe_customer_id ? undefined : user?.email,
      client_reference_id: String(userId),
      line_items: [lineItem],
      ...(promoCouponId ? { discounts: [{ coupon: promoCouponId }] } : {}),
      metadata,
      subscription_data: { metadata },
      success_url: `${APP_BASE_URL}/pago-ok/?plus=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${APP_BASE_URL}/pago-cancelado/?plus=1`,
    });

    return res.json({ ok: true, checkout_url: session.url, session_id: session.id });
  } catch (error) {
    console.error('[POST /plus/checkout]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo iniciar la suscripción' });
  }
});

router.post('/portal', requireAuth, async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ ok: false, msg: 'Stripe no está configurado' });
    const [[subscription]] = await pool.query(
      'SELECT stripe_customer_id FROM user_plus_subscriptions WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    if (!subscription?.stripe_customer_id) {
      return res.status(404).json({ ok: false, msg: 'No se encontró una suscripción que gestionar' });
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: `${APP_BASE_URL}/`,
    });
    return res.json({ ok: true, portal_url: session.url });
  } catch (error) {
    console.error('[POST /plus/portal]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo abrir la gestión de la suscripción' });
  }
});

export default router;
