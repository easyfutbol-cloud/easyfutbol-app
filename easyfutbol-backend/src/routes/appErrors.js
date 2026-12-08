// Errores de la app: la app los envía y los admins los ven agrupados. Montado en /api
import express from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../config/db.js';
import { getOptionalUser, requireAdmin, requireAuth } from '../middlewares/auth.js';
import { normalizeErrorReport } from '../services/appErrorRules.js';
import { recordErrorReport } from '../services/appErrorService.js';

const router = express.Router();

// Sin sesión también (un fallo en el login o el registro hay que verlo), por eso el límite.
const reportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: 'Demasiados informes' },
});

/** POST /api/app-errors — body { name, message, stack, screen, platform, appVersion, updateId, isFatal } */
router.post('/app-errors', reportLimiter, async (req, res) => {
  try {
    const report = normalizeErrorReport(req.body, { source: 'app' });
    if (!report) return res.status(400).json({ ok: false, msg: 'Informe vacío' });
    const user = getOptionalUser(req);
    await recordErrorReport(report, { userId: Number(user?.id) || null });
    return res.json({ ok: true });
  } catch (error) {
    console.error('[POST /app-errors]', error?.message || error);
    return res.status(500).json({ ok: false });
  }
});

/** GET /api/admin/app-errors?status=open|resolved — los más recientes primero. */
router.get('/admin/app-errors', requireAuth, requireAdmin, async (req, res) => {
  try {
    const resolved = req.query.status === 'resolved';
    const [rows] = await pool.query(
      `SELECT id, source, name, message, stack, screen, platform, app_version, update_id, is_fatal,
              occurrences, last_user_id, first_seen_at, last_seen_at, resolved_at
       FROM app_error_groups
       WHERE resolved_at IS ${resolved ? 'NOT NULL' : 'NULL'}
       ORDER BY last_seen_at DESC
       LIMIT 200`
    );
    const [[summary]] = await pool.query(
      `SELECT SUM(resolved_at IS NULL) AS open_groups,
              SUM(resolved_at IS NULL AND last_seen_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)) AS last_24h
       FROM app_error_groups`
    );
    return res.json({
      ok: true,
      data: rows,
      summary: { open: Number(summary?.open_groups || 0), last24h: Number(summary?.last_24h || 0) },
    });
  } catch (error) {
    console.error('[GET /admin/app-errors]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudieron cargar los errores' });
  }
});

/** POST /api/admin/app-errors/:id/resolve — body { resolved: true|false } */
router.post('/admin/app-errors/:id/resolve', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok: false, msg: 'Id inválido' });
    const resolved = req.body?.resolved !== false;
    await pool.query(`UPDATE app_error_groups SET resolved_at = ${resolved ? 'NOW()' : 'NULL'} WHERE id = ?`, [id]);
    return res.json({ ok: true });
  } catch (error) {
    console.error('[POST /admin/app-errors/resolve]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo actualizar' });
  }
});

export default router;
