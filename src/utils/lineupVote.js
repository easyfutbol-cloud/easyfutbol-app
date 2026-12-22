// Estado de la votación de "El 8 de la semana" para el acceso desde Inicio.
// Entrada: la respuesta de GET /weekly-lineup/current.
export const LINEUP_POSITIONS = ['portero', 'defensa', 'centrocampista', 'delantero'];
export const LINEUP_LIMITS = { portero: 1, defensa: 3, centrocampista: 2, delantero: 2 };

/** Votos que caben en una posición: sus huecos, o menos si hay pocos candidatos. */
function slotsFor(position, candidates, limits) {
  return Math.min(limits?.[position] ?? LINEUP_LIMITS[position], (candidates?.[position] || []).length);
}

/** Primera posición sin completar (índice), o LINEUP_POSITIONS.length si ya está todo votado. */
export function firstPendingStep({ candidates, limits, votes }) {
  const index = LINEUP_POSITIONS.findIndex((p) => (votes?.[p] || []).length < slotsFor(p, candidates, limits));
  return index === -1 ? LINEUP_POSITIONS.length : index;
}

/** "Cierra hoy a las 19:00", "Cierra mañana a las 19:00", "Quedan 25 min"… */
export function closeLabel(closesAt, now = new Date()) {
  const close = closesAt ? new Date(closesAt) : null;
  if (!close || Number.isNaN(close.getTime())) return null;
  const minutes = Math.ceil((close - now) / 60000);
  if (minutes <= 0) return null;
  if (minutes < 60) return minutes === 1 ? 'Queda 1 min' : `Quedan ${minutes} min`;
  const time = close.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (close.toDateString() === now.toDateString()) return `Cierra hoy a las ${time}`;
  if (close.toDateString() === tomorrow.toDateString()) return `Cierra mañana a las ${time}`;
  return `Cierra el ${close.toLocaleDateString('es-ES', { weekday: 'long' })} a las ${time}`;
}

/** phase: closed (sin votación) · pending (sin votar) · partial (a medias) · done (tu 8 completo) */
export function lineupVoteState(data, now = new Date()) {
  const closed = { phase: 'closed', voted: 0, total: 0, closes: null, faces: [], nomination: null };
  const poll = data?.poll;
  if (!poll) return closed;
  const closesAt = poll.scheduled_close_at ? new Date(poll.scheduled_close_at) : null;
  // El servidor la cierra unos minutos después de la hora: aquí ya cuenta como cerrada.
  if (closesAt && closesAt <= now) return closed;

  const { candidates, position_limits: limits, my_votes: votes } = data;
  let voted = 0;
  let total = 0;
  for (const position of LINEUP_POSITIONS) {
    const slots = slotsFor(position, candidates, limits);
    total += slots;
    voted += Math.min(slots, (votes?.[position] || []).length);
  }
  if (!total) return closed;
  return {
    phase: voted === 0 ? 'pending' : voted < total ? 'partial' : 'done',
    voted,
    total,
    closes: closeLabel(poll.scheduled_close_at, now),
    // Un candidato por posición, de atrás hacia delante
    faces: LINEUP_POSITIONS.map((p) => candidates?.[p]?.[0]).filter(Boolean),
    nomination: data.my_nomination || null,
  };
}
