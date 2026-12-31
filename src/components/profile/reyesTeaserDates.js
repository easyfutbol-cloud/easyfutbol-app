// Adelanto de la carta legendaria de Reyes (semana del 4 al 10 de enero de
// 2027): el diseño se ve ya, con lo que hay que hacer para ganarla. Al acabar
// la semana desaparece solo. Las horas son de Madrid.
// La regla (2 partidos o el reto de tu posición) es la del backend, weeklyCardRules.js.
import { CARD_BY_KEY } from '../../utils/weeklyCards';

export const REYES_KEY = '2027-w1';
export const REYES_WEEK = '2027-01-04';
export const REYES_THEME = CARD_BY_KEY[REYES_KEY];
export const REYES_START = Date.parse('2027-01-03T23:00:00Z'); // lunes 4 ene, 00:00
export const REYES_END = Date.parse('2027-01-10T23:00:00Z'); // domingo 10 ene, 24:00

export const POSITION_ORDER = ['goalkeeper', 'defender', 'midfielder', 'forward'];
// Copia de los retos del backend, por si aún no ha llegado (o no llega) su respuesta.
export const REYES_CHALLENGES = {
  goalkeeper: '6 paradas en un partido',
  defender: 'Ganar un partido encajando 3 goles o menos',
  midfielder: '2 asistencias en un partido',
  forward: '3 goles en un partido',
};

/** 'soon' (aún no ha empezado la semana) | 'live' (se puede ganar ya) | null (terminó). */
export function reyesPhase(now = Date.now()) {
  if (now < REYES_START) return 'soon';
  return now < REYES_END ? 'live' : null;
}

/**
 * Lo que hay que enseñar a un jugador a partir de su álbum (GET /weekly-cards/me).
 * position: la que cuenta para el reto de Reyes. Con album null solo hay lo general.
 */
export function reyesStatus(album) {
  const current = album?.current?.week_start === REYES_WEEK ? album.current : null;
  return {
    earned: Boolean(current?.earned || album?.cards?.some((card) => card.key === REYES_KEY)),
    played: Math.min(Number(current?.matches_played) || 0, 2),
    position: current?.challenge?.position || album?.position || null,
    challenges: { ...REYES_CHALLENGES, ...(album?.challenges || {}) },
  };
}
