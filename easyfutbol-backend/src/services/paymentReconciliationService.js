// Conciliación de pagos: busca cobros de Stripe que no se convirtieron en EasyPass.
//
// Por qué existe: si el webhook falla (p. ej. el ENUM de referral_reward que tumbó
// la compra del usuario 1527) Stripe cobra igualmente y el jugador se queda sin su
// pack. Nadie se enteraba hasta que el jugador se quejaba. Esta revisión parte de
// Stripe (lo cobrado) y comprueba que cada cobro tenga su movimiento en
// easypass_transactions. Si falta, avisa por push a los admins.
//
// Solo lee: nunca concede nada por su cuenta. Arreglar un pago perdido sigue
// siendo manual (o reenviando el evento desde el panel de Stripe).

import { pool } from '../config/db.js';
import { sendPushNotification } from './pushService.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';

/**
 * Qué movimiento de EasyPass debe dejar en la base de datos una sesión de Checkout.
 * Devuelve null si la sesión no es nuestra, no está pagada o no concede EasyPass.
 * Refleja las tres ramas del webhook (stripeWebhook.js).
 */
export function expectedGrantForSession(session) {
  if (!session || session.status !== 'complete' || session.payment_status !== 'paid') return null;
  const metadata = session.metadata || {};
  const kind = metadata.kind || null;
  const userId = Number(metadata.user_id || metadata.userId || session.client_reference_id) || null;

  if (kind === 'easyfutbol_plus') {
    return { kind: 'plus', userId, references: [`plus_checkout:${session.id}`] };
  }
  if (kind === 'easyfutbol_subscription') {
    return { kind: 'subscription', userId, references: [`subscription_checkout:${session.id}`] };
  }

  const purchaseType = metadata.purchase_type || metadata.type || kind;
  const packId = Number(metadata.pack_id || metadata.packId) || null;
  const isPack = ['pack', 'easypass', 'easypass_pack'].includes(purchaseType) || !!packId;
  if (!isPack) return null;
  return { kind: 'pack', userId, packId, references: [session.id] };
}

/**
 * Sesiones cobradas sin su movimiento de EasyPass.
 * `grantedReferences` son las payment_reference que sí existen en easypass_transactions.
 * Se deja un margen (`graceMinutes`) para que Stripe reintente el webhook antes de alertar.
 */
export function findLostPayments(sessions, grantedReferences, { now = new Date(), graceMinutes = 30 } = {}) {
  const granted = new Set(grantedReferences);
  const cutoff = now.getTime() - graceMinutes * 60 * 1000;
  const lost = [];
  for (const session of sessions) {
    const expected = expectedGrantForSession(session);
    if (!expected) continue;
    if (Number(session.created) * 1000 > cutoff) continue;
    if (expected.references.some((ref) => granted.has(ref))) continue;
    lost.push({
      sessionId: session.id,
      kind: expected.kind,
      userId: expected.userId,
      packId: expected.packId ?? null,
      amountCents: Number(session.amount_total) || 0,
      currency: String(session.currency || 'eur').toUpperCase(),
      createdAt: new Date(Number(session.created) * 1000).toISOString(),
      email: session.customer_details?.email || null,
    });
  }
  return lost;
}

export function describeLostPayment(lost) {
  const amount = `${(lost.amountCents / 100).toFixed(2).replace('.', ',')} ${lost.currency === 'EUR' ? '€' : lost.currency}`;
  const what = lost.kind === 'pack' ? `pack #${lost.packId ?? '?'}` : lost.kind === 'plus' ? 'alta Plus' : 'alta de suscripción';
  return `${what} · usuario ${lost.userId ?? '?'} · ${amount} · ${lost.sessionId}`;
}

async function listRecentPaidSessions(stripe, { days }) {
  const since = Math.floor(Date.now() / 1000) - days * 24 * 3600;
  const sessions = [];
  for await (const session of stripe.checkout.sessions.list({ created: { gte: since }, status: 'complete', limit: 100 })) {
    sessions.push(session);
  }
  return sessions;
}

async function loadGrantedReferences(db, sessions) {
  const references = sessions.flatMap((session) => expectedGrantForSession(session)?.references || []);
  if (!references.length) return [];
  const [rows] = await db.query(
    'SELECT DISTINCT payment_reference FROM easypass_transactions WHERE payment_reference IN (?)',
    [references]
  );
  return rows.map((row) => row.payment_reference);
}

/** Revisa los últimos `days` días de Stripe y devuelve los pagos perdidos. */
export async function reconcilePayments({ db = pool, stripe, days = 3, graceMinutes = 30, now = new Date() } = {}) {
  if (!stripe) throw new Error('Stripe no está configurado');
  const sessions = await listRecentPaidSessions(stripe, { days });
  const granted = await loadGrantedReferences(db, sessions);
  const lost = findLostPayments(sessions, granted, { now, graceMinutes });
  return { checked: sessions.length, lost };
}

export async function getAdminPushTokens(db) {
  const [rows] = await db.query(
    `SELECT u.push_token AS token FROM users u
     WHERE u.role = 'admin' AND u.push_token IS NOT NULL AND u.push_token <> ''
     UNION
     SELECT pt.expo_push_token AS token FROM push_tokens pt
     JOIN users u ON u.id = pt.user_id
     WHERE u.role = 'admin' AND pt.is_active = 1`
  );
  return [...new Set(rows.map((row) => row.token).filter(Boolean))];
}

async function postAlertWebhook(message) {
  const url = process.env.MONITOR_ALERT_WEBHOOK_URL;
  if (!url) return;
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: message, content: message }),
    signal: AbortSignal.timeout(8000),
  });
}

// Sesiones ya avisadas en este proceso: no repetir el push cada hora.
// Tras un reinicio se vuelve a avisar una vez, a modo de recordatorio.
const alerted = new Set();
let started = false;

export function startPaymentReconciliationScheduler({ stripe, intervalMinutes = 60, log = console } = {}) {
  if (started) return;
  if (!stripe) {
    log.warn?.('[PAGOS] Sin STRIPE_SECRET_KEY: la conciliación de pagos no se activa.');
    return;
  }
  started = true;
  registerScheduler('payment-reconciliation', { maxAgeSeconds: (intervalMinutes + 30) * 60 });

  const run = async () => {
    try {
      const { lost } = await reconcilePayments({ stripe });
      const fresh = lost.filter((item) => !alerted.has(item.sessionId));
      markSchedulerSuccess('payment-reconciliation');
      if (!fresh.length) return;
      fresh.forEach((item) => alerted.add(item.sessionId));
      const lines = fresh.map(describeLostPayment);
      log.error?.(`[PAGOS] ${fresh.length} pago(s) cobrados sin EasyPass:\n${lines.join('\n')}`);
      const tokens = await getAdminPushTokens(pool);
      if (tokens.length) {
        await sendPushNotification(tokens, {
          title: '⚠️ Pago sin EasyPass',
          body: fresh.length === 1 ? lines[0] : `${fresh.length} pagos cobrados en Stripe no han dado EasyPass. Revisa el log del servidor.`,
          data: { type: 'payment_alert' },
        });
      }
      await postAlertWebhook(`[EasyFutbol] Pagos cobrados sin EasyPass:\n${lines.join('\n')}`).catch(() => {});
    } catch (error) {
      markSchedulerFailure('payment-reconciliation', error);
      log.error?.('[PAGOS] Conciliación fallida:', error?.message || error);
    }
  };

  const first = setTimeout(run, 120_000);
  first.unref?.();
  const timer = setInterval(run, intervalMinutes * 60 * 1000);
  timer.unref?.();
}
