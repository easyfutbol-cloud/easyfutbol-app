// Cartas semanales: mi álbum, el de otros jugadores y el diseño que llevo puesto.
// Montado en /api/weekly-cards
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { requireAdmin, requireAuth } from '../middlewares/auth.js';
import { positiveId } from '../services/socialService.js';
import { SignatureImageError, processSignaturePhoto } from '../services/signatureImage.js';
import {
  WeeklyCardError, equipCard, getCardEquipsReport, getMyAlbum, getPlayerAlbum,
  listPendingPlusSignatures, listPlusCardHolders, reviewPlusSignature, setPlusSignatureByAdmin, submitPlusSignature,
} from '../services/weeklyCardService.js';

// Firmas de la carta Plus: la foto llega en memoria, se limpia (PNG
// transparente) y solo se guarda el resultado. Solo jpg/png: es lo que se sabe leer.
const signatureDir = path.join(process.cwd(), 'uploads/plus-signatures');
const uploadSignature = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (['image/jpeg', 'image/png'].includes(file.mimetype) ? cb(null, true) : cb(new SignatureImageError('La foto tiene que ser jpg o png'))),
});
const removeUpload = (url) => {
  if (!url || !url.startsWith('/uploads/plus-signatures/')) return;
  fs.promises.unlink(path.join(signatureDir, path.basename(url))).catch(() => {});
};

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

/** POST /api/weekly-cards/me/plus-signature (multipart "photo") — mi firma, queda pendiente de aprobar. */
router.post('/me/plus-signature', (req, res) => {
  uploadSignature.single('photo')(req, res, async (uploadError) => {
    try {
      if (uploadError) {
        const msg = uploadError instanceof SignatureImageError ? uploadError.message
          : uploadError.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa demasiado (máximo 10 MB)' : 'No se pudo subir la foto';
        return res.status(400).json({ ok: false, msg });
      }
      if (!req.file) return res.status(400).json({ ok: false, msg: 'Falta la foto de tu firma' });
      const { png } = processSignaturePhoto(req.file.buffer, req.file.mimetype);
      await fs.promises.mkdir(signatureDir, { recursive: true });
      const name = `firma-${req.user.id}-${Date.now()}.png`;
      await fs.promises.writeFile(path.join(signatureDir, name), png);
      const url = `/uploads/plus-signatures/${name}`;
      let result;
      try {
        result = await submitPlusSignature(Number(req.user.id), url);
      } catch (error) {
        removeUpload(url);
        throw error;
      }
      removeUpload(result.replaced);
      res.json({ ok: true, pending: result.pending });
    } catch (error) {
      if (error instanceof SignatureImageError) return res.status(422).json({ ok: false, msg: error.message });
      if (error instanceof WeeklyCardError) return res.status(error.status).json({ ok: false, msg: error.message });
      console.error('[weekly cards plus signature]', error);
      res.status(500).json({ ok: false, msg: 'No se pudo guardar tu firma' });
    }
  });
});

/** GET /api/weekly-cards/admin/plus-signatures — Panel → Firmas Plus pendientes. */
router.get('/admin/plus-signatures', requireAdmin, async (_req, res) => {
  try {
    res.json({ ok: true, items: await listPendingPlusSignatures() });
  } catch (error) {
    console.error('[weekly cards admin plus signatures]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar las firmas' });
  }
});

/** POST /api/weekly-cards/admin/plus-signatures/:userId { approve, reason } — aprobar o rechazar. */
router.post('/admin/plus-signatures/:userId', requireAdmin, async (req, res) => {
  try {
    const userId = positiveId(req.params.userId);
    if (!userId) return res.status(400).json({ ok: false, msg: 'Jugador no válido' });
    const approve = req.body?.approve === true;
    const result = await reviewPlusSignature(userId, { approve, reason: req.body?.reason || null });
    // La firma aprobada sustituye a la anterior; la rechazada se borra.
    removeUpload(result.discard);
    res.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof WeeklyCardError) return res.status(error.status).json({ ok: false, msg: error.message });
    console.error('[weekly cards admin plus signature review]', error);
    res.status(500).json({ ok: false, msg: 'No se pudo guardar la revisión' });
  }
});

/** GET /api/weekly-cards/admin/plus-signatures/holders — jugadores con carta Plus (para poner una firma recibida por WhatsApp). */
router.get('/admin/plus-signatures/holders', requireAdmin, async (_req, res) => {
  try {
    res.json({ ok: true, items: await listPlusCardHolders() });
  } catch (error) {
    console.error('[weekly cards admin plus holders]', error);
    res.status(500).json({ ok: false, msg: 'No se pudieron cargar los jugadores' });
  }
});

/** POST /api/weekly-cards/admin/plus-signatures/:userId/photo (multipart "photo") — un admin pone la firma de un jugador, ya aprobada. */
router.post('/admin/plus-signatures/:userId/photo', requireAdmin, (req, res) => {
  uploadSignature.single('photo')(req, res, async (uploadError) => {
    try {
      const userId = positiveId(req.params.userId);
      if (!userId) return res.status(400).json({ ok: false, msg: 'Jugador no válido' });
      if (uploadError) {
        const msg = uploadError instanceof SignatureImageError ? uploadError.message
          : uploadError.code === 'LIMIT_FILE_SIZE' ? 'La foto pesa demasiado (máximo 10 MB)' : 'No se pudo subir la foto';
        return res.status(400).json({ ok: false, msg });
      }
      if (!req.file) return res.status(400).json({ ok: false, msg: 'Falta la foto de la firma' });
      const { png } = processSignaturePhoto(req.file.buffer, req.file.mimetype);
      await fs.promises.mkdir(signatureDir, { recursive: true });
      const name = `firma-${userId}-${Date.now()}.png`;
      await fs.promises.writeFile(path.join(signatureDir, name), png);
      const url = `/uploads/plus-signatures/${name}`;
      let result;
      try {
        result = await setPlusSignatureByAdmin(userId, url);
      } catch (error) {
        removeUpload(url);
        throw error;
      }
      result.discard.forEach(removeUpload);
      res.json({ ok: true, user_id: result.user_id, signature_url: result.signature_url });
    } catch (error) {
      if (error instanceof SignatureImageError) return res.status(422).json({ ok: false, msg: error.message });
      if (error instanceof WeeklyCardError) return res.status(error.status).json({ ok: false, msg: error.message });
      console.error('[weekly cards admin plus signature photo]', error);
      res.status(500).json({ ok: false, msg: 'No se pudo guardar la firma' });
    }
  });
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
