// Montado en /api/hall-of-fame
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import { positiveId } from '../services/socialService.js';
import { getHallOfFame, getPlayerPlaques, listHallOfFameCards } from '../services/hallOfFameService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const locationId = req.query.location_id ? positiveId(req.query.location_id) : null;
    if (req.query.location_id && !locationId) return res.status(400).json({ ok: false, msg: 'Sede no válida' });
    const hall = await getHallOfFame(Number(req.user.id), { locationId, year: positiveId(req.query.season) || null });
    if (!hall) return res.status(404).json({ ok: false, msg: 'Todavía no hay datos de esta sede' });
    res.json({ ok: true, ...hall });
  } catch (error) {
    console.error('[hall of fame]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar el Hall of Fame' });
  }
});

// Sin season (apps antiguas): las de 2026, que son las que saben pintar.
router.get('/cards', async (req, res) => {
  try {
    res.json({ ok: true, items: await listHallOfFameCards(Number(req.user.id), { year: positiveId(req.query.season) || 2026 }) });
  } catch (error) {
    console.error('[hall of fame cards]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar las cartas' });
  }
});

router.get('/players/:userId', async (req, res) => {
  try {
    const userId = positiveId(req.params.userId);
    if (!userId) return res.status(400).json({ ok: false, msg: 'Usuario no válido' });
    const items = await getPlayerPlaques(Number(req.user.id), userId);
    if (!items) return res.status(403).json({ ok: false, msg: 'Este perfil no está disponible' });
    res.json({ ok: true, items });
  } catch (error) {
    console.error('[hall of fame player]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar las placas' });
  }
});

export default router;
