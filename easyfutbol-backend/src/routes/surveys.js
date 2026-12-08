// Encuestas anónimas para jugadores. Montado en /api/surveys
//
// Las respuestas se guardan sin ningún dato del jugador. Lo único que se guarda
// con su id es la marca "ya vista" (survey_seen), en otra tabla y sin hora.
import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../config/db.js';
import { requireAuth } from '../middlewares/auth.js';
import {
  SURVEYS, getSurveyDefinition, isInSurveyAudience, isSurveyOpen, madridDay, parseSurveyAnswers,
} from '../services/surveyRules.js';

const router = express.Router();

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: 'Demasiadas solicitudes. Prueba de nuevo en unos minutos.' },
});

const SURVEY_COLUMNS = 'survey_key, is_active, starts_at, ends_at, audience_location';

async function getPreferredLocation(db, userId) {
  const [[user]] = await db.query('SELECT preferred_location FROM users WHERE id=? LIMIT 1', [userId]);
  return user?.preferred_location || null;
}

/** Encuesta abierta + jugador de su sede. Devuelve { definition, row } o null. */
async function loadEligibleSurvey(db, key, userId, now = new Date()) {
  const definition = getSurveyDefinition(key);
  if (!definition) return null;
  const [[row]] = await db.query(`SELECT ${SURVEY_COLUMNS} FROM surveys WHERE survey_key=? LIMIT 1`, [key]);
  if (!isSurveyOpen(row, now)) return null;
  if (!isInSurveyAudience(await getPreferredLocation(db, userId), row.audience_location)) return null;
  return { definition, row };
}

/**
 * GET /api/surveys/active
 * La encuesta que le toca a este jugador (solo la clave) o null.
 */
router.get('/active', requireAuth, async (req, res) => {
  try {
    const keys = Object.keys(SURVEYS);
    const now = new Date();
    const [rows] = await pool.query(
      `SELECT ${SURVEY_COLUMNS} FROM surveys WHERE is_active=1 AND survey_key IN (?)`,
      [keys]
    );
    const open = rows.filter((row) => isSurveyOpen(row, now));
    if (!open.length) return res.json({ ok: true, survey: null });

    const preferred = await getPreferredLocation(pool, req.user.id);
    const candidates = open.filter((row) => isInSurveyAudience(preferred, row.audience_location));
    if (!candidates.length) return res.json({ ok: true, survey: null });

    const [seen] = await pool.query(
      'SELECT survey_key FROM survey_seen WHERE user_id=? AND survey_key IN (?)',
      [req.user.id, candidates.map((row) => row.survey_key)]
    );
    const seenKeys = new Set(seen.map((row) => row.survey_key));
    const next = candidates.find((row) => !seenKeys.has(row.survey_key));
    return res.json({ ok: true, survey: next ? { key: next.survey_key } : null });
  } catch (e) {
    console.error('[GET /surveys/active]', e?.message);
    return res.status(500).json({ ok: false, msg: 'No se pudo cargar la encuesta' });
  }
});

/** POST /api/surveys/:key/dismiss — cerrada sin responder: no se vuelve a enseñar. */
router.post('/:key/dismiss', requireAuth, writeLimiter, async (req, res) => {
  try {
    const key = String(req.params.key || '');
    if (!getSurveyDefinition(key)) return res.status(404).json({ ok: false, msg: 'Encuesta no encontrada' });
    await pool.query('INSERT IGNORE INTO survey_seen (survey_key, user_id) VALUES (?,?)', [key, req.user.id]);
    return res.json({ ok: true });
  } catch (e) {
    console.error('[POST /surveys/:key/dismiss]', e?.message);
    return res.status(500).json({ ok: false, msg: 'No se pudo guardar' });
  }
});

/**
 * POST /api/surveys/:key/answer — body { aficion, estadio }
 * Marca "ya vista" y respuesta anónima en la misma transacción. La respuesta no
 * lleva ningún dato del jugador. No se registra el cuerpo en los logs.
 */
router.post('/:key/answer', requireAuth, writeLimiter, async (req, res) => {
  const key = String(req.params.key || '');
  const definition = getSurveyDefinition(key);
  if (!definition) return res.status(404).json({ ok: false, msg: 'Encuesta no encontrada' });
  const answers = parseSurveyAnswers(definition, req.body);
  if (!answers) return res.status(400).json({ ok: false, msg: 'Respuesta no válida' });

  let conn;
  try {
    conn = await pool.getConnection();
    const eligible = await loadEligibleSurvey(conn, key, req.user.id);
    if (!eligible) return res.status(403).json({ ok: false, msg: 'Esta encuesta no está disponible' });

    await conn.beginTransaction();
    const [seen] = await conn.query('INSERT IGNORE INTO survey_seen (survey_key, user_id) VALUES (?,?)', [key, req.user.id]);
    if (!seen.affectedRows) {
      await conn.rollback();
      return res.status(409).json({ ok: false, msg: 'Ya habías respondido esta encuesta' });
    }
    await conn.query(
      `INSERT INTO survey_responses (id, survey_key, q1_option, q2_option, location, answered_on)
       VALUES (?,?,?,?,?,?)`,
      [crypto.randomUUID(), key, answers.q1, answers.q2, definition.locationLabel, madridDay()]
    );
    await conn.commit();
    return res.json({ ok: true });
  } catch (e) {
    if (conn) await conn.rollback().catch(() => {});
    console.error('[POST /surveys/:key/answer]', e?.message);
    return res.status(500).json({ ok: false, msg: 'No se pudo guardar la respuesta' });
  } finally {
    conn?.release();
  }
});

export default router;
