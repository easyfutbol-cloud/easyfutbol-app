// Cartas semanales: mi álbum, el de otros jugadores y el diseño que llevo puesto.
// Montado en /api/weekly-cards
import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middlewares/auth.js';
import { positiveId } from '../services/socialService.js';
import { WeeklyCardError, equipCard, getCardEquipsReport, getMyAlbum, getPlayerAlbum } from '../services/weeklyCardService.js';

const router = Router();
router.use(requireAuth);

router.get('/me', async (req, res) => {
  try {
    const album = await getMyAlbum(Number(req.user.id));
    if (!album) return res.status(404).json({ ok: false, msg: 'Usuario no encontrado' });
    res.json({ ok: true, ...album });
  } catch (error) {
    console.error('[weekly cards me]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar tu álbum' });
  }
});

/** GET /api/weekly-cards/admin/equips — Panel → Cartas puestas. */
router.get('/admin/equips', requireAdmin, async (req, res) => {
  try {
    res.json({ ok: true, ...(await getCardEquipsReport()) });
  } catch (error) {
    console.error('[weekly cards admin equips]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar las cartas puestas' });
  }
});

router.put('/me/equipped', async (req, res) => {
  try {
    const raw = req.body?.card_key;
    const key = raw === null || raw === undefined || raw === '' ? null : String(raw);
    const equipped = await equipCard(Number(req.user.id), key);
    res.json({ ok: true, equipped_card_key: equipped });
  } catch (error) {
    if (error instanceof WeeklyCardError) return res.status(error.status).json({ ok: false, msg: error.message });
    console.error('[weekly cards equip]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo cambiar tu carta' });
  }
});

router.get('/players/:userId', async (req, res) => {
  try {
    const userId = positiveId(req.params.userId);
    if (!userId) return res.status(400).json({ ok: false, msg: 'Usuario no válido' });
    const album = await getPlayerAlbum(Number(req.user.id), userId);
    if (!album) return res.status(403).json({ ok: false, msg: 'Este álbum no está disponible' });
    res.json({ ok: true, ...album });
  } catch (error) {
    console.error('[weekly cards player]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar el álbum' });
  }
});

export default router;
