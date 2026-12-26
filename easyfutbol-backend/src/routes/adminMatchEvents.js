// Registro en directo de goles, paradas y MVP de un partido, sobre jugadores
// reales del roster — alimenta directamente las estadísticas oficiales.
// Montado en /api/admin/matches/:matchId/events
import express from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.js';
import { applyEventStatDelta, setMvp, clearMvp, applyMatchResult, notifyMatchResultToPlayers } from '../services/matchLiveStatsService.js';
import { syncEngagementAfterMatch } from '../services/engagementService.js';
import { syncMonthlyAfterMatch } from '../services/plusMonthlyService.js';
import { capOccurredAt, minuteFromOccurredAt, parseOccurredAt } from '../utils/matchEventTime.js';

const router = express.Router({ mergeParams: true });

const EVENT_COLUMNS = `e.id, e.match_id, e.type, e.minute, e.occurred_at, e.user_id, e.assist_user_id, e.team_color,
                       e.guest_player_name, e.guest_assist_name,
                       CAST(e.is_candidate AS UNSIGNED) AS is_candidate, e.created_at,
                       COALESCE(scorer.name, e.guest_player_name) AS player_name, scorer.avatar_url AS player_avatar_url,
                       COALESCE(assist.name, e.guest_assist_name) AS assist_name`;

async function getMatch(matchId) {
  const [[match]] = await pool.query(
    `SELECT m.id, m.title, m.starts_at, m.status, f.name AS field_name
     FROM matches m LEFT JOIN fields f ON f.id = m.field_id WHERE m.id = ?`,
    [matchId]
  );
  return match || null;
}

async function getEventById(id) {
  const [[row]] = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM match_live_events e
     LEFT JOIN users scorer ON scorer.id = e.user_id
     LEFT JOIN users assist ON assist.id = e.assist_user_id
     WHERE e.id=? LIMIT 1`,
    [id]
  );
  return row || null;
}

/**
 * Antes solo se admitían jugadores apuntados (confirmados) a este partido en
 * concreto. Eso bloqueaba goles de gente que jugó sin estar en el roster
 * (fichas sueltas, invitados que ya tienen cuenta pero no entrada para este
 * partido...), así que ahora basta con que el usuario exista en la app.
 */
async function isPlayableUser(userId) {
  const [[row]] = await pool.query('SELECT 1 FROM users WHERE id=? LIMIT 1', [userId]);
  return !!row;
}

/** Nombre de un jugador sin cuenta en la app: recortado y con un tope de longitud. */
function cleanGuestName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return null;
  return name.slice(0, 80);
}

/** GET /api/admin/matches/:matchId/events — lista cronológica de goles, paradas y MVP */
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const matchId = Number(req.params.matchId);
    if (!Number.isInteger(matchId) || matchId <= 0) return res.status(400).json({ ok: false, msg: 'ID de partido inválido' });

    const match = await getMatch(matchId);
    if (!match) return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });

    const [events] = await pool.query(
      `SELECT ${EVENT_COLUMNS} FROM match_live_events e
       LEFT JOIN users scorer ON scorer.id = e.user_id
       LEFT JOIN users assist ON assist.id = e.assist_user_id
       WHERE e.match_id=? ORDER BY FIELD(e.type,'mvp','goal','save'), e.minute ASC, e.occurred_at ASC, e.id ASC`,
      [matchId]
    );

    res.json({ ok: true, match, data: events });
  } catch (e) {
    console.error('[GET /admin/matches/:matchId/events]', e);
    res.status(500).json({ ok: false, msg: 'Error listando los eventos del partido' });
  }
});

/**
 * GET /api/admin/matches/:matchId/events/search-players?q=texto
 * Busca cualquier jugador de la app por nombre, esté o no apuntado a este
 * partido — para poder anotarle un gol/asistencia/parada aunque no tenga
 * entrada en este partido concreto.
 */
router.get('/search-players', requireAuth, requireAdmin, async (req, res) => {
  try {
    const q = String(req.query?.q || '').trim();
    if (q.length < 2) return res.json({ ok: true, data: [] });

    const like = `%${q}%`;
    const [rows] = await pool.query(
      `SELECT id, name, avatar_url FROM users WHERE name LIKE ? ORDER BY name ASC LIMIT 20`,
      [like]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error('[GET /admin/matches/:matchId/events/search-players]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo buscar jugadores' });
  }
});

/**
 * POST /api/admin/matches/:matchId/events
 * Body: { type: 'goal'|'save'|'mvp', occurred_at?, minute?, user_id | guest_name, assist_user_id? | assist_guest_name?, team_color?, is_candidate? }
 * occurred_at es la hora real capturada al pulsar el botón; si no llega minuto
 * se calcula a partir de ella. Las versiones antiguas solo envían el minuto.
 * Admite jugadores sin cuenta en la app (guest_name / assist_guest_name): se
 * guardan por nombre y no entran en match_player_stats (no cuentan para el
 * ranking oficial), por eso el MVP no puede ser un invitado.
 */
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const matchId = Number(req.params.matchId);
    if (!Number.isInteger(matchId) || matchId <= 0) { conn.release(); return res.status(400).json({ ok: false, msg: 'ID de partido inválido' }); }

    const match = await getMatch(matchId);
    if (!match) { conn.release(); return res.status(404).json({ ok: false, msg: 'Partido no encontrado' }); }

    const type = req.body?.type;
    if (!['goal', 'save', 'mvp'].includes(type)) { conn.release(); return res.status(400).json({ ok: false, msg: 'Tipo de evento inválido' }); }

    let userId = null;
    let guestPlayerName = null;
    if (req.body?.user_id !== undefined && req.body?.user_id !== null && req.body?.user_id !== '') {
      userId = Number(req.body.user_id);
      if (!Number.isInteger(userId) || userId <= 0) { conn.release(); return res.status(400).json({ ok: false, msg: 'Selecciona un jugador' }); }
      if (!(await isPlayableUser(userId))) { conn.release(); return res.status(400).json({ ok: false, msg: 'Ese jugador no existe' }); }
    } else {
      guestPlayerName = cleanGuestName(req.body?.guest_name);
      if (!guestPlayerName) { conn.release(); return res.status(400).json({ ok: false, msg: 'Selecciona un jugador' }); }
      if (type === 'mvp') { conn.release(); return res.status(400).json({ ok: false, msg: 'El MVP tiene que ser un jugador con cuenta en la app, porque cuenta para el ranking.' }); }
    }

    let minute = null;
    let occurredAt = null;
    if (type !== 'mvp') {
      const hasMinute = req.body?.minute !== undefined && req.body?.minute !== null;
      if (req.body?.occurred_at !== undefined && req.body?.occurred_at !== null) {
        occurredAt = parseOccurredAt(req.body.occurred_at);
        if (!occurredAt) { conn.release(); return res.status(400).json({ ok: false, msg: 'Hora inválida' }); }
        occurredAt = capOccurredAt(occurredAt);
      } else if (!hasMinute) {
        occurredAt = new Date();
      }
      minute = hasMinute ? Number(req.body.minute) : minuteFromOccurredAt(occurredAt, match.starts_at);
      if (!Number.isInteger(minute) || minute < 0 || minute > 200) { conn.release(); return res.status(400).json({ ok: false, msg: 'Minuto inválido' }); }
    }

    let assistUserId = null;
    let guestAssistName = null;
    if (type === 'goal') {
      if (req.body?.assist_user_id) {
        assistUserId = Number(req.body.assist_user_id);
        if (userId && assistUserId === userId) { conn.release(); return res.status(400).json({ ok: false, msg: 'La asistencia no puede ser del mismo jugador' }); }
        if (!(await isPlayableUser(assistUserId))) { conn.release(); return res.status(400).json({ ok: false, msg: 'El jugador de la asistencia no existe' }); }
      } else if (req.body?.assist_guest_name) {
        guestAssistName = cleanGuestName(req.body.assist_guest_name);
      }
    }

    const teamColor = req.body?.team_color;
    if (teamColor && !['white', 'black'].includes(teamColor)) { conn.release(); return res.status(400).json({ ok: false, msg: 'Equipo inválido' }); }

    await conn.beginTransaction();

    if (type === 'mvp') {
      await conn.query('DELETE FROM match_live_events WHERE match_id=? AND type=\'mvp\'', [matchId]);
      await setMvp(conn, matchId, userId);
    } else {
      await applyEventStatDelta(conn, { matchId, type, userId, assistUserId }, 1);
    }

    const [result] = await conn.query(
      `INSERT INTO match_live_events (match_id, type, minute, occurred_at, user_id, guest_player_name, assist_user_id, guest_assist_name, team_color, is_candidate, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [matchId, type, minute, occurredAt, userId, guestPlayerName, assistUserId, guestAssistName, teamColor || null, req.body?.is_candidate ? 1 : 0, req.user?.id || null]
    );

    await conn.commit();
    const event = await getEventById(result.insertId);
    res.status(201).json({ ok: true, msg: 'Evento registrado', data: event });
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('[POST /admin/matches/:matchId/events]', e);
    res.status(500).json({ ok: false, msg: 'Error registrando el evento' });
  } finally {
    conn.release();
  }
});

/**
 * PUT /api/admin/matches/:matchId/events/:eventId
 * Actualiza hora, minuto, jugador, asistencia, equipo o estrella — recalculando
 * las estadísticas si cambia el jugador o la asistencia.
 */
router.put('/:eventId', requireAuth, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const matchId = Number(req.params.matchId);
    const eventId = Number(req.params.eventId);
    if (!Number.isInteger(eventId) || eventId <= 0) { conn.release(); return res.status(400).json({ ok: false, msg: 'ID de evento inválido' }); }

    const current = await getEventById(eventId);
    if (!current || current.match_id !== matchId) { conn.release(); return res.status(404).json({ ok: false, msg: 'Evento no encontrado' }); }

    let minute = current.minute;
    let occurredAt = current.occurred_at;
    if (req.body?.occurred_at !== undefined && current.type !== 'mvp') {
      occurredAt = parseOccurredAt(req.body.occurred_at);
      if (!occurredAt) { conn.release(); return res.status(400).json({ ok: false, msg: 'Hora inválida' }); }
      occurredAt = capOccurredAt(occurredAt);
      const match = await getMatch(matchId);
      minute = minuteFromOccurredAt(occurredAt, match?.starts_at);
    }
    if (req.body?.minute !== undefined && current.type !== 'mvp') {
      minute = Number(req.body.minute);
      if (!Number.isInteger(minute) || minute < 0 || minute > 200) { conn.release(); return res.status(400).json({ ok: false, msg: 'Minuto inválido' }); }
    }

    let userId = current.user_id;
    if (req.body?.user_id !== undefined) {
      userId = Number(req.body.user_id);
      if (!Number.isInteger(userId) || userId <= 0) { conn.release(); return res.status(400).json({ ok: false, msg: 'Selecciona un jugador' }); }
      if (!(await isPlayableUser(userId))) { conn.release(); return res.status(400).json({ ok: false, msg: 'Ese jugador no existe' }); }
    }

    let assistUserId = current.assist_user_id;
    if (req.body?.assist_user_id !== undefined) {
      assistUserId = req.body.assist_user_id ? Number(req.body.assist_user_id) : null;
      if (assistUserId) {
        if (assistUserId === userId) { conn.release(); return res.status(400).json({ ok: false, msg: 'La asistencia no puede ser del mismo jugador' }); }
        if (!(await isPlayableUser(assistUserId))) { conn.release(); return res.status(400).json({ ok: false, msg: 'El jugador de la asistencia no existe' }); }
      }
    }

    let teamColor = current.team_color;
    if (req.body?.team_color !== undefined) {
      teamColor = req.body.team_color;
      if (teamColor && !['white', 'black'].includes(teamColor)) { conn.release(); return res.status(400).json({ ok: false, msg: 'Equipo inválido' }); }
    }

    const isCandidate = req.body?.is_candidate !== undefined ? (req.body.is_candidate ? 1 : 0) : current.is_candidate;

    await conn.beginTransaction();

    if (current.type === 'mvp') {
      if (userId !== current.user_id) await setMvp(conn, matchId, userId);
    } else {
      const playerChanged = userId !== current.user_id;
      const assistChanged = assistUserId !== current.assist_user_id;
      if (playerChanged || assistChanged) {
        await applyEventStatDelta(conn, { matchId, type: current.type, userId: current.user_id, assistUserId: current.assist_user_id }, -1);
        await applyEventStatDelta(conn, { matchId, type: current.type, userId, assistUserId }, 1);
      }
    }

    await conn.query(
      'UPDATE match_live_events SET minute=?, occurred_at=?, user_id=?, assist_user_id=?, team_color=?, is_candidate=? WHERE id=?',
      [minute, occurredAt, userId, assistUserId, teamColor || null, isCandidate, eventId]
    );

    await conn.commit();
    const event = await getEventById(eventId);
    res.json({ ok: true, msg: 'Evento actualizado', data: event });
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('[PUT /admin/matches/:matchId/events/:eventId]', e);
    res.status(500).json({ ok: false, msg: 'Error actualizando el evento' });
  } finally {
    conn.release();
  }
});

/** DELETE /api/admin/matches/:matchId/events/:eventId */
router.delete('/:eventId', requireAuth, requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const matchId = Number(req.params.matchId);
    const eventId = Number(req.params.eventId);

    const current = await getEventById(eventId);
    if (!current || current.match_id !== matchId) { conn.release(); return res.status(404).json({ ok: false, msg: 'Evento no encontrado' }); }

    await conn.beginTransaction();
    if (current.type === 'mvp') {
      await clearMvp(conn, matchId, current.user_id);
    } else {
      await applyEventStatDelta(conn, { matchId, type: current.type, userId: current.user_id, assistUserId: current.assist_user_id }, -1);
    }
    await conn.query('DELETE FROM match_live_events WHERE id=? AND match_id=?', [eventId, matchId]);
    await conn.commit();

    res.json({ ok: true, msg: 'Evento eliminado' });
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('[DELETE /admin/matches/:matchId/events/:eventId]', e);
    res.status(500).json({ ok: false, msg: 'Error eliminando el evento' });
  } finally {
    conn.release();
  }
});

/**
 * POST /api/admin/matches/:matchId/events/result
 * Body: { winner: 'white'|'black'|'draw' } — aplica win/loss/draw a todos los
 * jugadores confirmados según su camiseta, para completar el ranking.
 */
router.post('/result', requireAuth, requireAdmin, async (req, res) => {
  try {
    const matchId = Number(req.params.matchId);
    const winner = req.body?.winner;
    if (!['white', 'black', 'draw'].includes(winner)) return res.status(400).json({ ok: false, msg: 'Resultado inválido' });

    const updated = await applyMatchResult(matchId, winner);

    // Aviso con la actuación personal de cada jugador. Si falla no tiene que
    // tumbar la respuesta: el resultado ya se aplicó y quedó guardado.
    let notified = 0;
    try {
      notified = (await notifyMatchResultToPlayers(matchId)).sent;
    } catch (notifyError) {
      console.error('[POST /admin/matches/:matchId/events/result] aviso', notifyError?.message || notifyError);
    }

    // Retos y racha: mismo criterio, el acta ya está guardada pase lo que pase.
    try {
      await syncEngagementAfterMatch(matchId);
      await syncMonthlyAfterMatch(pool, matchId).catch((error) => console.error('[adminMatchEvents] pieza del mes', error?.message || error));
    } catch (engagementError) {
      console.error('[POST /admin/matches/:matchId/events/result] retos', engagementError?.message || engagementError);
    }

    res.json({ ok: true, msg: `Resultado aplicado a ${updated} jugador(es)`, notified });
  } catch (e) {
    console.error('[POST /admin/matches/:matchId/events/result]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo aplicar el resultado' });
  }
});

/** GET /api/admin/matches/:matchId/events/summary — resumen listo para hacer los recortes */
router.get('/summary', requireAuth, requireAdmin, async (req, res) => {
  try {
    const matchId = Number(req.params.matchId);
    const match = await getMatch(matchId);
    if (!match) return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });

    const [events] = await pool.query(
      `SELECT ${EVENT_COLUMNS} FROM match_live_events e
       LEFT JOIN users scorer ON scorer.id = e.user_id
       LEFT JOIN users assist ON assist.id = e.assist_user_id
       WHERE e.match_id=? ORDER BY e.minute ASC, e.occurred_at ASC, e.id ASC`,
      [matchId]
    );

    const goals = events.filter((e) => e.type === 'goal');
    const saves = events.filter((e) => e.type === 'save');
    const mvp = events.find((e) => e.type === 'mvp') || null;

    res.json({
      ok: true,
      match,
      data: {
        goals,
        saves,
        mvp,
        goal_candidates: goals.filter((e) => e.is_candidate),
        save_candidates: saves.filter((e) => e.is_candidate),
      },
    });
  } catch (e) {
    console.error('[GET /admin/matches/:matchId/events/summary]', e);
    res.status(500).json({ ok: false, msg: 'Error generando el resumen' });
  }
});

export default router;
