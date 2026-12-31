// Reglas puras de las cartas semanales (sin base de datos), para probarlas con
// `npm test`. Las semanas van de lunes a domingo en hora de Madrid y se
// identifican por la fecha de su lunes ("2027-01-04"), como en engagementRules.
//
// Cómo se gana la carta de una semana:
// - Cualquier semana, también las legendarias: jugar 2 partidos, o 1 partido cumpliendo el reto de tu
//   posición (cifras medidas con los partidos reales: cada reto se cumple en
//   un 14–22 % de los partidos de esa posición).
// - Fin de año 2026 (bienvenida): haber jugado algún partido en 2026 o en la
//   propia semana.
//
// El calendario de diseños vive en la app (src/utils/weeklyCardCalendar2027.js).
// Aquí solo hace falta saber qué semanas son legendarias y cuáles cambian por
// sede; un test de la app comprueba que las dos listas coinciden.

export const FIRST_WEEK_2027 = '2027-01-04';
export const LAST_WEEK = 52;
export const WELCOME_WEEK = '2026-12-28';
export const WELCOME_KEY = '2026-fin-de-ano';
// Founders (edición especial): una sola vez, a quien jugó en abril de 2026
// (hora de Madrid) o en uno de los 4 primeros partidos de Asturias. No es de
// ninguna semana: se guarda con un día que nunca es lunes para no chocar.
export const FOUNDERS_KEY = '2026-founders';
export const FOUNDERS_SLOT = '2026-04-01';
export const FOUNDERS_FROM = '2026-03-31 22:00:00';
export const FOUNDERS_TO = '2026-04-30 22:00:00';
export const ASTURIAS_FOUNDING_MATCHES = 4;
// Hall of Fame (edición especial): carta firmada que se da a mano, una por
// jugador, a quien entra en el Hall of Fame. Mismo truco que Founders: un día
// que nunca es lunes.
export const HOF_KEY = '2026-hall-of-fame';
export const HOF_SLOT = '2026-12-31';
// Temporadas del Hall of Fame: los récords empiezan de cero cada una. La de 2026
// queda cerrada y su carta es para siempre. La de 2027 se da sola desde el
// primer partido y rota: quien pierde todos sus récords la pierde, hasta que
// acaba el año (from/to en UTC = medianoche de Madrid). Para 2028, añadir su
// línea y su diseño en la app.
export const HOF_SEASONS = [
  { year: 2026, key: HOF_KEY, slot: HOF_SLOT, from: null, to: '2026-12-31T23:00:00Z', auto: false },
  { year: 2027, key: '2027-hall-of-fame', slot: '2027-12-31', from: '2026-12-31T23:00:00Z', to: '2027-12-31T23:00:00Z', auto: true },
];
export const HOF_KEYS = new Set(HOF_SEASONS.map((s) => s.key));
export const hofSeason = (year) => HOF_SEASONS.find((s) => s.year === Number(year)) || null;
/** La temporada en juego (o la última que hay, si aún no se ha preparado la siguiente). */
export function currentHofSeason(now = new Date()) {
  const at = new Date(now).getTime();
  return HOF_SEASONS.filter((s) => !s.from || at >= Date.parse(s.from)).pop();
}
/** Número de la carta: el siguiente o, si la carta rota, el primero libre. */
export function nextHofNumber(taken, reuse) {
  if (!reuse) return Math.max(0, ...taken) + 1;
  let no = 1;
  while (taken.includes(no)) no += 1;
  return no;
}
/** ¿La carta guardada ya tiene estos récords y totales? (MySQL no respeta el orden de las claves). */
export const sameHof = (saved, stats) => {
  const text = (h) => JSON.stringify([
    Object.entries(h?.totals || {}).sort(), (h?.records || []).map((r) => [r.key, r.value, r.place || null]),
  ]);
  return text(saved) === text(stats);
};
// Plus (edición especial): la tiene quien es Plus mientras lo sea. Se da sola
// al hacerse Plus y se quita sola al acabar la suscripción (vuelve si renueva).
// Mismo truco de día que nunca es lunes.
export const PLUS_KEY = '2026-plus';
export const PLUS_SLOT = '2026-12-30';
// Nicaragua (edición especial de grupo): se da a mano, jugador a jugador, con
// nicaragua:grant. La lista la decide el admin: no se deduce de ningún dato.
// Mismo truco de día que nunca es lunes.
export const NICARAGUA_KEY = '2026-nicaragua';
export const NICARAGUA_SLOT = '2026-12-29';
// Clubes del Hall of Fame: una carta por cada nivel que tiene diseño (no hay
// carta de 200 partidos ni de 200 paradas). Quien llega a 50 goles tiene la
// de 25 y la de 50. Cada una va en su propio día (nunca lunes) de noviembre de
// 2026, porque el álbum guarda una carta por jugador y día. Los días son fijos:
// no cambiarlos una vez dadas.
export const CLUB_CARD_SLOTS = {
  matches: { 25: '2026-11-01', 50: '2026-11-03', 100: '2026-11-04' },
  goals: { 25: '2026-11-05', 50: '2026-11-06', 100: '2026-11-07', 200: '2026-11-08' },
  mvps: { 10: '2026-11-10', 25: '2026-11-11', 50: '2026-11-12' },
  saves: { 25: '2026-11-13', 50: '2026-11-14', 100: '2026-11-15' },
};
export const clubCardKey = (club, tier) => `2026-club-${club}-${tier}`;
export const CLUB_CARDS = Object.entries(CLUB_CARD_SLOTS).flatMap(([club, tiers]) =>
  Object.entries(tiers).map(([tier, slot]) => ({ club, tier: Number(tier), key: clubCardKey(club, tier), slot })));
export const CLUB_CARD_KEYS = new Set(CLUB_CARDS.map((c) => c.key));

/**
 * Cartas de club que le tocan a cada jugador según sus totales del Hall of Fame
 * (totals: Map id → { matches, goals, mvps, saves }), quitando las que ya tiene
 * (owned: Set de "id:clave"). value: su total de hoy, que sale en la carta.
 */
export function clubCardsDue(totals, owned = new Set()) {
  const due = [];
  for (const [userId, t] of totals) {
    for (const card of CLUB_CARDS) {
      const value = Number(t?.[card.club] || 0);
      if (value >= card.tier && !owned.has(`${userId}:${card.key}`)) due.push({ user_id: Number(userId), ...card, value });
    }
  }
  return due;
}
// La carta de bienvenida es de la semana del 28, pero se reparte antes: el
// sábado 26 de diciembre a las 10:00 de Madrid (09:00 UTC), no de madrugada:
// cada carta repartida manda su aviso al móvil.
export const WELCOME_RELEASE_AT = '2026-12-26T09:00:00Z';
/** Partidos de 2026 que cuentan para la carta de bienvenida (UTC, hora de Madrid -1 h). */
export const WELCOME_PLAYED_FROM = '2025-12-31 23:00:00';

export const LEGENDARY_KEYS = new Set([
  '2027-w1', '2027-w5', '2027-w12', '2027-w19', '2027-w21',
  '2027-w36-valladolid', '2027-w36-asturias', '2027-w43', '2027-w51', '2027-w52',
  WELCOME_KEY,
]);
// Cartas de evento (fechas señaladas). Con las legendarias, son las que además
// regalan su portada del perfil (profileCoverRules.js).
export const EVENT_KEYS = new Set([
  '2027-w6', '2027-w10', '2027-w11', '2027-w14', '2027-w16-valladolid', '2027-w16-asturias', '2027-w17',
  '2027-w20-valladolid', '2027-w20-asturias', '2027-w25', '2027-w26', '2027-w29', '2027-w32-asturias',
  '2027-w33', '2027-w38-asturias', '2027-w41', '2027-w42-valladolid', '2027-w47', '2027-w48', '2027-w49',
]);
/** ¿Esta carta trae portada? (legendarias, de evento, Founders, Hall of Fame, Plus y Nicaragua). */
export const hasEventCover = (key) => LEGENDARY_KEYS.has(key) || EVENT_KEYS.has(key) || key === FOUNDERS_KEY || HOF_KEYS.has(key) || key === PLUS_KEY || key === NICARAGUA_KEY;
export const WEEKS_BY_SEDE = new Set([16, 20, 28, 32, 36, 38, 42]);
export const SEDES = ['valladolid', 'asturias'];

export const CHALLENGES = {
  goalkeeper: { stat: 'saves', target: 6, text: '6 paradas en un partido' },
  defender: { stat: 'conceded_win', target: 3, text: 'Ganar un partido encajando 3 goles o menos' },
  midfielder: { stat: 'assists', target: 2, text: '2 asistencias en un partido' },
  forward: { stat: 'goals', target: 3, text: '3 goles en un partido' },
};
export const MATCHES_FOR_CARD = 2;

const DAY_MS = 24 * 60 * 60 * 1000;
const parseDay = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const formatDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (key, days) => formatDay(parseDay(key) + days * DAY_MS);

/** Sede de un partido a partir de su location_id (2 = Asturias). */
export const sedeOf = (locationId) => (Number(locationId) === 2 ? 'asturias' : 'valladolid');

/** Número de semana de 2027 (1–52) o null. */
export function weekNumber(weekStart) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(weekStart || ''))) return null;
  const diff = (parseDay(weekStart) - parseDay(FIRST_WEEK_2027)) / DAY_MS;
  if (diff % 7 !== 0) return null;
  const week = diff / 7 + 1;
  return week >= 1 && week <= LAST_WEEK ? week : null;
}

/**
 * Carta de una semana para un jugador de esa sede:
 * { key, week, legendary, welcome } o null si esa semana no tiene carta.
 */
export function cardForWeek(weekStart, sede = 'valladolid') {
  if (weekStart === WELCOME_WEEK) return { key: WELCOME_KEY, week: null, legendary: true, welcome: true };
  const week = weekNumber(weekStart);
  if (!week) return null;
  const key = WEEKS_BY_SEDE.has(week) ? `2027-w${week}-${SEDES.includes(sede) ? sede : 'valladolid'}` : `2027-w${week}`;
  return { key, week, legendary: LEGENDARY_KEYS.has(key), welcome: false };
}

/** Todas las claves de carta que existen (para validar "ponérmela"). */
export function isKnownCardKey(key) {
  if (key === WELCOME_KEY || key === FOUNDERS_KEY || HOF_KEYS.has(key) || key === PLUS_KEY || key === NICARAGUA_KEY || CLUB_CARD_KEYS.has(key)) return true;
  const match = /^2027-w(\d{1,2})(?:-(valladolid|asturias))?$/.exec(String(key || ''));
  if (!match) return false;
  const week = Number(match[1]);
  if (week < 1 || week > LAST_WEEK) return false;
  return WEEKS_BY_SEDE.has(week) ? Boolean(match[2]) : !match[2];
}

/**
 * ¿Cumple el reto de su posición en este partido?
 * match: { goals, assists, saves, result, conceded } (conceded null si el
 * marcador del partido no es fiable).
 */
export function challengeMet(position, match) {
  const challenge = CHALLENGES[position];
  if (!challenge || !match) return false;
  if (challenge.stat === 'conceded_win') {
    return match.result === 'win' && match.conceded !== null && match.conceded !== undefined
      && Number(match.conceded) <= challenge.target;
  }
  return Number(match[challenge.stat] || 0) >= challenge.target;
}

/**
 * Progreso de un jugador en una semana.
 * matches: partidos jugados esa semana (ver challengeMet).
 * Devuelve { earned, via, matches_played, matches_needed, challenge_met }.
 * via: 'welcome' | 'two_matches' | 'challenge' | null ('legendary' solo en cartas
 * antiguas: hasta el 10/12/2026 las legendarias se ganaban con 1 partido).
 */
export function evaluateWeek({ card, matches = [], position = null, playedIn2026 = false }) {
  const played = matches.length;
  const metChallenge = matches.some((match) => challengeMet(position, match));
  let via = null;
  if (card?.welcome) via = played > 0 || playedIn2026 ? 'welcome' : null;
  else if (played >= MATCHES_FOR_CARD) via = 'two_matches';
  else if (metChallenge) via = 'challenge';
  return {
    earned: Boolean(card && via),
    via: card ? via : null,
    matches_played: played,
    matches_needed: MATCHES_FOR_CARD,
    challenge_met: metChallenge,
  };
}

/**
 * Posición que cuenta para el reto de la semana. Un cambio de posición vale
 * desde el lunes siguiente (para no cambiarse a la más fácil a mitad de
 * semana); la primera vez que alguien elige posición cuenta en el acto.
 * changedWeek: lunes de la semana en que cambió (o null).
 */
export function positionForWeek({ position, previous = null, changedWeek = null }, weekStart) {
  if (changedWeek && changedWeek === weekStart && previous) return previous;
  return position || null;
}

/**
 * Carta Plus: a quién hay que dársela y a quién quitársela.
 * active: ids con Plus activo; owned: ids que ya tienen la carta.
 */
export function plusCardChanges(active, owned) {
  const on = new Set([...active].map(Number));
  const has = new Set([...owned].map(Number));
  return {
    grant: [...on].filter((id) => !has.has(id)).sort((a, b) => a - b),
    revoke: [...has].filter((id) => !on.has(id)).sort((a, b) => a - b),
  };
}

/** Sede de la carta: la del último partido jugado esa semana. */
export function sedeForWeek(matches = []) {
  const last = [...matches].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)).pop();
  return sedeOf(last?.location_id);
}

/** Nombre de cada carta, para los avisos (copiado del calendario de la app). */
export const CARD_TITLES = {
  '2026-fin-de-ano': 'Fin de año 2026',
  '2026-founders': 'Founders',
  '2026-hall-of-fame': 'Hall of Fame',
  '2027-hall-of-fame': 'Hall of Fame 2027',
  '2026-plus': 'Plus',
  '2026-nicaragua': 'Nicaragua',
  '2026-club-matches-25': 'Club 25 partidos',
  '2026-club-matches-50': 'Club 50 partidos',
  '2026-club-matches-100': 'Club 100 partidos',
  '2026-club-goals-25': 'Club 25 goles',
  '2026-club-goals-50': 'Club 50 goles',
  '2026-club-goals-100': 'Club 100 goles',
  '2026-club-goals-200': 'Club 200 goles',
  '2026-club-mvps-10': 'Club 10 MVP',
  '2026-club-mvps-25': 'Club 25 MVP',
  '2026-club-mvps-50': 'Club 50 MVP',
  '2026-club-saves-25': 'Club 25 paradas',
  '2026-club-saves-50': 'Club 50 paradas',
  '2026-club-saves-100': 'Club 100 paradas',
  '2027-w1': 'Reyes',
  '2027-w2': 'Cuesta de enero',
  '2027-w3': 'Blue Monday',
  '2027-w4': 'Semana del portero',
  '2027-w5': 'Carnaval',
  '2027-w6': 'San Valentín',
  '2027-w7': 'Semana del gol',
  '2027-w8': 'Semana de la asistencia',
  '2027-w9': 'Semana del regate',
  '2027-w10': '8M · Fútbol para todas',
  '2027-w11': 'Día del Padre',
  '2027-w12': 'Semana Santa',
  '2027-w13': 'Llega la primavera',
  '2027-w14': 'Día del Deporte',
  '2027-w15': 'Semana de la remontada',
  '2027-w16-valladolid': 'Villalar · Día de Castilla y León',
  '2027-w16-asturias': 'Día del Libro',
  '2027-w17': 'Día de la Madre',
  '2027-w18': 'Semana del MVP',
  '2027-w19': 'Aniversario EasyFutbol',
  '2027-w20-valladolid': 'San Pedro Regalado',
  '2027-w20-asturias': 'Última jornada',
  '2027-w21': 'Semana del fútbol',
  '2027-w22': 'Fin de curso',
  '2027-w23': 'Noches de fútbol',
  '2027-w24': 'Semana del calor',
  '2027-w25': 'San Juan',
  '2027-w26': 'Mundial femenino',
  '2027-w27': 'Verano · piscina',
  '2027-w28-valladolid': 'Verano · chiringuito',
  '2027-w28-asturias': 'Semana de la sidra',
  '2027-w29': 'Final del Mundial femenino',
  '2027-w30': 'Noches de agosto',
  '2027-w31': 'Fútbol a la fresca',
  '2027-w32-asturias': 'Semana Grande',
  '2027-w32-valladolid': 'Pleno verano',
  '2027-w33': '¡Vuelve LaLiga!',
  '2027-w34': 'Pretemporada',
  '2027-w35': 'Vuelta a la rutina',
  '2027-w36-valladolid': 'Fiestas de Valladolid',
  '2027-w36-asturias': 'Día de Asturias',
  '2027-w37': 'Vuelta al cole',
  '2027-w38-asturias': 'San Mateo',
  '2027-w38-valladolid': 'Llega el otoño',
  '2027-w39': 'Otoño',
  '2027-w40': 'Semana de la lluvia',
  '2027-w41': 'Puente del Pilar',
  '2027-w42-valladolid': 'Seminci',
  '2027-w42-asturias': 'Semana del cine',
  '2027-w43': 'Halloween',
  '2027-w44': 'Noches largas',
  '2027-w45': 'Semana del frío',
  '2027-w46': 'Semana del hat-trick',
  '2027-w47': 'Black Friday',
  '2027-w48': 'Wrapped 2027',
  '2027-w49': 'Puente de diciembre',
  '2027-w50': 'Luces de Navidad',
  '2027-w51': 'Navidad',
  '2027-w52': 'Nochevieja y Año Nuevo',
};

/**
 * Semanas cuyas cartas hay que repartir en una pasada: la anterior (por si el
 * acta llegó tarde), la actual y, desde el 26 de diciembre y antes de que
 * empiece su semana, la de bienvenida.
 */
export function weeksToGrant(currentWeek, previousWeek, now = new Date()) {
  const weeks = [previousWeek, currentWeek];
  if (now.getTime() >= Date.parse(WELCOME_RELEASE_AT) && currentWeek < WELCOME_WEEK) weeks.push(WELCOME_WEEK);
  return weeks;
}
