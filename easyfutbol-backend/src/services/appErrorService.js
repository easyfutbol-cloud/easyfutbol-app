// Guarda errores agrupados (app y servidor) en app_error_groups.
import { pool } from '../config/db.js';
import { errorFingerprint, normalizeErrorReport } from './appErrorRules.js';

export async function recordErrorReport(report, { userId = null, db = pool } = {}) {
  const fingerprint = errorFingerprint(report);
  await db.query(
    `INSERT INTO app_error_groups
       (fingerprint, source, name, message, stack, screen, platform, app_version, update_id, is_fatal, last_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       occurrences = occurrences + 1,
       message = VALUES(message),
       stack = COALESCE(VALUES(stack), stack),
       screen = COALESCE(VALUES(screen), screen),
       platform = COALESCE(VALUES(platform), platform),
       app_version = COALESCE(VALUES(app_version), app_version),
       update_id = COALESCE(VALUES(update_id), update_id),
       is_fatal = GREATEST(is_fatal, VALUES(is_fatal)),
       last_user_id = COALESCE(VALUES(last_user_id), last_user_id),
       last_seen_at = CURRENT_TIMESTAMP,
       resolved_at = NULL`,
    [fingerprint, report.source, report.name, report.message, report.stack, report.screen, report.platform,
      report.app_version, report.update_id, report.is_fatal, userId]
  );
  return fingerprint;
}

/** Para errores del propio backend (unhandledRejection, uncaughtException). Nunca lanza. */
export async function recordServerError(error, { fatal = false } = {}) {
  try {
    const report = normalizeErrorReport({
      name: error?.name || 'Error',
      message: error?.message || String(error),
      stack: error?.stack || null,
      platform: 'server',
      appVersion: process.env.APP_VERSION || process.env.npm_package_version || null,
      isFatal: fatal,
    }, { source: 'server' });
    if (report) await recordErrorReport(report);
  } catch (saveError) {
    console.error('[ERRORES] No se pudo guardar el error del servidor:', saveError?.message || saveError);
  }
}
