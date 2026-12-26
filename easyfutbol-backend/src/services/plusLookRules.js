// Vestuario Plus: placa de jugador, marco animado, pintura, título, celebración
// de gol y contador, en tres conjuntos. Reglas puras, sin base de datos. El dibujo de cada pieza vive en la app
// (src/components/plus/look); aquí solo los códigos que se pueden guardar.
import { findCosmetic } from './engagementRules.js';
import { isMonthly } from './plusMonthlyRules.js';

// Las últimas de cada lista son piezas del mes: hay que ganarlas (plusMonthlyRules.js).
export const PLATES = ['fuego', 'tormenta', 'focos', 'tifo', 'olas', 'cristal', 'orbita', 'amatista', 'escarcha', 'vendaval', 'aniversario', 'atardecer', 'guirnalda'];
export const FRAMES = ['llamas', 'rayos', 'estadio', 'orbita', 'laurel', 'turbina', 'serpentina', 'campeon'];
export const PAINTS = ['naranja', 'carmesi', 'rosa', 'amatista', 'azul', 'hielo', 'verde', 'titanio'];
export const GOALS = ['estallido', 'confeti', 'descarga'];
// Contador de la placa → [columna de match_player_stats, singular, plural].
export const COUNTERS = {
  goals: ['goals', 'gol', 'goles'],
  saves: ['saves', 'parada', 'paradas'],
  mvp: ['is_mvp', 'MVP', 'MVP'],
};

const WEEKDAYS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
export const WEEKDAY_GOALS = 10;

// metric: mismo número de carrera que las portadas (profileCoverService.getCoverMetrics).
export const PLUS_TITLES = [
  { code: 'PLUS_MIEMBRO', label: 'Miembro Plus', requirement: 'Con tu suscripción' },
  { code: 'PLUS_ARTILLERO', label: 'Artillero', metric: 'goals', target: 30, requirement: 'Marca 30 goles' },
  { code: 'PLUS_CEREBRO', label: 'Cerebro', metric: 'assists', target: 20, requirement: 'Da 20 asistencias' },
  { code: 'PLUS_MURALLA', label: 'Muralla', metric: 'saves', target: 40, requirement: 'Haz 40 paradas' },
  { code: 'PLUS_PLANETA', label: 'De otro planeta', metric: 'mvp_count', target: 10, requirement: 'Gana 10 MVP' },
  { code: 'PLUS_IMPARABLE', label: 'Imparable', metric: 'best_streak', target: 8, requirement: 'Juega 8 semanas seguidas' },
  { code: 'PLUS_ETERNO', label: 'Eterno', metric: 'matches_played', target: 50, requirement: 'Juega 50 partidos' },
  ...WEEKDAYS.map((day, index) => ({
    code: `PLUS_KILLER_${index}`, label: `Killer de los ${day}`, weekday: index, target: WEEKDAY_GOALS, requirement: `Marca ${WEEKDAY_GOALS} goles en ${day}`,
  })),
];

// Lo que lleva un Plus que todavía no ha entrado en su vestuario: el amatista de
// siempre y sin marco. La app solo enseña `paint` y `frame`; lo demás (placa, título,
// celebración, contador, conjuntos y piezas del mes) está aparcado y no lo pinta nadie.
export const DEFAULT_LOOK = { plate: 'amatista', frame: null, paint: 'amatista', title: 'PLUS_MIEMBRO', goal: 'estallido', counter: null };
// Los tres conjuntos de serie: se enseñan hasta que el socio guarda los suyos.
export const DEFAULT_SETS = [
  DEFAULT_LOOK,
  { plate: 'fuego', frame: 'llamas', paint: 'naranja', title: 'PLUS_MIEMBRO', goal: 'descarga', counter: null },
  { plate: 'orbita', frame: 'orbita', paint: 'titanio', title: 'PLUS_MIEMBRO', goal: 'confeti', counter: null },
];
const FIELDS = Object.keys(DEFAULT_LOOK);
const fields = (row) => Object.fromEntries(FIELDS.map((key) => [key, row[key] ?? null]));

/** Filas guardadas → { active: 1..3, sets: [×3] }. */
export function buildSets(rows = []) {
  const sets = DEFAULT_SETS.map((preset, index) => fields(rows.find((row) => Number(row.slot) === index + 1) || preset));
  return { active: Number(rows.find((row) => Number(row.active) === 1)?.slot) || 1, sets };
}

/** total de carrera menos el del día en que se estrenó; nunca negativo si se corrige un acta. */
export function counterValue(metric, total, base) {
  if (!COUNTERS[metric]) return null;
  const value = Math.max(0, Number(total || 0) - Number(base || 0));
  return { value, unit: COUNTERS[metric][value === 1 ? 1 : 2] };
}

/** Nombre de un título Plus o de la tienda de EasyPoints; null si no existe. */
export function titleLabel(code) {
  if (!code) return null;
  const own = PLUS_TITLES.find((title) => title.code === code);
  if (own) return own.label;
  const shop = findCosmetic(code);
  return shop?.type === 'title' ? shop.name : null;
}

/** Lo que ve la app de un socio. row: su conjunto puesto, o null si no ha elegido nada; counter: counterValue(). */
export function publicLook(row, counter = null) {
  const look = row || DEFAULT_LOOK;
  return {
    plate: PLATES.includes(look.plate) ? look.plate : null,
    frame: FRAMES.includes(look.frame) ? look.frame : null,
    paint: PAINTS.includes(look.paint) ? look.paint : DEFAULT_LOOK.paint,
    title: titleLabel(look.title),
    goal: GOALS.includes(look.goal) ? look.goal : null,
    counter,
  };
}

const madridWeekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', weekday: 'short' });
const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Goles por día de la semana (0 = domingo) en hora de Madrid. */
export function goalsByWeekday(matches = []) {
  const goals = [0, 0, 0, 0, 0, 0, 0];
  for (const match of matches) {
    const date = new Date(match.starts_at);
    if (!Number.isNaN(date.getTime())) goals[WEEKDAY_INDEX[madridWeekday.format(date)]] += Number(match.goals || 0);
  }
  return goals;
}

/**
 * Títulos que se enseñan en el vestuario: los de carrera, los comprados con
 * EasyPoints y, de los "Killer de los…", los ganados o el más cercano.
 */
export function evaluateTitles(metrics = {}, weekdayGoals = [], ownedCosmetics = []) {
  const all = PLUS_TITLES.map((title) => {
    const value = title.weekday != null ? Number(weekdayGoals[title.weekday] || 0) : title.metric ? Number(metrics[title.metric] || 0) : null;
    const unlocked = value == null || value >= title.target;
    return { code: title.code, label: title.label, requirement: title.requirement, unlocked, progress: value == null ? null : Math.min(value, title.target), target: title.target ?? null, weekday: title.weekday };
  });
  const killers = all.filter((title) => title.weekday != null);
  const won = killers.filter((title) => title.unlocked);
  const closest = killers.reduce((best, title) => (title.progress > best.progress ? title : best));
  const shop = ownedCosmetics.map(findCosmetic).filter((item) => item?.type === 'title')
    .map((item) => ({ code: item.code, label: item.name, requirement: 'Canjeado con EasyPoints', unlocked: true, progress: null, target: null }));
  return [...all.filter((title) => title.weekday == null), ...(won.length ? won : [closest]), ...shop].map(({ weekday, ...title }) => title);
}

/** Valida lo que manda la app. owned: piezas del mes ganadas. Devuelve { slot, look } o { error, status }. */
export function parseLook(body, titles, owned = []) {
  const pick = (value) => (value == null || value === '' ? null : String(value));
  const look = { plate: pick(body.plate), frame: pick(body.frame), paint: pick(body.paint) || DEFAULT_LOOK.paint, title: pick(body.title), goal: pick(body.goal), counter: pick(body.counter) };
  const slot = Number(body.slot ?? 1);
  if (![1, 2, 3].includes(slot)) return { error: 'Ese conjunto no existe', status: 400 };
  if (look.plate && !PLATES.includes(look.plate)) return { error: 'Esa placa no existe', status: 400 };
  if (look.frame && !FRAMES.includes(look.frame)) return { error: 'Ese marco no existe', status: 400 };
  if (!PAINTS.includes(look.paint)) return { error: 'Esa pintura no existe', status: 400 };
  if (look.goal && !GOALS.includes(look.goal)) return { error: 'Esa celebración no existe', status: 400 };
  if (look.counter && !Object.hasOwn(COUNTERS, look.counter)) return { error: 'Ese contador no existe', status: 400 };
  if ([look.plate, look.frame].some((code) => isMonthly(code) && !owned.includes(code))) return { error: 'Esa pieza se gana en su mes', status: 403 };
  if (look.title) {
    const title = titles.find((item) => item.code === look.title);
    if (!title) return { error: 'Ese título no existe', status: 400 };
    if (!title.unlocked) return { error: `Todavía no lo tienes: ${title.requirement.toLowerCase()}`, status: 403 };
  }
  return { slot, look };
}
