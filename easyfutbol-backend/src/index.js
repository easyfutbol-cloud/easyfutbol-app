// easyfutbol-backend/src/index.js
import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { assertDB, pool } from './config/db.js';

import webhookRouter from './routes/stripeWebhook.js';
import health from './routes/health.js';
import auth from './routes/auth.js';
import matches from './routes/matches.js';
import inscriptions from './routes/inscriptions.js';
import admin from './routes/admin.js';
import stats from './routes/stats.js';
import adminStats from './routes/adminStats.js';
import profile from './routes/profile.js';
import easyPass from './routes/easypass.js';
import adminNotify from './routes/adminNotify.js';
import adminMatches from './routes/adminMatches.js';
import adminFields from './routes/adminFields.js';
import adminMatchEvents from './routes/adminMatchEvents.js';
import adminWeeklyLineup from './routes/adminWeeklyLineup.js';
import adminPopups from './routes/adminPopups.js';
import claimLink from './routes/claimLink.js';
import playerPublicProfile from './routes/playerPublicProfile.js';
import easypoints from './routes/easypoints.js';
import publicProfileLink from './routes/publicProfileLink.js';
import { startRevenueSyncScheduler } from './services/revenueSyncService.js';
import { startPaymentReconciliationScheduler } from './services/paymentReconciliationService.js';
import { getStripe } from './services/stripeClient.js';
import popups from './routes/popups.js';
import weeklyLineup from './routes/weeklyLineup.js';
import { startWeeklyLineupScheduler } from './services/weeklyLineupService.js';
import achievements from './routes/achievements.js';
import hallOfFame from './routes/hallOfFame.js';
import tournaments from './routes/tournaments.js';
import appConfigRoutes from './routes/appConfigRoutes.js';
import kpis from './routes/kpis.js';
import plus from './routes/plus.js';
import waitlist from './routes/waitlist.js';
import teamChanges from './routes/teamChanges.js';
import referrals from './routes/referrals.js';
import scheduledMatches from './routes/scheduledMatches.js';
import subscriptions from './routes/subscriptions.js';
import social from './routes/social.js';
import { requireAuth } from './middlewares/auth.js';
import { sendPushNotification, startPushReceiptScheduler } from './services/pushService.js';
import { startMatchReminderScheduler, startUnclaimedTicketReminderScheduler } from './services/reminderService.js';
import { startWaitlistScheduler } from './services/waitlistService.js';
import { startTeamChangeScheduler } from './services/teamChangeService.js';
import { startScheduledMatchPublisher } from './services/scheduledMatchService.js';
import { startNotificationCampaignScheduler } from './services/notificationCampaignService.js';
import { startRetentionScheduler } from './services/retentionService.js';
import { startFriendJoinedScheduler } from './services/teammateService.js';
import retention from './routes/retention.js';
import featureUsage from './routes/featureUsage.js';
import friendLeagues from './routes/friendLeagues.js';
import adminFriendLeagues from './routes/adminFriendLeagues.js';
import leagueLink from './routes/leagueLink.js';
import hallOfFameLink from './routes/hallOfFameLink.js';
import matchLink, { matchLinkApi } from './routes/matchLink.js';
import { startFriendLeagueScheduler } from './services/friendLeagueService.js';
import adminOrganizers from './routes/adminOrganizers.js';
import weeklyAwards from './routes/weeklyAwards.js';
import weeklyCards from './routes/weeklyCards.js';
import { startWeeklyCardsScheduler } from './services/weeklyCardService.js';
import { startPlusRaffleScheduler } from './services/plusRaffleService.js';
import { startPlusReportScheduler } from './services/playerReportService.js';
import adminWeeklyAwards from './routes/adminWeeklyAwards.js';
import surveys from './routes/surveys.js';
import adminSurveys from './routes/adminSurveys.js';
import appErrors from './routes/appErrors.js';
import { recordServerError } from './services/appErrorService.js';

const app = express();
// Detrás de nginx (un salto): sin esto req.ip es la de nginx y todos los usuarios
// comparten el mismo límite de express-rate-limit.
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 4000);

// Webhook de Stripe (usa express.raw dentro del router). Importante: va ANTES de express.json()
app.use('/api/stripe', webhookRouter);

// Middlewares normales
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || '*' }));
app.use(express.json());

app.post('/api/push/register-token', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    const { pushToken, platform } = req.body || {};

    if (!userId) {
      return res.status(401).json({ ok: false, msg: 'Usuario no autenticado' });
    }

    if (!pushToken || !platform) {
      return res.status(400).json({ ok: false, msg: 'pushToken y platform son obligatorios' });
    }

    if (!['ios', 'android'].includes(platform)) {
      return res.status(400).json({ ok: false, msg: 'Platform no válida' });
    }

    await pool.query(
      `INSERT INTO push_tokens (user_id, expo_push_token, platform, is_active)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         platform = VALUES(platform),
         is_active = 1,
         updated_at = CURRENT_TIMESTAMP`,
      [userId, pushToken, platform]
    );

    return res.json({ ok: true, msg: 'Token push registrado correctamente' });
  } catch (error) {
    console.error('Error registrando push token:', error);
    return res.status(500).json({ ok: false, msg: 'Error interno del servidor' });
  }
});

app.post('/api/push/test', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;

    const [rows] = await pool.query(
      `SELECT expo_push_token
       FROM push_tokens
       WHERE user_id = ? AND is_active = 1`,
      [userId]
    );

    const tokens = rows.map(r => r.expo_push_token).filter(Boolean);

    if (!tokens.length) {
      return res.status(404).json({
        ok: false,
        msg: 'No hay tokens push registrados para este usuario',
      });
    }

    const tickets = await sendPushNotification(tokens, {
      title: 'EasyFutbol',
      body: 'Notificación push de prueba',
      data: {
        screen: 'Home',
        type: 'test_push',
      },
    });

    return res.json({
      ok: true,
      msg: 'Push enviada',
      tokens: tokens.length,
      tickets,
    });
  } catch (error) {
    console.error('Error enviando push de prueba:', error);
    return res.status(500).json({
      ok: false,
      msg: 'Error interno del servidor',
    });
  }
});

// Rutas API (todas bajo /api)
app.use('/api', health);
app.use('/api', auth);
app.use('/api', matches);
app.use('/api', inscriptions);
app.use('/api', admin);
app.use('/api', stats);
app.use('/api', adminStats);
app.use('/api', profile);
app.use('/api/easypass', easyPass);
app.use('/api', easyPass);
app.use('/api', adminNotify);
app.use('/api/achievements', achievements);
app.use('/api/hall-of-fame', hallOfFame);
app.use('/api/tournaments', tournaments);
app.use('/api/app-config', appConfigRoutes);
app.use('/api/kpis', kpis);
app.use('/api/plus', plus);
app.use('/api/subscriptions', subscriptions);
app.use('/api/social', social);
app.use('/api', waitlist);
app.use('/api', teamChanges);
app.use('/api/referrals', referrals);
app.use('/api/admin/scheduled-matches', scheduledMatches);
app.use('/api/admin/fields', adminFields);
app.use('/api/admin/organizers', adminOrganizers);
app.use('/api/admin/weekly-awards', adminWeeklyAwards);
app.use('/api/weekly-awards', weeklyAwards);
app.use('/api/weekly-cards', weeklyCards);
app.use('/api/admin/matches', adminMatches);
app.use('/api/admin/matches/:matchId/events', adminMatchEvents);
app.use('/api/admin/weekly-lineup', adminWeeklyLineup);
app.use('/api/weekly-lineup', weeklyLineup);
app.use('/api/admin/popups', adminPopups);
app.use('/api/admin/friend-leagues', adminFriendLeagues);
app.use('/api/popups', popups);
app.use('/api/admin/surveys', adminSurveys);
app.use('/api/surveys', surveys);
app.use('/', claimLink);
app.use('/', publicProfileLink);
app.use('/', leagueLink);
app.use('/', hallOfFameLink);
app.use('/', matchLink);
app.use('/api', matchLinkApi);
app.use('/api/player-profile', playerPublicProfile);
app.use('/api/easypoints', easypoints);
app.use('/api', retention);
app.use('/api', featureUsage);
app.use('/api', appErrors);
app.use('/api/friend-leagues', friendLeagues);

// estáticos para avatares
app.use('/uploads', express.static('uploads'));

app.get('/', (_req, res) => res.send('EasyFutbol Backend up'));

// Errores que ninguna ruta capturó: se guardan en Panel → Errores de la app.
// Una promesa rechazada sin capturar ya no tumba el servidor (antes pm2 lo reiniciaba
// y se cortaban las peticiones en curso); un error síncrono sí, tras guardarlo.
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
  recordServerError(reason instanceof Error ? reason : new Error(String(reason)));
});
process.on('uncaughtException', (error) => {
  console.error('[uncaughtException]', error);
  const exit = () => process.exit(1);
  setTimeout(exit, 3000).unref();
  recordServerError(error, { fatal: true }).finally(exit);
});

(async () => {
  try {
    await assertDB();
    app.listen(PORT, () => {
      console.log(`✅ API http://localhost:${PORT}`);
      startMatchReminderScheduler();
      startUnclaimedTicketReminderScheduler();
      startRevenueSyncScheduler({ stripe: getStripe() });
      startPaymentReconciliationScheduler({ stripe: getStripe() });
      startWaitlistScheduler();
      startTeamChangeScheduler();
      startScheduledMatchPublisher();
      startPushReceiptScheduler();
      startNotificationCampaignScheduler();
      startWeeklyLineupScheduler();
      startRetentionScheduler();
      startFriendJoinedScheduler();
      startFriendLeagueScheduler();
      startWeeklyCardsScheduler();
      startPlusRaffleScheduler();
      startPlusReportScheduler();
    });
  } catch (e) {
    console.error('❌ DB no responde:', e.message);
    process.exit(1);
  }
})();
