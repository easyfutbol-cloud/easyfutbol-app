// Cambio de equipo (ventaja Plus). Si hay hueco en el otro equipo se cambia al momento;
// si no, se avisa a los del otro equipo y el primero que acepta intercambia el sitio.
// Todo lo que mueve plazas bloquea antes el partido, así que nunca se cruzan dos cambios.
import { pool } from '../config/db.js';
import { createSocialNotification } from './socialService.js';
import { getPlusFairPlayStatus } from './plusFairPlayService.js';
import { markSchedulerFailure, markSchedulerSuccess, registerScheduler } from './operationalHealthService.js';
import {
  acceptsTeamChanges,
  canNotifyNow,
  colorRemaining,
  oppositeColor,
  teamChangeBlock,
  shirtName,
  teamName,
  TEAM_CHANGE_CUTOFF_HOURS,
  TEAM_CHANGE_REWARD,
} from './teamChangeRules.js';

export class TeamChangeError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PLAYER = 'COALESCE(i.assigned_user_id, i.user_id)';
const gone = () => new TeamChangeError(409, 'GONE', 'Esta solicitud ya no está disponible.');

async function inTransaction(work, retries = 2) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    // Puede cruzarse con una baja del mismo partido: se repite entero.
    if (error?.code !== 'ER_LOCK_DEADLOCK' || !retries) throw error;
  } finally {
    conn.release();
  }
  return inTransaction(work, retries - 1);
}

async function getMatch(db, matchId, lock = false) {
  const [[match]] = await db.query(
    `SELECT id, title, starts_at, capacity, status FROM matches WHERE id = ?${lock ? ' FOR UPDATE' : ''}`,
    [matchId]
  );
  if (!match) throw new TeamChangeError(404, 'NOT_FOUND', 'Partido no encontrado');
  return match;
}

async function getSeats(db, matchId, lock = false) {
  const [rows] = await db.query(
    `SELECT i.id, i.ticket_type, ${PLAYER} AS player_id
     FROM inscriptions i WHERE i.match_id = ? AND i.status = 'confirmed'${lock ? ' FOR UPDATE' : ''}`,
    [matchId]
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), player_id: Number(row.player_id) }));
}

async function getTaken(db, matchId) {
  const [rows] = await db.query(
    `SELECT ticket_type, COUNT(*) AS total FROM inscriptions
     WHERE match_id = ? AND status IN ('pending','confirmed') GROUP BY ticket_type`,
    [matchId]
  );
  return Object.fromEntries(rows.map((row) => [row.ticket_type, Number(row.total)]));
}

async function getNames(db, ids) {
  if (!ids.length) return new Map();
  const [rows] = await db.query('SELECT id, name, avatar_url FROM users WHERE id IN (?)', [ids]);
  return new Map(rows.map((row) => [Number(row.id), row]));
}

const setColor = (db, seatId, color) => db.query('UPDATE inscriptions SET ticket_type = ? WHERE id = ?', [color, seatId]);

// La solicitud vale mientras su plaza siga siendo suya y del color de partida.
const requestSeat = (seats, request) => seats.find((seat) => seat.id === Number(request.inscription_id)
  && seat.player_id === Number(request.user_id) && seat.ticket_type === request.from_color);

/** Intercambia las dos plazas y premia a quien cede la suya (una vez por partido). */
async function swapSeats(conn, { match, request, seat, adminId = null, reward = true }) {
  await setColor(conn, request.inscription_id, request.to_color);
  await setColor(conn, seat.id, request.from_color);
  await conn.query(
    `UPDATE match_team_change_requests
     SET status = 'done', accepted_by = ?, accepted_inscription_id = ?, resolved_by_admin = ?, resolved_at = NOW() WHERE id = ?`,
    [seat.player_id, seat.id, adminId, request.id]
  );
  // Si quien acepta también había pedido cambiar, ya lo tiene.
  await conn.query(
    `UPDATE match_team_change_requests SET status = 'done', resolved_at = NOW()
     WHERE match_id = ? AND user_id = ? AND status = 'open'`,
    [match.id, seat.player_id]
  );
  if (!reward) return false;
  const [result] = await conn.query(
    `INSERT IGNORE INTO easypoints_ledger (user_id, amount, source_type, source_key, description)
     VALUES (?, ?, 'team_change', ?, 'Cambiaste el sitio a un compañero')`,
    [seat.player_id, TEAM_CHANGE_REWARD, `team-change:${match.id}`]
  );
  return result.affectedRows > 0;
}

async function notify(userId, { match, requestId, kind, title, body, actorId = null }) {
  await createSocialNotification(pool, {
    userId,
    actorId,
    type: 'match_updated',
    entityType: 'match',
    entityId: Number(match.id),
    title,
    body,
    data: { type: 'match_updated', screen: 'Match', matchId: Number(match.id) },
    dedupeKey: `team-change:${requestId}:${kind}:${userId}`,
  }).catch((error) => console.error('[TEAM CHANGE] No se pudo avisar:', error?.message || error));
}

const movedNotice = (match, request, body) => ({
  match, requestId: request.id, kind: 'moved', title: `Ya estás en ${teamName(request.to_color)}`, body,
});

async function hasFriendsIn(db, userId, ids) {
  if (!ids.length) return false;
  const [[row]] = await db.query(
    `SELECT 1 AS found FROM friendships
     WHERE status = 'accepted' AND ((user_low_id = ? AND user_high_id IN (?)) OR (user_high_id = ? AND user_low_id IN (?))) LIMIT 1`,
    [userId, ids, userId, ids]
  );
  return Boolean(row);
}

const playersWithOneSeat = (seats, color) => {
  const count = new Map();
  seats.forEach((seat) => count.set(seat.player_id, (count.get(seat.player_id) || 0) + 1));
  return seats.filter((seat) => seat.ticket_type === color && count.get(seat.player_id) === 1).map((seat) => seat.player_id);
};

/** Avisa una sola vez al otro equipo. De noche espera a la mañana (lo retoma el programador). */
async function notifyOtherTeam(match, request, now) {
  if (!canNotifyNow(match.starts_at, now)) return 0;
  const [claimed] = await pool.query(
    `UPDATE match_team_change_requests SET notified_at = NOW() WHERE id = ? AND status = 'open' AND notified_at IS NULL`,
    [request.id]
  );
  if (!claimed.affectedRows) return 0;
  const seats = await getSeats(pool, match.id);
  const rivals = playersWithOneSeat(seats, request.to_color);
  const names = await getNames(pool, [Number(request.user_id)]);
  const name = names.get(Number(request.user_id))?.name || 'Un jugador';
  const friends = await hasFriendsIn(pool, Number(request.user_id), rivals);
  for (const userId of rivals) {
    await notify(userId, {
      match,
      requestId: request.id,
      kind: 'offer',
      actorId: Number(request.user_id),
      title: '¿Cambias de equipo?',
      body: `${name} quiere pasarse a ${teamName(request.to_color)}${friends ? ' para jugar con sus amigos' : ''} en ${match.title}. Si le cambias el sitio, ganas ${TEAM_CHANGE_REWARD} EasyPoints.`,
    });
  }
  return rivals.length;
}

export async function getTeamChangeState({ matchId, userId, now = new Date() }) {
  const match = await getMatch(pool, matchId);
  const allSeats = await getSeats(pool, matchId);
  const seats = allSeats.filter((seat) => seat.player_id === Number(userId));
  const base = { cutoff_hours: TEAM_CHANGE_CUTOFF_HOURS, reward: TEAM_CHANGE_REWARD };
  if (!seats.length || !acceptsTeamChanges(match, now)) {
    return { ...base, block: teamChangeBlock({ match, seats, now }).code, mine: null, incoming: [] };
  }

  const [requests] = await pool.query(
    `SELECT id, user_id, inscription_id, from_color, to_color, status, created_at
     FROM match_team_change_requests WHERE match_id = ? AND (user_id = ? OR status = 'open') ORDER BY id`,
    [matchId, userId]
  );
  const own = requests.filter((request) => Number(request.user_id) === Number(userId));
  const mine = own.find((request) => request.status === 'open' && requestSeat(allSeats, request));
  const plus = await getPlusFairPlayStatus(pool, userId);
  const block = mine ? null : teamChangeBlock({ match, seats, plus, requests: own, now });
  const color = seats.length === 1 ? seats[0].ticket_type : null;

  let incoming = [];
  if (color) {
    const [declined] = await pool.query(
      `SELECT d.request_id FROM match_team_change_declines d
       JOIN match_team_change_requests r ON r.id = d.request_id WHERE d.user_id = ? AND r.match_id = ?`,
      [userId, matchId]
    );
    const hidden = new Set(declined.map((row) => Number(row.request_id)));
    const open = requests.filter((request) => request.status === 'open' && Number(request.user_id) !== Number(userId)
      && request.to_color === color && !hidden.has(Number(request.id)) && requestSeat(allSeats, request));
    const names = await getNames(pool, open.map((request) => Number(request.user_id)));
    incoming = open.map((request) => ({
      id: Number(request.id),
      user_id: Number(request.user_id),
      name: names.get(Number(request.user_id))?.name || 'Jugador',
      avatar_url: names.get(Number(request.user_id))?.avatar_url || null,
      your_new_color: request.from_color,
    }));
  }

  return {
    ...base,
    is_plus: plus.isActive,
    color,
    to_color: color ? oppositeColor(color) : null,
    slot_free: color ? colorRemaining(match.capacity, await getTaken(pool, matchId), oppositeColor(color)) > 0 : false,
    block: block?.code || null,
    block_msg: block?.msg || null,
    mine: mine ? { id: Number(mine.id), to_color: mine.to_color, created_at: mine.created_at } : null,
    incoming,
  };
}

export async function requestTeamChange({ matchId, userId, now = new Date() }) {
  const plus = await getPlusFairPlayStatus(pool, userId);
  const result = await inTransaction(async (conn) => {
    const match = await getMatch(conn, matchId, true);
    const allSeats = await getSeats(conn, matchId, true);
    const seats = allSeats.filter((seat) => seat.player_id === Number(userId));
    const [requests] = await conn.query(
      'SELECT id, status, inscription_id, from_color, user_id FROM match_team_change_requests WHERE match_id = ? AND user_id = ? FOR UPDATE',
      [matchId, userId]
    );
    if (requests.some((request) => request.status === 'open' && requestSeat(allSeats, request))) {
      throw new TeamChangeError(409, 'ALREADY_OPEN', 'Ya has pedido el cambio en este partido.');
    }
    const block = teamChangeBlock({ match, seats, plus, requests, now });
    if (block) throw new TeamChangeError(block.code === 'NOT_PLUS' ? 403 : 400, block.code, block.msg);
    await conn.query(
      `UPDATE match_team_change_requests SET status = 'cancelled', resolved_at = NOW() WHERE match_id = ? AND user_id = ? AND status = 'open'`,
      [matchId, userId]
    );

    const [seat] = seats;
    const request = { user_id: Number(userId), inscription_id: seat.id, from_color: seat.ticket_type, to_color: oppositeColor(seat.ticket_type) };
    const free = colorRemaining(match.capacity, await getTaken(conn, matchId), request.to_color) > 0;
    const [inserted] = await conn.query(
      `INSERT INTO match_team_change_requests (match_id, user_id, inscription_id, from_color, to_color, status, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, IF(? = 'done', NOW(), NULL))`,
      [matchId, userId, seat.id, request.from_color, request.to_color, free ? 'done' : 'open', free ? 'done' : 'open']
    );
    request.id = inserted.insertId;
    if (free) {
      await setColor(conn, seat.id, request.to_color);
      return { match, request, moved: true };
    }

    // ¿Alguien del otro equipo ya había pedido venirse al mío? Los dos quieren: se cruzan.
    const [crossed] = await conn.query(
      `SELECT id, user_id, inscription_id, from_color, to_color FROM match_team_change_requests
       WHERE match_id = ? AND status = 'open' AND from_color = ? ORDER BY id FOR UPDATE`,
      [matchId, request.to_color]
    );
    for (const other of crossed) {
      const otherSeat = requestSeat(allSeats, other);
      if (!otherSeat) continue;
      await swapSeats(conn, { match, request, seat: otherSeat, reward: false });
      return { match, request, moved: true, partner: other };
    }
    return { match, request, moved: false };
  });

  const { match, request, moved, partner } = result;
  if (partner) {
    await notify(Number(partner.user_id), movedNotice(match, partner, `Hemos encontrado a alguien que quería justo lo contrario en ${match.title}. Cambio hecho.`));
  }
  if (moved) {
    // Al moverse deja un hueco en su equipo: puede servirle a otro.
    await settleTeamChanges(matchId, { now }).catch((error) => console.error('[TEAM CHANGE] settle', error));
    return { moved: true, to_color: request.to_color, msg: `Hecho: ahora juegas con ${shirtName(request.to_color)}.` };
  }
  await notifyOtherTeam(match, request, now).catch((error) => console.error('[TEAM CHANGE] Aviso al otro equipo:', error));
  return {
    moved: false,
    to_color: request.to_color,
    msg: canNotifyNow(match.starts_at, now)
      ? `Hemos avisado a los jugadores de ${teamName(request.to_color)}. Si alguien acepta, te cambiamos y te lo decimos.`
      : `Avisaremos a los jugadores de ${teamName(request.to_color)} a partir de las 9:00. Si alguien acepta, te cambiamos y te lo decimos.`,
  };
}

export async function cancelTeamChange({ matchId, userId }) {
  const [result] = await pool.query(
    `UPDATE match_team_change_requests SET status = 'cancelled', resolved_at = NOW() WHERE match_id = ? AND user_id = ? AND status = 'open'`,
    [matchId, userId]
  );
  if (!result.affectedRows) throw gone();
}

async function requestMatchId(requestId) {
  const [[row]] = await pool.query('SELECT match_id FROM match_team_change_requests WHERE id = ?', [requestId]);
  if (!row) throw new TeamChangeError(404, 'NOT_FOUND', 'Solicitud no encontrada');
  return Number(row.match_id);
}

const lockRequest = async (conn, requestId) => {
  const [[request]] = await conn.query('SELECT * FROM match_team_change_requests WHERE id = ? FOR UPDATE', [requestId]);
  return request;
};

/** pickSeat elige, entre las plazas del partido, la que se intercambia con quien lo pidió. */
async function completeRequest(requestId, pickSeat, { adminId = null, now = new Date() } = {}) {
  const matchId = await requestMatchId(requestId);
  return inTransaction(async (conn) => {
    const match = await getMatch(conn, matchId, true);
    const seats = await getSeats(conn, matchId, true);
    const request = await lockRequest(conn, requestId);
    if (request?.status !== 'open' || !requestSeat(seats, request)) throw gone();
    // La organización puede cerrar un cambio hasta que empieza el partido.
    if (adminId ? new Date(match.starts_at) <= now : !acceptsTeamChanges(match, now)) {
      throw new TeamChangeError(400, 'CLOSED', 'Ya se ha cerrado el plazo para cambiar de equipo.');
    }
    const seat = pickSeat(seats, request);
    const rewarded = await swapSeats(conn, { match, request, seat, adminId });
    return { match, request, seat, rewarded };
  });
}

export async function acceptTeamChange({ requestId, userId, now = new Date() }) {
  const { match, request, rewarded } = await completeRequest(requestId, (seats, open) => {
    const own = seats.filter((seat) => seat.player_id === Number(userId));
    if (Number(open.user_id) === Number(userId) || !own.some((seat) => seat.ticket_type === open.to_color)) {
      throw new TeamChangeError(403, 'NOT_IN_TEAM', 'Solo puede aceptarlo alguien del otro equipo.');
    }
    if (own.length > 1) throw new TeamChangeError(400, 'MULTIPLE_SEATS', 'Tienes varias plazas a tu nombre. Reparte antes las de tus amigos.');
    return own[0];
  }, { now });
  const names = await getNames(pool, [Number(userId)]);
  await notify(Number(request.user_id), {
    ...movedNotice(match, request, `${names.get(Number(userId))?.name || 'Un jugador'} te ha cambiado el sitio en ${match.title}.`),
    actorId: Number(userId),
  });
  return {
    match_id: Number(match.id),
    color: request.from_color,
    msg: `Ahora juegas con ${shirtName(request.from_color)}.${rewarded ? ` Has ganado ${TEAM_CHANGE_REWARD} EasyPoints.` : ''}`,
  };
}

export async function declineTeamChange({ requestId, userId }) {
  const matchId = await requestMatchId(requestId);
  const seats = await getSeats(pool, matchId);
  if (!seats.some((seat) => seat.player_id === Number(userId))) throw new TeamChangeError(403, 'NOT_IN_TEAM', 'No juegas este partido.');
  await pool.query('INSERT IGNORE INTO match_team_change_declines (request_id, user_id) VALUES (?, ?)', [requestId, userId]);
}

/** Pone al día las solicitudes abiertas: plazo cumplido, hueco que se libera o plaza que ya no está. */
export async function settleTeamChanges(matchId, { now = new Date() } = {}) {
  const [[pending]] = await pool.query(
    `SELECT 1 AS found FROM match_team_change_requests WHERE match_id = ? AND status = 'open' LIMIT 1`,
    [matchId]
  );
  if (!pending) return { moved: 0, expired: 0 };

  const { match, notices, waiting, moved, expired } = await inTransaction(async (conn) => {
    const match = await getMatch(conn, matchId, true);
    const seats = await getSeats(conn, matchId, true);
    const taken = await getTaken(conn, matchId);
    const [requests] = await conn.query(
      `SELECT * FROM match_team_change_requests WHERE match_id = ? AND status = 'open' ORDER BY id FOR UPDATE`,
      [matchId]
    );
    const cancelled = !['scheduled', 'open', 'full'].includes(match.status);
    const accepts = acceptsTeamChanges(match, now);
    const out = { match, notices: [], waiting: [], moved: 0, expired: 0 };
    const close = (request, status) => conn.query(
      'UPDATE match_team_change_requests SET status = ?, resolved_at = NOW() WHERE id = ?', [status, request.id]
    );
    // Cada movimiento deja un hueco en el equipo de salida: se repasa hasta que nadie se mueva.
    let queue = requests;
    for (let again = true; again;) {
      again = false;
      const next = [];
      for (const request of queue) {
        const seat = seats.find((item) => item.id === Number(request.inscription_id) && item.player_id === Number(request.user_id));
        if (cancelled || !seat) await close(request, 'cancelled');
        else if (seat.ticket_type === request.to_color) {
          await close(request, 'done');
          out.notices.push([Number(request.user_id), movedNotice(match, request, `La organización te ha cambiado de equipo en ${match.title}.`)]);
        } else if (accepts && colorRemaining(match.capacity, taken, request.to_color) > 0) {
          await setColor(conn, seat.id, request.to_color);
          await close(request, 'done');
          seat.ticket_type = request.to_color;
          taken[request.to_color] = (taken[request.to_color] || 0) + 1;
          taken[request.from_color] -= 1;
          out.moved += 1;
          again = true;
          out.notices.push([Number(request.user_id), movedNotice(match, request, `Se ha liberado un sitio en ${match.title} y te hemos cambiado.`)]);
        } else if (!accepts) {
          await close(request, 'expired');
          out.expired += 1;
          out.notices.push([Number(request.user_id), {
            match, requestId: request.id, kind: 'expired', title: 'No ha salido el cambio de equipo',
            body: `Nadie ha podido cambiarte el sitio en ${match.title}. Sigues con ${shirtName(request.from_color)}.`,
          }]);
        } else next.push(request);
      }
      queue = next;
    }
    out.waiting = queue;
    return out;
  });

  for (const [userId, notice] of notices) await notify(userId, notice);
  for (const request of waiting) if (!request.notified_at) await notifyOtherTeam(match, request, now);
  return { moved, expired };
}

// ---- Organización ----

export async function listOpenTeamChangeMatches() {
  const [rows] = await pool.query(
    `SELECT r.match_id, COUNT(*) AS total FROM match_team_change_requests r JOIN matches m ON m.id = r.match_id
     WHERE r.status = 'open' AND m.starts_at > NOW() GROUP BY r.match_id`
  );
  return Object.fromEntries(rows.map((row) => [Number(row.match_id), Number(row.total)]));
}

export async function listTeamChanges(matchId) {
  const [rows] = await pool.query(
    `SELECT r.id, r.user_id, r.from_color, r.to_color, r.status, r.created_at, r.resolved_at, r.accepted_by,
            u.name, u.avatar_url, a.name AS accepted_name,
            (SELECT COUNT(*) FROM match_team_change_declines d WHERE d.request_id = r.id) AS declines
     FROM match_team_change_requests r JOIN users u ON u.id = r.user_id LEFT JOIN users a ON a.id = r.accepted_by
     WHERE r.match_id = ? AND r.status <> 'cancelled' ORDER BY FIELD(r.status, 'open') DESC, r.id DESC`,
    [matchId]
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), declines: Number(row.declines) }));
}

export async function adminSwapTeamChange({ requestId, inscriptionId, adminId, now = new Date() }) {
  const { match, request, seat, rewarded } = await completeRequest(requestId, (seats, open) => {
    const picked = seats.find((item) => item.id === Number(inscriptionId) && item.ticket_type === open.to_color);
    if (!picked || picked.player_id === Number(open.user_id)) throw new TeamChangeError(400, 'BAD_SEAT', 'Elige a un jugador del otro equipo.');
    return picked;
  }, { adminId, now });
  const names = await getNames(pool, [Number(request.user_id), seat.player_id]);
  await notify(Number(request.user_id), movedNotice(match, request, `${names.get(seat.player_id)?.name || 'Un jugador'} te ha cambiado el sitio en ${match.title}.`));
  await notify(seat.player_id, {
    match, requestId: request.id, kind: 'given', title: `Ahora juegas con ${shirtName(request.from_color)}`,
    body: `La organización te ha cambiado con ${names.get(Number(request.user_id))?.name || 'otro jugador'} en ${match.title}.${rewarded ? ` Has ganado ${TEAM_CHANGE_REWARD} EasyPoints.` : ''}`,
  });
}

export async function undoTeamChange({ requestId, adminId, now = new Date() }) {
  const matchId = await requestMatchId(requestId);
  const { match, request } = await inTransaction(async (conn) => {
    const match = await getMatch(conn, matchId, true);
    const seats = await getSeats(conn, matchId, true);
    const request = await lockRequest(conn, requestId);
    if (request?.status !== 'done') throw gone();
    if (new Date(match.starts_at) <= now) throw new TeamChangeError(400, 'CLOSED', 'El partido ya ha empezado.');
    const moved = seats.find((seat) => seat.id === Number(request.inscription_id) && seat.ticket_type === request.to_color);
    const partner = request.accepted_inscription_id
      ? seats.find((seat) => seat.id === Number(request.accepted_inscription_id) && seat.ticket_type === request.from_color) : null;
    if (!moved || (request.accepted_inscription_id && !partner)) {
      throw new TeamChangeError(409, 'SEATS_CHANGED', 'Alguno de los dos ya no está en ese equipo. Muévelos a mano desde Blancos o Negros.');
    }
    if (!partner && colorRemaining(match.capacity, await getTaken(conn, matchId), request.from_color) <= 0) {
      throw new TeamChangeError(409, 'TEAM_FULL', `${teamName(request.from_color)} ya está completo.`);
    }
    await setColor(conn, moved.id, request.from_color);
    if (partner) await setColor(conn, partner.id, request.to_color);
    await conn.query(
      `UPDATE match_team_change_requests SET status = 'undone', resolved_by_admin = ?, resolved_at = NOW() WHERE id = ?`,
      [adminId, requestId]
    );
    return { match, request };
  });
  const undone = (userId, color) => notify(userId, {
    match, requestId: request.id, kind: 'undone', title: 'Vuelves a tu equipo',
    body: `La organización ha deshecho el cambio en ${match.title}. Juegas con ${shirtName(color)}.`,
  });
  await undone(Number(request.user_id), request.from_color);
  if (request.accepted_by) await undone(Number(request.accepted_by), request.to_color);
}

export async function runTeamChangeSweep({ now = new Date() } = {}) {
  const [rows] = await pool.query(`SELECT DISTINCT match_id FROM match_team_change_requests WHERE status = 'open'`);
  for (const row of rows) await settleTeamChanges(Number(row.match_id), { now });
}

let started = false;
let running = false;

export function startTeamChangeScheduler() {
  if (started) return;
  started = true;
  registerScheduler('team-changes', { maxAgeSeconds: 3 * 60 });
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await runTeamChangeSweep();
      markSchedulerSuccess('team-changes');
    } catch (error) {
      markSchedulerFailure('team-changes', error);
      console.error('[TEAM CHANGE] Error del programador:', error);
    } finally {
      running = false;
    }
  };
  run();
  setInterval(run, 60 * 1000).unref?.();
}
