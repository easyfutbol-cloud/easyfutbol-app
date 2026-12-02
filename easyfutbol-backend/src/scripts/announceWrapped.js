// Avisa a todos del wrapped con una notificación que abre la pantalla:
// quien jugó en la app este año va a su wrapped; el resto, al de la
// comunidad. Respeta "Novedades" desactivado en las preferencias.
// Por defecto solo cuenta (no envía). Queda en el historial de campañas y no
// se repite: si ya se envió, hace falta --force.
//
//   npm run wrapped:announce                 # cuenta destinatarios
//   npm run wrapped:announce -- --send       # envía
import 'dotenv/config';
import { pool } from '../config/db.js';
import { sendExpoPush } from '../services/push.js';
import { PLAYED_IN_PERIOD, wrappedPeriod } from '../services/wrappedService.js';

const YEAR = 2026;
const send = process.argv.includes('--send');
const force = process.argv.includes('--force');

const MESSAGES = {
  players: {
    campaign: `wrapped_${YEAR}_players`,
    name: `Wrapped ${YEAR} · jugadores`,
    screen: 'Wrapped',
    title: `Tu ${YEAR} en EasyFutbol ⚽`,
    body: 'Ya está aquí tu Wrapped: tu mejor partido, tu némesis y con quién más has ganado. ¡Míralo y compártelo!',
  },
  community: {
    campaign: `wrapped_${YEAR}_community`,
    name: `Wrapped ${YEAR} · comunidad`,
    screen: 'CommunityWrapped',
    title: `El ${YEAR} de EasyFutbol ⚽`,
    body: 'Partidos, récords, pichichis y la pareja del año. Descubre todo lo que hemos jugado juntos.',
  },
};

async function audience() {
  const { start, end } = wrappedPeriod(YEAR);
  const [rows] = await pool.query(
    `SELECT u.id AS user_id, token_data.push_token,
            EXISTS(SELECT 1 FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
                   WHERE mps.user_id = u.id AND ${PLAYED_IN_PERIOD}) AS played
     FROM users u
     JOIN (
       SELECT id AS user_id, CONVERT(push_token USING utf8mb4) COLLATE utf8mb4_unicode_ci AS push_token
       FROM users WHERE push_token IS NOT NULL AND push_token <> ''
       UNION
       SELECT user_id, CONVERT(expo_push_token USING utf8mb4) COLLATE utf8mb4_unicode_ci
       FROM push_tokens WHERE is_active = 1 AND expo_push_token IS NOT NULL AND expo_push_token <> ''
     ) token_data ON token_data.user_id = u.id
     LEFT JOIN user_notification_preferences np ON np.user_id = u.id
     WHERE COALESCE(np.news_enabled, 1) = 1`,
    [start, end]
  );
  // Un dispositivo compartido recibe una sola: la de jugador si alguno jugó.
  const byToken = new Map();
  rows.forEach((row) => {
    const prev = byToken.get(row.push_token);
    byToken.set(row.push_token, { user_id: Number(row.user_id), played: Boolean(Number(row.played)) || Boolean(prev?.played) });
  });
  const groups = { players: { tokens: [], users: new Set() }, community: { tokens: [], users: new Set() } };
  byToken.forEach((value, token) => {
    const group = groups[value.played ? 'players' : 'community'];
    group.tokens.push(token);
    group.users.add(value.user_id);
  });
  return groups;
}

async function main() {
  const groups = await audience();
  for (const [key, msg] of Object.entries(MESSAGES)) {
    const { tokens, users } = groups[key];
    console.log(`${msg.name}: ${users.size} usuarios, ${tokens.length} dispositivos → abre ${msg.screen}`);
    console.log(`  «${msg.title}» ${msg.body}`);
  }
  if (!send) {
    console.log('\nNo se ha enviado nada. Para enviar: npm run wrapped:announce -- --send');
    return;
  }

  const [already] = await pool.query(
    "SELECT target_id, sent_at FROM notification_campaigns WHERE target_type = 'segment' AND target_id IN (?, ?) AND status IN ('sending', 'sent')",
    [MESSAGES.players.campaign, MESSAGES.community.campaign]
  );
  if (already.length && !force) {
    console.log(`\nYa se envió (${already.map((row) => `${row.target_id} el ${row.sent_at}`).join(', ')}). No se repite; usa --force si de verdad quieres.`);
    return;
  }

  for (const [key, msg] of Object.entries(MESSAGES)) {
    const { tokens } = groups[key];
    if (!tokens.length) continue;
    const [result] = await pool.query(
      `INSERT INTO notification_campaigns (created_by, target_type, target_id, target_name, title, body, status, token_count)
       VALUES (NULL, 'segment', ?, ?, ?, ?, 'sending', ?)`,
      [msg.campaign, msg.name, msg.title, msg.body, tokens.length]
    );
    const campaignId = result.insertId;
    const delivery = await sendExpoPush(tokens, msg.title, msg.body, { type: 'news', campaignId, screen: msg.screen, year: YEAR });
    await pool.query(
      "UPDATE notification_campaigns SET status = 'sent', sent_at = NOW(), accepted_count = ?, rejected_count = ? WHERE id = ?",
      [delivery.sent || 0, delivery.failed || 0, campaignId]
    );
    console.log(`${msg.name}: enviadas ${delivery.sent || 0}, fallidas ${delivery.failed || 0} (campaña ${campaignId})`);
  }
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => pool.end());
