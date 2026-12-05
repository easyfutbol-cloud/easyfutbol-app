import express from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.js';
import { formatMadridAdminDateTime, madridWallTimeToUtc, toMysqlUtc } from '../utils/madridDateTime.js';
import { createSocialNotification } from '../services/socialService.js';
import { resolveOrganizerId } from './adminOrganizers.js';
import {
  createExtraMatchFromWaitlist,
  releaseWaitlistHolds,
  sendWaitlistPushes,
  WaitlistError,
} from '../services/waitlistService.js';

const router = express.Router();

async function notifyMatchPlayers(matchId, title, body, type) {
  try {
    const [players] = await pool.query(
      `SELECT user_id FROM inscriptions
       WHERE match_id=? AND user_id IS NOT NULL AND status IN ('pending','confirmed')
       UNION
       SELECT assigned_user_id FROM inscriptions
       WHERE match_id=? AND assigned_user_id IS NOT NULL AND status IN ('pending','confirmed')`,
      [matchId, matchId]
    );
    await Promise.all(players.map(({user_id:userId})=>createSocialNotification(pool,{
      userId,type,entityType:'match',entityId:Number(matchId),title,body,
      data:{type,screen:'Match',matchId:Number(matchId)},
      dedupeKey:`admin-match:${type}:${matchId}:${userId}:${Date.now()}`,
    })));
  } catch (error) {
    console.error('[ADMIN MATCH NOTIFICATION]', { matchId, type, error: error?.message || error });
  }
}

function mapDbStatusToAdminStatus(status) {
  if (status === 'scheduled') return 'open';
  if (status === 'full') return 'full';
  if (status === 'cancelled') return 'cancelled';
  return 'open';
}

function mapAdminStatusToDbStatus(status) {
  if (status === 'full') return 'full';
  if (status === 'cancelled') return 'cancelled';
  return 'scheduled';
}

async function getConfirmedCount(matchId) {
  const [rows] = await pool.query(
    `
      SELECT COUNT(*) AS total
      FROM inscriptions
      WHERE match_id = ?
        AND status IN ('confirmed', 'paid', 'active')
    `,
    [matchId]
  );

  return Number(rows?.[0]?.total || 0);
}

let assignedUserColumnAvailable;
async function hasAssignedUserIdColumn() {
  if (typeof assignedUserColumnAvailable === 'boolean') return assignedUserColumnAvailable;
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inscriptions'
       AND COLUMN_NAME = 'assigned_user_id' LIMIT 1`
  );
  assignedUserColumnAvailable = rows.length > 0;
  return assignedUserColumnAvailable;
}

// Listado admin de partidos
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { city, status } = req.query;

    let sql = `
      SELECT
        m.id,
        m.title,
        '' AS description,
        m.city,
        COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END) AS location_id,
        COALESCE(l.name, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'Asturias' ELSE 'Valladolid' END) AS location_name,
        COALESCE(f.name,CAST(m.field_id AS CHAR)) AS field_name,
        m.starts_at,
        m.video_available_at,
        m.duration_min,
        DATE(m.starts_at) AS match_date,
        TIME(m.starts_at) AS start_time,
        TIME(DATE_ADD(m.starts_at, INTERVAL m.duration_min MINUTE)) AS end_time,
        m.capacity AS total_slots,
        GREATEST(m.capacity-m.spots_taken,0) AS available_slots,
        (SELECT COUNT(*) FROM inscriptions i WHERE i.match_id=m.id AND i.status IN ('confirmed','paid','active')) confirmed_count,
        (SELECT COUNT(*) FROM match_waitlist mw WHERE mw.match_id=m.id AND mw.status IN ('waiting','offered')) waitlist_count,
        CASE WHEN m.starts_at BETWEEN NOW() AND DATE_ADD(NOW(),INTERVAL 48 HOUR) AND (m.capacity-m.spots_taken)>=3 THEN 1 ELSE 0 END risk,
        CASE
          WHEN m.status = 'scheduled' THEN 'open'
          WHEN m.status = 'full' THEN 'full'
          WHEN m.status = 'cancelled' THEN 'cancelled'
          ELSE 'open'
        END AS status,
        1 AS easypass_required,
        NULL AS shirt_color,
        COALESCE(m.has_aftergame, 0) AS has_aftergame,
        COALESCE(m.is_private, 0) AS is_private,
        m.created_at,
        m.created_at AS updated_at
      FROM matches m LEFT JOIN fields f ON f.id=m.field_id LEFT JOIN locations l ON l.id=m.location_id
      WHERE 1=1
    `;

    const params = [];

    if (city) {
      sql += ' AND m.city = ?';
      params.push(city);
    }

    if (status) {
      sql += ' AND m.status = ?';
      params.push(mapAdminStatusToDbStatus(status));
    }

    sql += ' ORDER BY m.starts_at DESC';

    const [rows] = await pool.query(sql, params);
    res.json(rows.map((row) => {
      const local = formatMadridAdminDateTime(row.starts_at, row.duration_min);
      return {
        ...row,
        local_match_date: local?.match_date,
        local_start_time: local?.start_time,
        local_end_time: local?.end_time,
      };
    }));
  } catch (error) {
    console.error('Error obteniendo partidos admin:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * POST /api/admin/matches/:id/video-available
 * Marca que el vídeo del partido ya está subido y avisa a quienes jugaron:
 * los inscritos confirmados (o quien reclamó la entrada) y cualquiera con
 * estadísticas en el acta. El dedupe por jugador evita avisar dos veces.
 */
router.post('/:id/video-available', requireAuth, requireAdmin, async (req, res) => {
  try {
    const matchId = Number(req.params.id);
    const [[match]] = await pool.query('SELECT id,title,starts_at,video_available_at FROM matches WHERE id=?', [matchId]);
    if (!match) return res.status(404).json({ error: 'Partido no encontrado' });
    if (new Date(match.starts_at).getTime() > Date.now()) return res.status(400).json({ error: 'El partido todavía no se ha jugado' });

    const playerColumn = await hasAssignedUserIdColumn() ? 'COALESCE(i.assigned_user_id,i.user_id)' : 'i.user_id';
    const [players] = await pool.query(
      `SELECT ${playerColumn} AS user_id FROM inscriptions i
       WHERE i.match_id=? AND i.status IN ('confirmed','paid','active') AND ${playerColumn} IS NOT NULL
       UNION
       SELECT user_id FROM match_player_stats WHERE match_id=? AND user_id IS NOT NULL`,
      [matchId, matchId]
    );

    await pool.query('UPDATE matches SET video_available_at=COALESCE(video_available_at,UTC_TIMESTAMP()) WHERE id=?', [matchId]);

    let sent = 0;
    await Promise.all(players.map(async ({ user_id: userId }) => {
      try {
        const ok = await createSocialNotification(pool, {
          userId, type: 'match_video', entityType: 'match', entityId: matchId,
          title: '🎬 ¡Ya está el vídeo del partido!',
          body: `${match.title || 'Tu partido'}: el vídeo ya está disponible. ¡Búscate en las jugadas!`,
          data: { type: 'match_video', screen: 'Match', matchId },
          dedupeKey: `match-video:${matchId}:${userId}`,
        });
        if (ok) sent += 1;
      } catch (error) {
        console.error('[MATCH VIDEO NOTIFICATION]', { matchId, userId, error: error?.message || error });
      }
    }));

    res.json({ ok: true, sent, total: players.length, already_notified: Boolean(match.video_available_at) });
  } catch (error) {
    console.error('[POST /admin/matches/:id/video-available]', error);
    res.status(500).json({ error: 'No se pudo avisar del vídeo' });
  }
});

router.get('/:id/roster', requireAuth, requireAdmin, async (req,res) => {
  try {
    const matchId=Number(req.params.id);
    const [[match]]=await pool.query(`SELECT m.id,m.title,m.starts_at,m.duration_min,m.capacity,m.spots_taken,m.status,COALESCE(m.is_private,0) is_private,f.name field_name FROM matches m LEFT JOIN fields f ON f.id=m.field_id WHERE m.id=?`,[matchId]);
    if(!match)return res.status(404).json({error:'Partido no encontrado'});
    const hasAssignedUser = await hasAssignedUserIdColumn();
    const rosterSql = hasAssignedUser
      ? `SELECT i.id inscription_id,i.status,i.ticket_type,i.created_at,
                COALESCE(assigned.id,buyer.id) user_id,COALESCE(assigned.name,buyer.name) name,COALESCE(assigned.avatar_url,buyer.avatar_url) avatar_url
         FROM inscriptions i JOIN users buyer ON buyer.id=i.user_id LEFT JOIN users assigned ON assigned.id=i.assigned_user_id
         WHERE i.match_id=? AND i.status IN ('pending','confirmed','paid','active') ORDER BY i.created_at ASC`
      : `SELECT i.id inscription_id,i.status,i.ticket_type,i.created_at,
                buyer.id user_id,buyer.name,buyer.avatar_url
         FROM inscriptions i JOIN users buyer ON buyer.id=i.user_id
         WHERE i.match_id=? AND i.status IN ('pending','confirmed','paid','active') ORDER BY i.created_at ASC`;
    const [players]=await pool.query(rosterSql,[matchId]);
    const [waitlist]=await pool.query(
      `SELECT mw.id,mw.status,mw.created_at,mw.offer_expires_at,mw.is_plus_snapshot is_plus,mw.held_easypass,u.id user_id,u.name,u.avatar_url
       FROM match_waitlist mw JOIN users u ON u.id=mw.user_id WHERE mw.match_id=? AND mw.status IN ('waiting','offered')
       ORDER BY FIELD(mw.status,'offered','waiting'),mw.is_plus_snapshot DESC,mw.created_at ASC`,[matchId]
    );
    const groups={white:[],black:[],pending:[]};
    players.forEach(player=>{const color=['white','black'].includes(player.ticket_type)?player.ticket_type:'pending';groups[color].push(player);});
    res.json({ok:true,match:{...match,free_spots:Math.max(Number(match.capacity)-Number(match.spots_taken),0)},...groups,waitlist});
  }catch(error){console.error('[ADMIN ROSTER]',error);res.status(500).json({error:'No se pudo cargar la plantilla'});}
});

router.patch('/:id/roster/:inscriptionId/color', requireAuth, requireAdmin, async (req,res) => {
  try { const color=req.body?.color;if(!['white','black'].includes(color))return res.status(400).json({error:'Color no válido'});const[result]=await pool.query(`UPDATE inscriptions SET ticket_type=? WHERE id=? AND match_id=? AND status IN ('pending','confirmed','paid','active')`,[color,Number(req.params.inscriptionId),Number(req.params.id)]);if(!result.affectedRows)return res.status(404).json({error:'Inscripción no encontrada'});res.json({ok:true,color}); }
  catch(error){console.error('[ADMIN ROSTER COLOR]',error);res.status(500).json({error:'No se pudo cambiar el color'});}
});

router.post('/:id/duplicate', requireAuth, requireAdmin, async (req,res) => {
  try {
    const [[source]]=await pool.query('SELECT * FROM matches WHERE id=?',[Number(req.params.id)]);if(!source)return res.status(404).json({error:'Partido no encontrado'});
    const startsAt=req.body?.starts_at?new Date(req.body.starts_at):new Date(new Date(source.starts_at).getTime()+7*86400000);if(Number.isNaN(startsAt.getTime()))return res.status(400).json({error:'Fecha no válida'});
    const[result]=await pool.query(`INSERT INTO matches(title,field_id,city,location_id,starts_at,duration_min,price_eur,easypass_cost,capacity,spots_taken,status,has_aftergame,organizer_id) VALUES (?,?,?,?,?,?,?,?,?,0,'scheduled',?,?)`,[source.title,source.field_id,source.city,source.location_id,startsAt,source.duration_min,source.price_eur,source.easypass_cost,source.capacity,source.has_aftergame||0,source.organizer_id||null]);
    res.status(201).json({ok:true,id:result.insertId,starts_at:startsAt});
  }catch(error){console.error('[ADMIN DUPLICATE MATCH]',error);res.status(500).json({error:'No se pudo duplicar el partido'});}
});

// Partido extra por demanda: oculto al público e invitación privada a la lista de espera.
router.post('/:id/extra-match', requireAuth, requireAdmin, async (req, res) => {
  try {
    const startsAt = new Date(req.body?.starts_at);
    if (Number.isNaN(startsAt.getTime())) return res.status(400).json({ error: 'Fecha no válida' });
    const result = await createExtraMatchFromWaitlist({ sourceMatchId: Number(req.params.id), startsAt });
    res.status(201).json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof WaitlistError) return res.status(error.status).json({ error: error.message, code: error.code });
    console.error('[ADMIN EXTRA MATCH]', error);
    res.status(500).json({ error: 'No se pudo crear el partido extra' });
  }
});

// Si el partido extra no se llena con invitados, el admin puede abrirlo a todo el mundo.
router.post('/:id/make-public', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('UPDATE matches SET is_private = 0 WHERE id = ?', [Number(req.params.id)]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Partido no encontrado' });
    res.json({ ok: true });
  } catch (error) {
    console.error('[ADMIN MAKE PUBLIC]', error);
    res.status(500).json({ error: 'No se pudo hacer público el partido' });
  }
});

// Obtener detalle de un partido
router.get('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(
      `
        SELECT
          id,
          title,
          '' AS description,
          city,
          CAST(field_id AS CHAR) AS field_name,
          starts_at,
          duration_min,
          DATE(starts_at) AS match_date,
          TIME(starts_at) AS start_time,
          TIME(DATE_ADD(starts_at, INTERVAL duration_min MINUTE)) AS end_time,
          capacity AS total_slots,
          GREATEST(capacity - spots_taken, 0) AS available_slots,
          CASE
            WHEN status = 'scheduled' THEN 'open'
            WHEN status = 'full' THEN 'full'
            WHEN status = 'cancelled' THEN 'cancelled'
            ELSE 'open'
          END AS status,
          1 AS easypass_required,
          NULL AS shirt_color,
          COALESCE(has_aftergame, 0) AS has_aftergame,
          organizer_id,
          created_at,
          created_at AS updated_at
        FROM matches
        WHERE id = ?
        LIMIT 1
      `,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Partido no encontrado' });
    }

    const confirmedCount = await getConfirmedCount(id);

    const local = formatMadridAdminDateTime(rows[0].starts_at, rows[0].duration_min);
    res.json({
      ...rows[0],
      local_match_date: local?.match_date,
      local_start_time: local?.start_time,
      local_end_time: local?.end_time,
      confirmed_count: confirmedCount,
    });
  } catch (error) {
    console.error('Error obteniendo partido admin:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Actualizar partido
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      city,
      field_name,
      match_date,
      start_time,
      end_time,
      total_slots,
      status,
      easypass_required,
      has_aftergame,
      time_zone,
      organizer_id,
    } = req.body;

    const [existingRows] = await pool.query(
      'SELECT id, title, field_id, capacity, spots_taken, starts_at, duration_min, status FROM matches WHERE id = ? LIMIT 1',
      [id]
    );

    if (!existingRows.length) {
      return res.status(404).json({ error: 'Partido no encontrado' });
    }

    const confirmedCount = await getConfirmedCount(id);
    const parsedTotalSlots = Number(total_slots);
    const parsedFieldId = Number(field_name);
    const parsedEasyPassRequired = Number(easypass_required);
    const parsedHasAftergame = Number(has_aftergame) === 1 ? 1 : 0;

    const parseAdminTime = (time) => time_zone === 'Europe/Madrid'
      ? madridWallTimeToUtc(match_date, time)
      : new Date(`${match_date}T${time}:00Z`);
    const startsAt = parseAdminTime(start_time);
    const endsAt = parseAdminTime(end_time);
    if (!startsAt || !endsAt) return res.status(400).json({ error: 'La fecha y las horas no son válidas' });
    const durationMin = Math.round((endsAt.getTime() - startsAt.getTime()) / 60000);

    if (!title || !city || !field_name || !match_date || !start_time || !end_time) {
      return res.status(400).json({ error: 'Faltan campos obligatorios' });
    }

    if (!Number.isInteger(parsedFieldId) || parsedFieldId <= 0) {
      return res.status(400).json({ error: 'field_name debe contener un field_id válido' });
    }

    if (!Number.isInteger(parsedTotalSlots) || parsedTotalSlots <= 0) {
      return res.status(400).json({ error: 'total_slots debe ser un número entero mayor que 0' });
    }

    if (parsedTotalSlots < confirmedCount) {
      return res.status(400).json({
        error: `No puedes poner menos plazas que inscritos confirmados (${confirmedCount})`,
      });
    }

    if (!Number.isInteger(parsedEasyPassRequired) || parsedEasyPassRequired < 0) {
      return res.status(400).json({ error: 'easypass_required debe ser un número entero válido' });
    }

    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || durationMin <= 0) {
      return res.status(400).json({ error: 'La fecha y las horas no son válidas' });
    }

    // Sin organizer_id en el body (versiones antiguas de la app) se conserva el actual.
    const organizerId = organizer_id === undefined ? undefined : await resolveOrganizerId(pool, organizer_id);
    if (organizerId === false) {
      return res.status(400).json({ error: 'El organizador no existe o está desactivado' });
    }

    const dbStatus = mapAdminStatusToDbStatus(status || 'open');
    // "Completo" se calcula a partir de las plazas (is_full), no se guarda como
    // estado: si se guardara, el partido desaparecería de la app y no se
    // reabriría al liberarse una plaza.
    const autoStatus = dbStatus;

    await pool.query(
      `
        UPDATE matches
        SET
          title = ?,
          field_id = ?,
          city = ?,
          starts_at = ?,
          duration_min = ?,
          capacity = ?,
          spots_taken = ?,
          status = ?,
          has_aftergame = ?,
          organizer_id = IF(?, ?, organizer_id)
        WHERE id = ?
      `,
      [
        title,
        parsedFieldId,
        city,
        toMysqlUtc(startsAt),
        durationMin,
        parsedTotalSlots,
        confirmedCount,
        autoStatus,
        parsedHasAftergame,
        organizerId !== undefined ? 1 : 0,
        organizerId ?? null,
        id,
      ]
    );

    const [updatedRows] = await pool.query(
      `
        SELECT
          id,
          title,
          '' AS description,
          city,
          CAST(field_id AS CHAR) AS field_name,
          starts_at,
          duration_min,
          DATE(starts_at) AS match_date,
          TIME(starts_at) AS start_time,
          TIME(DATE_ADD(starts_at, INTERVAL duration_min MINUTE)) AS end_time,
          capacity AS total_slots,
          GREATEST(capacity - spots_taken, 0) AS available_slots,
          CASE
            WHEN status = 'scheduled' THEN 'open'
            WHEN status = 'full' THEN 'full'
            WHEN status = 'cancelled' THEN 'cancelled'
            ELSE 'open'
          END AS status,
          1 AS easypass_required,
          NULL AS shirt_color,
          COALESCE(has_aftergame, 0) AS has_aftergame,
          created_at,
          created_at AS updated_at
        FROM matches
        WHERE id = ?
        LIMIT 1
      `,
      [id]
    );

    const updatedLocal = formatMadridAdminDateTime(updatedRows[0].starts_at, updatedRows[0].duration_min);
    const previous = existingRows[0];
    if (autoStatus === 'cancelled' && previous.status !== 'cancelled') {
      await notifyMatchPlayers(id, 'Partido cancelado', `${title} ha sido cancelado. Abre la app para consultar los detalles.`, 'match_cancelled');
    } else if (
      new Date(previous.starts_at).getTime() !== startsAt.getTime() ||
      Number(previous.field_id) !== parsedFieldId
    ) {
      const when = `${updatedLocal?.match_date || match_date} a las ${String(updatedLocal?.start_time || start_time).slice(0, 5)}`;
      await notifyMatchPlayers(id, 'Cambio en tu partido', `${title} se jugará el ${when}. Revisa el campo y los detalles en la app.`, 'match_updated');
    }
    res.json({
      message: 'Partido actualizado correctamente',
      match: {
        ...updatedRows[0],
        local_match_date: updatedLocal?.match_date,
        local_start_time: updatedLocal?.start_time,
        local_end_time: updatedLocal?.end_time,
        confirmed_count: confirmedCount,
      },
    });
  } catch (error) {
    console.error('Error actualizando partido admin:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Cambiar solo el estado del partido
router.patch('/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = ['draft', 'open', 'full', 'closed', 'cancelled', 'finished'];
    const dbStatus = mapAdminStatusToDbStatus(status);

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Estado no válido' });
    }

    const [[match]] = await pool.query('SELECT id,title,status FROM matches WHERE id=? LIMIT 1', [id]);
    if (!match) return res.status(404).json({ error: 'Partido no encontrado' });

    const [result] = await pool.query(
      `
        UPDATE matches
        SET status = ?
        WHERE id = ?
      `,
      [dbStatus, id]
    );

    if (dbStatus === 'cancelled' && match.status !== 'cancelled') {
      await notifyMatchPlayers(id, 'Partido cancelado', `${match.title} ha sido cancelado. Abre la app para consultar los detalles.`, 'match_cancelled');
    }

    res.json({ message: 'Estado actualizado correctamente' });
  } catch (error) {
    console.error('Error actualizando estado del partido:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * DELETE /api/admin/matches/:id
 * Si hay gente apuntada, primero se les cancela la entrada y se les devuelve
 * el 100% del EasyPass (el partido lo borra la organización, no ellos), y se
 * les avisa. Después se borra todo lo asociado al partido (eventos,
 * estadísticas, inscripciones) y el partido en sí.
 */
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const matchId = Number(req.params.id);
  const conn = await pool.getConnection();
  try {
    const [[match]] = await conn.query('SELECT * FROM matches WHERE id=?', [matchId]);
    if (!match) { conn.release(); return res.status(404).json({ ok: false, msg: 'Partido no encontrado' }); }

    const [assignedPlayers] = await conn.query(
      `SELECT DISTINCT assigned_user_id AS user_id
       FROM inscriptions
       WHERE match_id=? AND status='confirmed' AND assigned_user_id IS NOT NULL`,
      [matchId]
    );
    const locationId = Number(
      match.location_id
      || (['avilés', 'aviles', 'oviedo', 'gijón', 'gijon', 'asturias'].includes(String(match.city || '').toLowerCase()) ? 2 : 1)
    );

    await conn.beginTransaction();

    // Primero se liberan las retenciones de la lista de espera (tienen su propio
    // spend/refund con event_id = partido), para que el cálculo de abajo no las cuente.
    const waitlistPushes = await releaseWaitlistHolds(conn, match, 'cancelled');

    // Lo que se debe a cada uno = EasyPass gastados en este partido menos lo ya devuelto.
    // No se usa inscriptions.payment_type porque la inscripción normal con EasyPass no lo guarda.
    const [buyers] = await conn.query(
      `SELECT user_id, -SUM(amount) AS owed
       FROM easypass_transactions
       WHERE event_id=? AND type IN ('spend', 'refund')
       GROUP BY user_id
       HAVING -SUM(amount) > 0`,
      [matchId]
    );

    // Quienes juegan con una entrada ajena no reciben devolución, pero también hay que avisarles.
    const buyerIds = new Set(buyers.map((buyer) => Number(buyer.user_id)));
    const invitedPlayers = assignedPlayers.filter((player) => !buyerIds.has(Number(player.user_id)));

    for (const buyer of buyers) {
      const refundAmount = Number(buyer.owed);
      await conn.query(
        `INSERT INTO user_easypass_balances (user_id, location_id, balance)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE balance = balance + VALUES(balance)`,
        [buyer.user_id, locationId, refundAmount]
      );
      await conn.query(
        'UPDATE users SET easypass_balance = COALESCE(easypass_balance, 0) + ? WHERE id=?',
        [refundAmount, buyer.user_id]
      );
      await conn.query(
        `INSERT INTO easypass_transactions (user_id, type, amount, description, event_id, created_at)
         VALUES (?, 'refund', ?, ?, ?, NOW())`,
        [buyer.user_id, refundAmount, `Partido eliminado por la organización: devolución de ${refundAmount} EasyPass`, matchId]
      );
    }

    await conn.query('DELETE FROM match_extra_invitations WHERE extra_match_id=? OR source_match_id=?', [matchId, matchId]);
    await conn.query('DELETE FROM match_waitlist WHERE match_id=?', [matchId]);

    await conn.query('UPDATE inscriptions SET status=\'cancelled\' WHERE match_id=? AND status=\'confirmed\'', [matchId]);
    await conn.query('DELETE FROM match_live_events WHERE match_id=?', [matchId]);
    await conn.query('DELETE FROM match_player_stats WHERE match_id=?', [matchId]);
    await conn.query('DELETE FROM inscriptions WHERE match_id=?', [matchId]);
    await conn.query('DELETE FROM matches WHERE id=?', [matchId]);

    await conn.commit();

    await sendWaitlistPushes(waitlistPushes);

    await Promise.all(buyers.map(({ user_id: userId }) => createSocialNotification(pool, {
      userId,
      type: 'match_cancelled',
      entityType: 'match',
      entityId: matchId,
      title: 'Partido eliminado',
      body: `${match.title} ha sido eliminado por la organización. Se te ha devuelto el EasyPass.`,
      data: { type: 'match_cancelled', screen: 'Home' },
      dedupeKey: `admin-match:deleted:${matchId}:${userId}`,
    })).map((p) => p.catch((err) => console.error('[DELETE match notify]', err?.message || err))));

    await Promise.all(invitedPlayers.map(({ user_id: userId }) => createSocialNotification(pool, {
      userId,
      type: 'match_cancelled',
      entityType: 'match',
      entityId: matchId,
      title: 'Partido eliminado',
      body: `${match.title} ha sido eliminado por la organización.`,
      data: { type: 'match_cancelled', screen: 'Home' },
      dedupeKey: `admin-match:deleted:${matchId}:${userId}`,
    })).map((p) => p.catch((err) => console.error('[DELETE match notify]', err?.message || err))));

    res.json({ ok: true, msg: `Partido eliminado. ${buyers.length} jugador(es) reembolsado(s).` });
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('[DELETE /admin/matches/:id]', e);
    res.status(500).json({ ok: false, msg: 'No se pudo eliminar el partido' });
  } finally {
    conn.release();
  }
});

export default router;
