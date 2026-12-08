// Encuestas anónimas desde el panel de administración. Montado en /api/admin/surveys
import express from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.js';
import {
  DEFAULT_WINDOW_HOURS, activationWindow, buildSurveyResults, getSurveyDefinition, isSurveyOpen, surveyResultsToCsv,
} from '../services/surveyRules.js';

const router = express.Router();

async function loadSurvey(key) {
  const definition = getSurveyDefinition(key);
  if (!definition) return null;
  const [[row]] = await pool.query(
    'SELECT survey_key, is_active, starts_at, ends_at, audience_location FROM surveys WHERE survey_key=? LIMIT 1',
    [key]
  );
  return row ? { definition, row } : null;
}

const describe = (row) => ({
  key: row.survey_key,
  is_active: Boolean(Number(row.is_active)),
  is_open: isSurveyOpen(row),
  starts_at: row.starts_at,
  ends_at: row.ends_at,
  audience_location: row.audience_location,
});

/**
 * GET /api/admin/surveys/:key/results[?format=csv]
 * Recuento por pregunta y opción + cruce de las dos preguntas. Solo respuestas
 * guardadas como "Valladolid" (las únicas que la encuesta acepta).
 */
router.get('/:key/results', requireAuth, requireAdmin, async (req, res) => {
  try {
    const found = await loadSurvey(String(req.params.key || ''));
    if (!found) return res.status(404).json({ ok: false, msg: 'Encuesta no encontrada' });
    const { definition, row } = found;

    const [rows] = await pool.query(
      `SELECT q1_option, q2_option, COUNT(*) AS responses
       FROM survey_responses
       WHERE survey_key=? AND location=?
       GROUP BY q1_option, q2_option`,
      [definition.key, definition.locationLabel]
    );
    const results = buildSurveyResults(definition, rows);

    if (String(req.query.format || '') === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="encuesta-${definition.key}.csv"`);
      return res.send(`﻿${surveyResultsToCsv(definition, results)}`);
    }

    // El jugador que ha visto la encuesta (respondida o cerrada) — solo el total.
    const [[seen]] = await pool.query('SELECT COUNT(*) AS seen FROM survey_seen WHERE survey_key=?', [definition.key]);
    return res.json({
      ok: true,
      survey: describe(row),
      seen: Number(seen?.seen || 0),
      csv: surveyResultsToCsv(definition, results),
      ...results,
    });
  } catch (e) {
    console.error('[GET /admin/surveys/:key/results]', e?.message);
    return res.status(500).json({ ok: false, msg: 'No se pudieron cargar los resultados' });
  }
});

/**
 * PATCH /api/admin/surveys/:key — body { active: boolean, hours?: number }
 * Activar abre una ventana nueva desde ahora (72 h por defecto). Desactivar la
 * oculta al momento sin tocar las fechas.
 */
router.patch('/:key', requireAuth, requireAdmin, async (req, res) => {
  try {
    const found = await loadSurvey(String(req.params.key || ''));
    if (!found) return res.status(404).json({ ok: false, msg: 'Encuesta no encontrada' });
    const key = found.row.survey_key;

    if (req.body?.active === true) {
      const { startsAt, endsAt } = activationWindow(new Date(), req.body?.hours ?? DEFAULT_WINDOW_HOURS);
      await pool.query('UPDATE surveys SET is_active=1, starts_at=?, ends_at=? WHERE survey_key=?', [startsAt, endsAt, key]);
    } else if (req.body?.active === false) {
      await pool.query('UPDATE surveys SET is_active=0 WHERE survey_key=?', [key]);
    } else {
      return res.status(400).json({ ok: false, msg: 'Indica si se activa o se desactiva' });
    }

    const updated = await loadSurvey(key);
    return res.json({ ok: true, survey: describe(updated.row) });
  } catch (e) {
    console.error('[PATCH /admin/surveys/:key]', e?.message);
    return res.status(500).json({ ok: false, msg: 'No se pudo actualizar la encuesta' });
  }
});

export default router;
