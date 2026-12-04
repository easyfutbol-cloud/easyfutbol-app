// Gol y parada de la semana desde el panel. Montado en /api/admin/weekly-awards
import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.js';
import { positiveId } from '../services/socialService.js';
import { AwardError, createAward, deleteAward, listAwards } from '../services/weeklyAwardsService.js';
import { AWARD_FIRST_WEEK, AWARD_REWARD_FROM_WEEK, currentWeekStart } from '../services/weeklyAwardsRules.js';

const router = Router();
router.use(requireAuth, requireAdmin);

/** GET / — todos los premios + reglas de la pantalla */
router.get('/', async (_req, res) => {
  try {
    const items = await listAwards();
    res.json({
      ok: true,
      items,
      first_week: AWARD_FIRST_WEEK,
      reward_from_week: AWARD_REWARD_FROM_WEEK,
      current_week: currentWeekStart(),
    });
  } catch (error) {
    console.error('[GET /admin/weekly-awards]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar los premios' });
  }
});

/** GET /search-users?q= */
router.get('/search-users', async (req, res) => {
  try {
    const q = String(req.query?.q || '').trim();
    if (q.length < 2) return res.json({ ok: true, data: [] });
    const [rows] = await pool.query(
      `SELECT id, name, avatar_url, preferred_location FROM users WHERE name LIKE ? ORDER BY name ASC LIMIT 20`,
      [`%${q}%`]
    );
    res.json({ ok: true, data: rows });
  } catch (error) {
    console.error('[GET /admin/weekly-awards/search-users]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo buscar jugadores' });
  }
});

/** POST / { category, week_start, location_id, user_id, video_url?, reward } */
router.post('/', async (req, res) => {
  try {
    const userId = positiveId(req.body?.user_id);
    const locationId = positiveId(req.body?.location_id);
    if (!userId) return res.status(400).json({ ok: false, msg: 'Elige al ganador' });
    if (!locationId) return res.status(400).json({ ok: false, msg: 'Elige la sede' });
    const award = await createAward({
      category: req.body?.category,
      weekStart: req.body?.week_start,
      locationId,
      userId,
      videoUrl: req.body?.video_url,
      reward: req.body?.reward === true,
      adminId: Number(req.user.id),
    });
    res.status(201).json({ ok: true, data: award });
  } catch (error) {
    if (error instanceof AwardError) return res.status(error.status).json({ ok: false, msg: error.message });
    console.error('[POST /admin/weekly-awards]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo guardar el ganador' });
  }
});

/** DELETE /:id — el EasyPass ya entregado no se retira */
router.delete('/:id', async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ ok: false, msg: 'Premio no válido' });
    if (!(await deleteAward(id))) return res.status(404).json({ ok: false, msg: 'Premio no encontrado' });
    res.json({ ok: true });
  } catch (error) {
    console.error('[DELETE /admin/weekly-awards]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo quitar el premio' });
  }
});

export default router;
