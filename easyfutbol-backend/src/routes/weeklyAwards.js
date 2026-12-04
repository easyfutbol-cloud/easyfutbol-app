// Gol y parada de la semana, para jugadores. Montado en /api/weekly-awards
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.js';
import { positiveId } from '../services/socialService.js';
import { getPlayerAwards, listAwards } from '../services/weeklyAwardsService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const locationId = req.query.location_id ? positiveId(req.query.location_id) : null;
    const items = await listAwards({ viewerId: Number(req.user.id), locationId });
    res.json({ ok: true, items });
  } catch (error) {
    console.error('[weekly awards]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar los ganadores' });
  }
});

router.get('/players/:userId', async (req, res) => {
  try {
    const userId = positiveId(req.params.userId);
    if (!userId) return res.status(400).json({ ok: false, msg: 'Usuario no válido' });
    const awards = await getPlayerAwards(Number(req.user.id), userId);
    if (!awards) return res.status(403).json({ ok: false, msg: 'Este perfil no está disponible' });
    res.json({ ok: true, ...awards });
  } catch (error) {
    console.error('[weekly awards player]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar los premios' });
  }
});

export default router;
