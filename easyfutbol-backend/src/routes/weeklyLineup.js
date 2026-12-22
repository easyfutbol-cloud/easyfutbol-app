// "El 8 de la semana": votación pública y resultado. Montado en /api/weekly-lineup
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { pool } from '../config/db.js';
import { requireAuth } from '../middlewares/auth.js';
import { POSITIONS, POSITION_SLOTS, attachLineupCards, getMyNomination, getPollWithCandidates, getPollWinners } from '../services/weeklyLineupService.js';
import { LAYERS, renderVoteMeVideo } from '../services/voteMeVideoService.js';

const router = express.Router();

/** GET /api/weekly-lineup/current — votación abierta + mis votos. ?summary=1 (Inicio): sin cartas, que cuestan más. */
router.get('/current', requireAuth, async (req, res) => {
  try {
    const [[poll]] = await pool.query("SELECT id FROM weekly_lineup_polls WHERE status='open' ORDER BY week_start DESC LIMIT 1");
    if (!poll) return res.json({ ok: true, poll: null, candidates: null, my_votes: {}, my_nomination: null });

    const data = await getPollWithCandidates(poll.id);
    // Las cartas para votar de forma visual; si fallan, se vota igual con la foto.
    if (req.query.summary !== '1') {
      await attachLineupCards(data.candidates).catch((error) => console.error('[weekly-lineup cards]', error?.message || error));
    }
    const [myVotes] = await pool.query(
      'SELECT position, candidate_id FROM weekly_lineup_votes WHERE poll_id=? AND user_id=?',
      [poll.id, req.user.id]
    );

    const myVotesByPosition = {};
    for (const position of POSITIONS) myVotesByPosition[position] = [];
    for (const v of myVotes) myVotesByPosition[v.position]?.push(v.candidate_id);

    res.json({
      ok: true,
      poll: data.poll,
      candidates: data.candidates,
      position_limits: POSITION_SLOTS,
      my_votes: myVotesByPosition,
      my_nomination: await getMyNomination(poll.id, req.user.id),
    });
  } catch (e) {
    console.error('[GET /weekly-lineup/current]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar la votación' });
  }
});

// --- vídeo automático "¡VÓTAME!" para nominados ---
const videoDir = path.join(process.cwd(), 'uploads/vote-me-videos');
if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });
const LAYER_NAMES = Object.keys(LAYERS);
const uploadLayers = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, os.tmpdir()),
    filename: (req, file, cb) => cb(null, `voteme-${req.user.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}-${file.fieldname}.png`),
  }),
  limits: { fileSize: 6 * 1024 * 1024, files: LAYER_NAMES.length },
  fileFilter: (_req, file, cb) => (file.mimetype === 'image/png' ? cb(null, true) : cb(new Error('Las capas deben ser PNG'))),
}).fields(LAYER_NAMES.map((name) => ({ name, maxCount: 1 })));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (file) => {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(8);
    fs.readSync(fd, head, 0, 8, 0);
    return head.equals(PNG_SIGNATURE);
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * POST /api/weekly-lineup/vote-me-video (multipart: bg, headline, card, footer en PNG)
 * Solo para quien está nominado en la votación abierta. Devuelve la URL del MP4.
 */
router.post('/vote-me-video', requireAuth, (req, res) => {
  uploadLayers(req, res, async (uploadError) => {
    const files = LAYER_NAMES.map((name) => req.files?.[name]?.[0]?.path).filter(Boolean);
    const cleanup = () => files.forEach((file) => fs.promises.unlink(file).catch(() => {}));
    try {
      if (uploadError) return res.status(400).json({ ok: false, msg: uploadError.message || 'No se pudieron subir las capas' });
      if (files.length !== LAYER_NAMES.length || !files.every(isPng)) {
        return res.status(400).json({ ok: false, msg: 'Faltan capas del vídeo' });
      }
      const [[poll]] = await pool.query("SELECT id FROM weekly_lineup_polls WHERE status='open' ORDER BY week_start DESC LIMIT 1");
      const nomination = poll ? await getMyNomination(poll.id, req.user.id) : null;
      if (!nomination) return res.status(403).json({ ok: false, msg: 'Solo los nominados de esta semana pueden crear el vídeo' });

      const prefix = `user-${req.user.id}-poll-${poll.id}-`;
      const filename = `${prefix}${Date.now()}.mp4`;
      const layers = Object.fromEntries(LAYER_NAMES.map((name) => [name, req.files[name][0].path]));
      await renderVoteMeVideo(layers, path.join(videoDir, filename));
      // Solo se guarda el último vídeo de cada jugador y votación.
      for (const old of await fs.promises.readdir(videoDir)) {
        if (old.startsWith(prefix) && old !== filename) fs.promises.unlink(path.join(videoDir, old)).catch(() => {});
      }
      res.json({ ok: true, url: `/uploads/vote-me-videos/${filename}` });
    } catch (e) {
      console.error('[POST /weekly-lineup/vote-me-video]', e?.message || e);
      res.status(500).json({ ok: false, msg: 'No se pudo crear el vídeo' });
    } finally {
      cleanup();
    }
  });
});

/**
 * POST /api/weekly-lineup/vote/toggle
 * Body: { position, candidate_id }
 * Si el candidato ya estaba elegido en esa posición, se quita. Si no,
 * se añade — siempre que no se haya llegado ya al máximo de esa posición
 * (p.ej. 3 en defensa). Nunca se puede elegir dos veces al mismo candidato.
 */
router.post('/vote/toggle', requireAuth, async (req, res) => {
  try {
    const position = req.body?.position;
    const candidateId = Number(req.body?.candidate_id);

    if (!POSITIONS.includes(position)) return res.status(400).json({ ok: false, msg: 'Posición inválida' });
    if (!Number.isInteger(candidateId) || candidateId <= 0) return res.status(400).json({ ok: false, msg: 'Candidato inválido' });

    const [[poll]] = await pool.query("SELECT id FROM weekly_lineup_polls WHERE status='open' ORDER BY week_start DESC LIMIT 1");
    if (!poll) return res.status(409).json({ ok: false, msg: 'No hay ninguna votación abierta ahora mismo' });

    const [[candidate]] = await pool.query(
      'SELECT id FROM weekly_lineup_candidates WHERE id=? AND poll_id=? AND position=?',
      [candidateId, poll.id, position]
    );
    if (!candidate) return res.status(404).json({ ok: false, msg: 'Ese candidato no está en esta votación' });

    const [[existingVote]] = await pool.query(
      'SELECT id FROM weekly_lineup_votes WHERE poll_id=? AND position=? AND user_id=? AND candidate_id=?',
      [poll.id, position, req.user.id, candidateId]
    );

    if (existingVote) {
      await pool.query('DELETE FROM weekly_lineup_votes WHERE id=?', [existingVote.id]);
      return res.json({ ok: true, msg: 'Voto quitado', selected: false });
    }

    const [[{ total }]] = await pool.query(
      'SELECT COUNT(*) AS total FROM weekly_lineup_votes WHERE poll_id=? AND position=? AND user_id=?',
      [poll.id, position, req.user.id]
    );
    const limit = POSITION_SLOTS[position];
    if (Number(total) >= limit) {
      return res.status(409).json({ ok: false, msg: `Ya has elegido ${limit} en esta posición` });
    }

    await pool.query(
      'INSERT INTO weekly_lineup_votes (poll_id, position, candidate_id, user_id) VALUES (?,?,?,?)',
      [poll.id, position, candidateId, req.user.id]
    );
    res.json({ ok: true, msg: 'Voto registrado', selected: true });
  } catch (e) {
    console.error('[POST /weekly-lineup/vote/toggle]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo registrar el voto' });
  }
});

/** GET /api/weekly-lineup/latest-result — última alineación ganadora (semana cerrada más reciente) */
router.get('/latest-result', requireAuth, async (req, res) => {
  try {
    const [[poll]] = await pool.query("SELECT id, week_start, week_end FROM weekly_lineup_polls WHERE status='closed' ORDER BY week_start DESC LIMIT 1");
    if (!poll) return res.json({ ok: true, poll: null, winners: null });

    const winners = await getPollWinners(poll.id);
    res.json({ ok: true, poll, winners });
  } catch (e) {
    console.error('[GET /weekly-lineup/latest-result]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar el resultado' });
  }
});

export default router;
