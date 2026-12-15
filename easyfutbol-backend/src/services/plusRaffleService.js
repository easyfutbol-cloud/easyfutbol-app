// Sorteo mensual Plus: cada día 25 a las 16:00 (Madrid) la app elige al azar 5
// ganadores entre quienes han sido Plus sin interrupción desde 5 días antes, les suma 1 EasyPass y les
// avisa. Las bases están en plusRaffleRules.js. Los admins no participan.
import { pool } from '../config/db.js';
import { createSocialNotification } from './socialService.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';
import { activePlusSql } from './subscriptionService.js';
import { RAFFLE_EASYPASS, RAFFLE_WINNERS, coversContinuously, isRaffleDue, pickWinners, raffleForDate } from './plusRaffleRules.js';
import { toMysqlUtc } from '../utils/madridDateTime.js';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthLabel = (month) => MONTHS[Number(month.slice(5, 7)) - 1] || month;

/**
 * Plus que entran en el sorteo: han sido Plus sin interrupción desde el corte
 * (5 días antes del sorteo) hasta el sorteo (también con Plus regalado) y no son
 * admin. Cada suscripción (de Stripe o regalada) es una fila de user_subscriptions
 * con su inicio y su fin; se comprueba que juntas cubren todo el tramo.
 * Con su sede para el EasyPass: la de su suscripción, si no la ciudad de su perfil,
 * si no Valladolid (1).
 */
export async function listRaffleEligible({ db = pool, cutoff, now = new Date() }) {
  const [rows] = await db.query(
    `SELECT u.id AS user_id, u.name,
            COALESCE(us.started_at, us.created_at) AS period_start,
            CASE WHEN us.status IN ('active','trialing') THEN us.current_period_end
                 ELSE COALESCE(LEAST(us.ended_at, us.current_period_end), us.ended_at, us.current_period_end, us.updated_at) END AS period_end,
            us.location_id AS sub_location_id, u.preferred_location
     FROM users u
     JOIN user_subscriptions us ON us.user_id = u.id
     JOIN subscription_plans sp ON sp.id = us.plan_id AND sp.code IN ('plus','pro')
     WHERE COALESCE(u.role, '') <> 'admin'
       AND ${activePlusSql('u.id')}
     ORDER BY u.id, us.id`
  );
  // La ciudad del perfil se cruza aquí y no en SQL: users y locations tienen
  // colaciones distintas en producción y comparar sus textos da error.
  const [locations] = await db.query('SELECT id, name FROM locations');
  const locationByName = new Map(locations.map((l) => [String(l.name || '').trim().toLowerCase(), Number(l.id)]));
  const byUser = new Map();
  for (const r of rows) {
    const id = Number(r.user_id);
    const entry = byUser.get(id) || { user_id: id, name: r.name, periods: [], sub_location_id: null, profile_location_id: locationByName.get(String(r.preferred_location || '').trim().toLowerCase()) || null };
    entry.periods.push({ start: r.period_start, end: r.period_end });
    if (r.sub_location_id) entry.sub_location_id = r.sub_location_id; // la última suscripción con sede
    byUser.set(id, entry);
  }
  return [...byUser.values()]
    .filter((e) => coversContinuously(e.periods, cutoff, now))
    .map((e) => ({ user_id: e.user_id, name: e.name, location_id: Number(e.sub_location_id || e.profile_location_id) || 1 }));
}

/**
 * Hace el sorteo del mes si ya toca y no está hecho. Sin apply solo enseña quién
 * entraría (no guarda nada ni elige). Devuelve { status, month, eligible, winners }.
 */
export async function runPlusRaffle({ db = pool, now = new Date(), apply = true, notify = true, force = false } = {}) {
  const { month, drawAt, cutoff } = raffleForDate(now);
  if (!force && !isRaffleDue(now)) return { status: 'not_due', month, draw_at: drawAt.toISOString() };
  const [[done]] = await db.query('SELECT raffle_month FROM plus_raffles WHERE raffle_month = ?', [month]);
  if (done) return { status: 'already_drawn', month };
  const eligible = await listRaffleEligible({ db, cutoff, now });
  if (!apply) return { status: 'preview', month, cutoff: cutoff.toISOString(), eligible };

  const chosen = pickWinners(eligible.map((e) => e.user_id), RAFFLE_WINNERS);
  const winners = chosen.map((id) => eligible.find((e) => e.user_id === id));
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    // La fila del mes va primero: si dos procesos llegan a la vez, solo uno sortea.
    await conn.query('INSERT INTO plus_raffles (raffle_month, draw_at, eligible_count) VALUES (?, ?, ?)', [month, toMysqlUtc(drawAt), eligible.length]);
    for (const w of winners) {
      await conn.query('INSERT INTO plus_raffle_winners (raffle_month, user_id, location_id, easypass) VALUES (?, ?, ?, ?)', [month, w.user_id, w.location_id, RAFFLE_EASYPASS]);
      await conn.query(
        `INSERT INTO user_easypass_balances (user_id, location_id, balance) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)`,
        [w.user_id, w.location_id, RAFFLE_EASYPASS]
      );
      await conn.query('UPDATE users SET easypass_balance = COALESCE(easypass_balance, 0) + ? WHERE id = ?', [RAFFLE_EASYPASS, w.user_id]);
      await conn.query(
        `INSERT INTO easypass_transactions (user_id, type, amount, description, payment_reference, created_at)
         VALUES (?, 'plus_raffle', ?, ?, ?, NOW())`,
        [w.user_id, RAFFLE_EASYPASS, `Sorteo Plus de ${monthLabel(month)}`, `plus_raffle:${month}:${w.user_id}`]
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback().catch(() => {});
    if (error?.code === 'ER_DUP_ENTRY') return { status: 'already_drawn', month };
    throw error;
  } finally {
    conn.release();
  }

  if (notify) {
    for (const w of winners) {
      await createSocialNotification(db, {
        userId: w.user_id,
        type: 'weekly_award',
        entityType: 'user',
        entityId: w.user_id,
        title: '🎁 ¡Has ganado el sorteo Plus!',
        body: `Te ha tocado ${RAFFLE_EASYPASS} EasyPass en el sorteo Plus de ${monthLabel(month)}. Ya lo tienes en tu cuenta.`,
        data: { screen: 'Plus' },
        dedupeKey: `plus-raffle:${month}:${w.user_id}`,
      }).catch((error) => console.error('[plus raffle notify]', error?.message || error)); // el EasyPass ya está dado
    }
  }
  return { status: 'drawn', month, eligible: eligible.length, winners };
}

const SCHEDULER = 'plusRaffle';
let started = false;
let running = false;
let lastMonthDone = null;

/** Mira cada minuto si ya son las 16:00 del 25 (hora de Madrid) para sortear. */
export function startPlusRaffleScheduler() {
  if (started) return;
  started = true;
  registerScheduler(SCHEDULER, { maxAgeSeconds: 10 * 60 });
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const { month } = raffleForDate(now);
      if (isRaffleDue(now) && lastMonthDone !== month) {
        const result = await runPlusRaffle({ now });
        if (result.status === 'drawn') console.log(`[plusRaffle] ${month}: ${result.winners.length} ganadores de ${result.eligible} Plus`);
        if (result.status === 'drawn' || result.status === 'already_drawn') lastMonthDone = month;
      }
      markSchedulerSuccess(SCHEDULER);
    } catch (error) {
      markSchedulerFailure(SCHEDULER, error);
      console.error('[plusRaffleScheduler]', error?.message || error);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, 60 * 1000);
  timer.unref?.();
}
