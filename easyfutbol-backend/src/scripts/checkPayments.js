// Lista los pagos cobrados en Stripe que no han dado EasyPass. Solo lee.
//
//   npm run payments:check              # últimos 3 días
//   npm run payments:check -- --days 30
import 'dotenv/config';
import { pool } from '../config/db.js';
import { describeLostPayment, reconcilePayments } from '../services/paymentReconciliationService.js';
import { getStripe } from '../services/stripeClient.js';

const daysIndex = process.argv.indexOf('--days');
const days = daysIndex > -1 ? Math.max(1, Number(process.argv[daysIndex + 1]) || 3) : 3;

try {
  const stripe = getStripe();
  if (!stripe) throw new Error('Falta STRIPE_SECRET_KEY en el .env');
  const { checked, lost } = await reconcilePayments({ db: pool, stripe, days, graceMinutes: 0 });
  console.log(`Sesiones de Stripe completadas en los últimos ${days} días: ${checked}`);
  if (!lost.length) {
    console.log('✅ Todos los pagos tienen sus EasyPass.');
  } else {
    console.log(`⚠️  ${lost.length} pago(s) sin EasyPass:`);
    lost.forEach((item) => console.log(`  - ${item.createdAt} · ${describeLostPayment(item)}${item.email ? ` · ${item.email}` : ''}`));
    process.exitCode = 1;
  }
} catch (error) {
  console.error('Error:', error?.message || error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
