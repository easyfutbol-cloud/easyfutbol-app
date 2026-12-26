import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'url';

const migrationOrder = [
  '20260803_easyfutbol_plus.sql',
  '20260803_plus_fair_play.sql',
  '20260803_match_waitlist.sql',
  '20260803_referrals.sql',
  '20260803_scheduled_matches.sql',
  '20260804_subscription_platform.sql',
  '20260804_easypass_subscription_transaction_type.sql',
  '20260804_social_system.sql',
  '20260804_competitive_foundation.sql',
  '20260804_competitive_evaluations.sql',
  '20260804_competitive_weekly_scoring.sql',
  '20260804_competitive_season_completion.sql',
  '20260812_easypass_gifts.sql',
  '20260812_player_match_preferences.sql',
  '20260812_player_sport_profile.sql',
  '20260812_social_safety.sql',
  '20260812_notification_preferences.sql',
  '20260812_push_delivery_tracking.sql',
  '20260812_notification_campaigns.sql',
  '20260812_scheduled_notifications.sql',
  '20260812_notification_segments.sql',
  '20260823_asturias_easypass_prices.sql',
  '20260901_valladolid_easypass_prices.sql',
  '20260914_field_details.sql',
  '20260914_match_live_events.sql',
  '20260915_weekly_lineup.sql',
  '20260915_weekly_lineup_v2.sql',
  '20260920_ticket_claim.sql',
  '20260921_match_events_v2.sql',
  '20260921_match_events_mvp_minute.sql',
  '20260921_backfill_claim_tokens.sql',
  '20260922_app_popups.sql',
  '20261002_match_events_guest_players.sql',
  '20261003_social_notification_types.sql',
  '20261007_public_player_profile.sql',
  '20261010_kpi_foundation.sql',
  '20261014_subscription_location.sql',
  '20261026_easypoints.sql',
  '20261027_profile_share_link.sql',
  '20261028_profile_views.sql',
  '20261029_first_pack_discount.sql',
  '20261030_retention.sql',
  '20261031_friend_joined.sql',
  '20261101_match_organizers.sql',
  '20261102_referral_reward_transaction_type.sql',
  '20261103_social_profile_v3.sql',
  '20261104_profile_reactions.sql',
  '20261105_match_video.sql',
  '20261106_match_events_occurred_at.sql',
  '20261107_waitlist_easypass_hold.sql',
  '20261108_friend_leagues.sql',
  '20261109_feature_usage.sql',
  '20261110_public_friend_leagues.sql',
  '20261111_friend_league_max_members.sql',
  '20261112_weekly_awards.sql',
  '20261113_user_purchase_discounts.sql',
  '20261114_anonymous_surveys.sql',
  '20261115_app_error_reports.sql',
  '20261209_organizer_rating_reason.sql',
  '20261210_weekly_cards.sql',
  '20261210_profile_covers.sql',
  '20261211_popup_card_audience.sql',
  '20261211_card_equip_log.sql',
  '20261212_milestones_easypoints.sql',
  '20261214_weekly_lineup_nominee.sql',
  '20261215_weekly_lineup_open.sql',
  '20261216_plus_raffle.sql',
  '20261221_match_link_events.sql',
  '20261223_team_change_requests.sql',
  '20261226_plus_locker.sql',
];

const currentFile = fileURLToPath(import.meta.url);
const migrationsDir = path.resolve(path.dirname(currentFile), '../../migrations');
const statusOnly = process.argv.includes('--status');
const dryRun = process.argv.includes('--dry-run');
const verifyFilesOnly = process.argv.includes('--verify-files');

const migrationFiles = (await fs.readdir(migrationsDir))
  .filter((filename) => filename.endsWith('.sql'))
  .sort();
const missingMigrationFiles = migrationOrder.filter((filename) => !migrationFiles.includes(filename));
const unorderedMigrationFiles = migrationFiles.filter((filename) => !migrationOrder.includes(filename));

if (missingMigrationFiles.length || unorderedMigrationFiles.length) {
  if (missingMigrationFiles.length) {
    console.error(`Migraciones declaradas que no existen: ${missingMigrationFiles.join(', ')}`);
  }
  if (unorderedMigrationFiles.length) {
    console.error(`Migraciones SQL no incluidas en migrationOrder: ${unorderedMigrationFiles.join(', ')}`);
  }
  process.exit(1);
}

if (verifyFilesOnly) {
  await Promise.all(migrationOrder.map(async (filename) => {
    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    if (!sql.trim()) throw new Error(`La migración ${filename} está vacía`);
  }));
  console.log(`Inventario de migraciones correcto: ${migrationOrder.length} archivo(s).`);
  process.exit(0);
}

const required = ['DB_HOST','DB_USER','DB_NAME'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`);
  process.exit(1);
}

const connection = await mysql.createConnection({
  host:process.env.DB_HOST,
  port:Number(process.env.DB_PORT || 3306),
  user:process.env.DB_USER,
  password:process.env.DB_PASSWORD,
  database:process.env.DB_NAME,
  multipleStatements:true,
});

let lockAcquired=false;
try {
  const [[lock]]=await connection.query("SELECT GET_LOCK('easyfutbol_schema_migrations',10) AS acquired");
  if (Number(lock.acquired)!==1) throw new Error('Otra ejecución de migraciones está en curso');
  lockAcquired=true;
  await connection.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      filename VARCHAR(255) NOT NULL,
      checksum CHAR(64) NOT NULL,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      execution_ms INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (id),
      UNIQUE KEY uq_schema_migration_filename (filename)
    )`
  );
  const [appliedRows]=await connection.query('SELECT filename,checksum,applied_at FROM schema_migrations ORDER BY id');
  const applied=new Map(appliedRows.map((row)=>[row.filename,row]));
  let pending=0;
  for (const filename of migrationOrder) {
    const sql=await fs.readFile(path.join(migrationsDir,filename),'utf8');
    const checksum=crypto.createHash('sha256').update(sql).digest('hex');
    const previous=applied.get(filename);
    if (previous) {
      if (previous.checksum!==checksum) throw new Error(`La migración aplicada ${filename} ha cambiado. No se continuará.`);
      console.log(`✓ aplicada  ${filename}`);
      continue;
    }
    pending+=1;
    if (statusOnly || dryRun) { console.log(`○ pendiente ${filename}`); continue; }
    const started=Date.now();
    console.log(`→ aplicando ${filename}`);
    await connection.query(sql);
    await connection.query('INSERT INTO schema_migrations (filename,checksum,execution_ms) VALUES (?,?,?)',[filename,checksum,Date.now()-started]);
    console.log(`✓ completada ${filename} (${Date.now()-started} ms)`);
  }
  if (statusOnly || dryRun) console.log(`\n${pending} migración(es) pendiente(s).`);
  else console.log(`\nMigraciones completadas. ${pending} nueva(s) aplicada(s).`);
} catch(error) {
  console.error(`\nMigración detenida: ${error.message}`);
  process.exitCode=1;
} finally {
  if (lockAcquired) await connection.query("SELECT RELEASE_LOCK('easyfutbol_schema_migrations')").catch(()=>{});
  await connection.end();
}
