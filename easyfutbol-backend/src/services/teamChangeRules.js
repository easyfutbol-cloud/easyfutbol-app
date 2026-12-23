// Reglas del cambio de equipo (ventaja Plus). Sin base de datos para poder probarlas.
import { madridWallTimeToUtc, partsInMadrid } from '../utils/madridDateTime.js';

export const TEAM_CHANGE_CUTOFF_HOURS = 2;
export const TEAM_CHANGE_REWARD = 30;
// Cada solicitud avisa a todo el otro equipo: como mucho dos por jugador y partido.
export const MAX_TEAM_CHANGE_REQUESTS = 2;
const QUIET_FROM_HOUR = 23;
const QUIET_UNTIL_HOUR = 9;

export const oppositeColor = (color) => (color === 'white' ? 'black' : 'white');
export const teamName = (color) => (color === 'white' ? 'Blancas' : 'Negras');

export const shirtName = (color) => (color === 'white' ? 'camiseta blanca' : 'camiseta negra');
export function cutoffFor(startsAt) {
  return new Date(new Date(startsAt).getTime() - TEAM_CHANGE_CUTOFF_HOURS * 36e5);
}

export function acceptsTeamChanges(match, now = new Date()) {
  if (!match || !['scheduled', 'open', 'full'].includes(match.status)) return false;
  return new Date(now).getTime() < cutoffFor(match.starts_at).getTime();
}

export function colorRemaining(capacity, taken, color) {
  return Math.max(Math.floor(Number(capacity || 0) / 2) - Number(taken?.[color] || 0), 0);
}

/** De noche no se avisa al otro equipo, salvo que esperar a las 9:00 llegue tarde. */
export function canNotifyNow(startsAt, now = new Date()) {
  const hour = Number(partsInMadrid(now).hour);
  if (hour >= QUIET_UNTIL_HOUR && hour < QUIET_FROM_HOUR) return true;
  const day = hour >= QUIET_FROM_HOUR ? new Date(new Date(now).getTime() + 864e5) : new Date(now);
  const parts = partsInMadrid(day);
  const morning = madridWallTimeToUtc(`${parts.year}-${parts.month}-${parts.day}`, '09:00');
  return morning >= cutoffFor(startsAt);
}

const COLORS = ['white', 'black'];

/** Por qué no puede pedirlo (null = sí puede). seats: sus plazas; requests: sus solicitudes del partido. */
export function teamChangeBlock({ match, seats, plus, requests = [], now = new Date() }) {
  if (!seats.length) return { code: 'NO_SEAT', msg: 'Necesitas tener plaza en este partido.' };
  if (!acceptsTeamChanges(match, now)) return { code: 'CLOSED', msg: `Los cambios de equipo se cierran ${TEAM_CHANGE_CUTOFF_HOURS} horas antes del partido.` };
  if (seats.length > 1) return { code: 'MULTIPLE_SEATS', msg: 'Tienes varias plazas a tu nombre. Reparte antes las de tus amigos y podrás cambiar la tuya.' };
  if (!COLORS.includes(seats[0].ticket_type)) return { code: 'NO_COLOR', msg: 'Todavía no tienes equipo en este partido.' };
  if (plus?.suspended) return { code: 'SUSPENDED', msg: 'Tus ventajas Plus están pausadas este mes por los avisos de juego limpio.' };
  if (!plus?.eligible) return { code: 'NOT_PLUS', msg: 'Pedir un cambio de equipo es una ventaja de EasyFutbol Plus.' };
  if (requests.some((request) => request.status === 'undone')) return { code: 'UNDONE', msg: 'La organización ha deshecho tu cambio en este partido. Escríbenos si tienes dudas.' };
  if (requests.length >= MAX_TEAM_CHANGE_REQUESTS) return { code: 'LIMIT', msg: 'Ya has pedido el cambio varias veces en este partido.' };
  return null;
}
