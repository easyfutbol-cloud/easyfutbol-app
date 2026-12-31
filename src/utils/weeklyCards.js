// Álbum de cartas semanales: semanas, huecos y textos. Las reglas para ganar
// cada carta viven en el backend (weeklyCardRules.js); un test comprueba que
// las legendarias y las semanas por sede coinciden con este calendario.
import { SPECIAL_CARDS, WEEKLY_CARDS_2027 } from './weeklyCardCalendar2027';

export const CARD_BY_KEY = Object.fromEntries([...SPECIAL_CARDS, ...WEEKLY_CARDS_2027].map((card) => [card.key, card]));
export const WEEKS_BY_SEDE = new Set(WEEKLY_CARDS_2027.filter((card) => card.sede).map((card) => card.week));
export const WELCOME_WEEK = '2026-12-28';
export const WELCOME_KEY = '2026-fin-de-ano';
/** Cartas de edición especial (Founders…): van aparte de las 53 semanas. */
export const isSpecialCard = (key) => CARD_BY_KEY[key]?.level === 'special';
export const PLUS_CARD_KEY = '2026-plus';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_MONDAY = Date.UTC(2027, 0, 4);
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

export const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const VIA_LABELS = {
  welcome: 'Carta de bienvenida por jugar en 2026',
  legendary: 'Jugando en una semana legendaria',
  two_matches: 'Jugando 2 partidos esa semana',
  challenge: 'Cumpliendo el reto de su posición',
  founders: 'Por jugar en abril de 2026 o en los primeros partidos de Asturias',
  hall_of_fame: 'Por entrar en el Hall of Fame de EasyFutbol',
  hall_of_fame_club: 'Por entrar en un club del Hall of Fame',
  nicaragua: 'Edición especial del grupo de Nicaragua',
  plus: 'Por ser Plus: es tuya mientras sigas siéndolo',
};

export const POSITION_NAMES = { goalkeeper: 'Portero', defender: 'Defensa', midfielder: 'Centrocampista', forward: 'Delantero' };

/** Clave de la carta de una semana (null = Fin de año 2026) para una sede. */
export function keyFor(week, sede = 'valladolid') {
  if (week === null) return WELCOME_KEY;
  return WEEKS_BY_SEDE.has(week) ? `2027-w${week}-${sede === 'asturias' ? 'asturias' : 'valladolid'}` : `2027-w${week}`;
}

/**
 * Huecos del álbum agrupados por mes: Fin de año 2026 y las 52 semanas de 2027.
 * [{ id, title, slots: [{ week, week_start }] }]
 */
export function albumMonths() {
  const months = [{ id: '2026-12', title: 'Diciembre 2026', slots: [{ week: null, week_start: WELCOME_WEEK }] }];
  for (let week = 1; week <= 52; week += 1) {
    const start = FIRST_MONDAY + (week - 1) * 7 * DAY_MS;
    const month = new Date(start).getUTCMonth();
    let group = months[months.length - 1];
    if (group.id !== `2027-${month}`) {
      group = { id: `2027-${month}`, title: MONTH_NAMES[month], slots: [] };
      months.push(group);
    }
    group.slots.push({ week, week_start: ymd(start) });
  }
  return months;
}

/** Lunes de la semana actual (hora del móvil; en España es la de Madrid). */
export function currentWeekStart(now = new Date()) {
  const local = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (new Date(local).getUTCDay() + 6) % 7;
  return ymd(local - offset * DAY_MS);
}

/** Estado de un hueco: 'earned' | 'current' | 'missed' | 'future'. */
export function slotState(slot, owned, currentWeek) {
  if (owned) return 'earned';
  if (slot.week_start === currentWeek) return 'current';
  return slot.week_start < currentWeek ? 'missed' : 'future';
}

/** "4 ene" a partir de "2027-01-04". */
export function shortDate(day) {
  const [, month, date] = String(day).split('-').map(Number);
  return `${date} ${MONTH_NAMES[month - 1].slice(0, 3).toLowerCase()}`;
}

/** Carta de hoy de quien aún no tiene media: guiones y "EN JUEGO · 1/3". Con media, la misma carta. */
export function cardWithoutRating(card) {
  if (!card?.provisional) return card;
  return { ...card, overall: '–', attributes: (card.attributes || []).map((a) => ({ ...a, value: '–' })), progressText: `EN JUEGO · ${card.matches_played || 0}/3` };
}
