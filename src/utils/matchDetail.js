// Cálculos de la ficha del partido, sin React, para probarlos.

export const capitalizeFirst = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Empieza en 40 min", "Hoy a las 20:00", "Mañana a las 20:00", "Empieza en 3 días", "En juego", "Terminado". */
export function countdownLabel(startsAt, durationMin = 60, now = new Date()) {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return '';
  const minutes = Math.round((start.getTime() - now.getTime()) / 60000);
  if (minutes <= -Math.max(1, Number(durationMin) || 60)) return 'Terminado';
  if (minutes <= 0) return 'En juego';
  if (minutes < 60) return `Empieza en ${minutes} min`;
  const time = start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (sameDay(start, now)) return `Hoy a las ${time}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(start, tomorrow)) return `Mañana a las ${time}`;
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((startDay - today) / 86400000);
  return `Empieza en ${days} días`;
}

const SHIRT = { white: 'blanca', black: 'negra' };

/** "Camiseta blanca · 1 plaza", "2 plazas · blanca y negra". */
export function myTicketsLabel(ticketTypes = []) {
  const count = ticketTypes.length;
  if (!count) return '';
  const colors = [...new Set(ticketTypes.filter((type) => SHIRT[type]))];
  const plazas = `${count} plaza${count > 1 ? 's' : ''}`;
  if (colors.length === 1) return `Camiseta ${SHIRT[colors[0]]} · ${plazas}`;
  if (colors.length === 2) return `${plazas} · blanca y negra`;
  return plazas;
}

/**
 * Reparte a los apuntados por camiseta. Quien tiene entradas de los dos colores sale
 * en los dos; sin color conocido va aparte. Amigos primero.
 */
export function groupByTeam(players = []) {
  const teams = { white: [], black: [], other: [] };
  for (const player of players) {
    if (player.ticketColor === 'white' || player.ticketColor === 'black') teams[player.ticketColor].push(player);
    else if (player.ticketColor === 'mixed') { teams.white.push(player); teams.black.push(player); }
    else teams.other.push(player);
  }
  const friendsFirst = (list) => [...list].sort((a, b) => Number(Boolean(b.isFriend)) - Number(Boolean(a.isFriend)));
  return { white: friendsFirst(teams.white), black: friendsFirst(teams.black), other: friendsFirst(teams.other) };
}

/** Si el color elegido está lleno y el otro no, se cambia al otro. */
export function pickAvailableShirt(current, whiteLeft, blackLeft) {
  const left = { white: whiteLeft, black: blackLeft };
  if (left[current] == null || Number(left[current]) > 0) return current;
  const other = current === 'white' ? 'black' : 'white';
  return Number(left[other]) > 0 ? other : current;
}

const POSITION_ORDER = ['goalkeeper', 'defender', 'midfielder', 'forward'];
const POSITION_SHORT = { goalkeeper: 'POR', defender: 'DEF', midfielder: 'MED', forward: 'DEL' };

export const positionShort = (position) => POSITION_SHORT[position] || null;

/**
 * "1 POR · 2 DEF · 3 DEL" de un equipo, contando solo a quien tiene posición.
 * noGoalkeeper: ya hay gente (4 o más) con posición y ninguno es portero.
 */
export function positionSummary(players = []) {
  const counts = {};
  for (const player of players) if (POSITION_SHORT[player.position]) counts[player.position] = (counts[player.position] || 0) + 1;
  const known = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const text = POSITION_ORDER.filter((position) => counts[position]).map((position) => `${counts[position]} ${POSITION_SHORT[position]}`).join(' · ');
  return { counts, text, noGoalkeeper: known >= 4 && !counts.goalkeeper };
}
