// Reglas puras del "Wrapped" anual: reciben las filas ya leídas de la base
// de datos y devuelven el resumen del año del jugador. Sin SQL aquí, para
// poder probarlas sin MySQL.
import { partsInMadrid } from '../utils/madridDateTime.js';

const DEFAULT_DURATION_MIN = 60;
const TOP_PEOPLE = 5;
// Por debajo de esto el wrapped es la versión corta ("esto acaba de empezar").
export const MIN_MATCHES_FOR_FULL_WRAPPED = 3;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const num = (value) => Number(value || 0);
const TEAMS = new Set(['white', 'black']);
const DECIDED = new Set(['win', 'loss']);

function madridInfo(value) {
  const parts = partsInMadrid(value);
  if (!parts) return null;
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  // Día de la semana del día civil en Madrid (no del instante UTC).
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, hour: Number(parts.hour), weekday, key: `${year}-${String(month).padStart(2, '0')}` };
}

// Lunes de la semana del día civil, como número de días desde epoch: dos
// partidos están en semanas consecutivas si sus lunes distan 7 días.
function weekIndex(info) {
  const dayNumber = Math.floor(Date.UTC(info.year, info.month - 1, info.day) / 86400000);
  const mondayOffset = (info.weekday + 6) % 7;
  return (dayNumber - mondayOffset) / 7;
}

function mode(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  let best = null;
  counts.forEach((count, value) => {
    if (!best || count > best.count) best = { value, count };
  });
  return best;
}

/**
 * Puntuación de un partido para elegir "tu mejor partido". Pesa más lo que
 * se ve en el campo (goles, MVP) y desempata con el resultado.
 */
export function matchScore(row) {
  const resultBonus = row.result === 'win' ? 2 : row.result === 'draw' ? 1 : 0;
  return num(row.goals) * 3 + num(row.assists) * 2 + num(row.saves) * 0.5 + (num(row.is_mvp) ? 4 : 0) + resultBonus;
}

/**
 * ¿Mismo equipo? Si los dos tienen color de camiseta conocido se usa eso; si
 * no (actas cargadas por CSV), se deduce del resultado: si uno ganó y el otro
 * perdió eran rivales, si los dos ganaron (o perdieron) eran compañeros. Con
 * empate y sin color no se puede saber → null.
 */
export function relationship(me, other) {
  if (TEAMS.has(me.team) && TEAMS.has(other.team)) return me.team === other.team ? 'teammate' : 'rival';
  if (DECIDED.has(me.result) && DECIDED.has(other.result)) return me.result === other.result ? 'teammate' : 'rival';
  return null;
}

function personRanking(people, key, { minimum = 1 } = {}) {
  return people
    .filter((person) => person[key] >= minimum)
    .sort((a, b) => b[key] - a[key] || b.together - a.together || a.name.localeCompare(b.name, 'es'))
    .slice(0, TOP_PEOPLE)
    .map((person) => ({
      user_id: person.user_id,
      name: person.name,
      avatar_url: person.avatar_url,
      count: person[key],
      together: person.together,
    }));
}

/**
 * Elige el "tipo de jugador" con el que se cierra el wrapped. Las reglas van
 * de más específica a más general; siempre devuelve uno.
 */
export function playerPersona({ matches, goals, assists, saves, mvps, winRate, decided, favoriteHour }) {
  const per = (value) => (matches ? value / matches : 0);
  if (matches >= 3 && per(goals) >= 1) return { key: 'killer', title: 'El Killer', description: 'Más de un gol por partido. El área es tu casa.' };
  if (matches >= 3 && per(saves) >= 3) return { key: 'wall', title: 'El Muro', description: 'Lo que llega a tu portería, se queda ahí.' };
  if (matches >= 3 && per(assists) >= 0.7) return { key: 'architect', title: 'El Arquitecto', description: 'Tú no marcas: tú haces que marquen.' };
  if (matches >= 4 && per(mvps) >= 0.25) return { key: 'crack', title: 'El Crack', description: 'MVP una de cada cuatro veces. Casi nada.' };
  if (decided >= 5 && winRate >= 65) return { key: 'winner', title: 'El Ganador', description: 'Cuando juegas tú, tu equipo gana.' };
  if (matches >= 20) return { key: 'regular', title: 'El Fijo', description: 'Ni lluvia ni frío: tú siempre estás.' };
  if (favoriteHour !== null && favoriteHour >= 21) return { key: 'night', title: 'El Nocturno', description: 'Tu fútbol empieza cuando se encienden los focos.' };
  if (favoriteHour !== null && favoriteHour < 14) return { key: 'early', title: 'El Madrugador', description: 'Fútbol antes de comer, como debe ser.' };
  return { key: 'teammate', title: 'El Compañero', description: 'Juegas, sumas y haces equipo.' };
}

/**
 * @param {object} input
 * @param {Array} input.myMatches  una fila por partido jugado en el periodo:
 *   { match_id, title, starts_at, duration_min, field_name, location_name,
 *     goals, assists, saves, is_mvp, result, team }
 * @param {Array} input.coPlayers  resto de jugadores de esos partidos:
 *   { match_id, user_id, name, avatar_url, result, team }
 * @param {Array} input.goalLinks  goles con asistencia en los que participó:
 *   { scorer_id, scorer_name, scorer_avatar, assister_id, assister_name, assister_avatar }
 * @param {object} input.ranking   { rank, total } por partidos jugados en el periodo
 * @param {object} input.bestMatchScore { white, black } goles por color, si hay eventos
 */
export function buildWrapped({ userId, year, periodStart, myMatches = [], coPlayers = [], goalLinks = [], ranking = null, bestMatchScore = null }) {
  const ordered = [...myMatches]
    .map((row) => ({ ...row, info: madridInfo(row.starts_at) }))
    .filter((row) => row.info)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at) || a.match_id - b.match_id);

  const matches = ordered.length;
  const sum = (key) => ordered.reduce((acc, row) => acc + num(row[key]), 0);
  const goals = sum('goals');
  const assists = sum('assists');
  const saves = sum('saves');
  const mvps = ordered.filter((row) => num(row.is_mvp)).length;
  const wins = ordered.filter((row) => row.result === 'win').length;
  const draws = ordered.filter((row) => row.result === 'draw').length;
  const losses = ordered.filter((row) => row.result === 'loss').length;
  const decided = wins + draws + losses;
  const winRate = decided ? Math.round((wins / decided) * 100) : null;
  const minutes = ordered.reduce((acc, row) => acc + (num(row.duration_min) || DEFAULT_DURATION_MIN), 0);

  // Rachas: victorias seguidas (un empate o derrota la corta; partidos sin
  // resultado no cuentan ni cortan) y semanas seguidas jugando.
  let currentWins = 0;
  let bestWinStreak = 0;
  ordered.forEach((row) => {
    if (row.result === 'win') { currentWins += 1; bestWinStreak = Math.max(bestWinStreak, currentWins); }
    else if (row.result === 'draw' || row.result === 'loss') currentWins = 0;
  });
  const weeks = [...new Set(ordered.map((row) => weekIndex(row.info)))].sort((a, b) => a - b);
  let bestWeekStreak = 0;
  let runWeeks = 0;
  weeks.forEach((week, index) => {
    runWeeks = index > 0 && week - weeks[index - 1] === 1 ? runWeeks + 1 : 1;
    bestWeekStreak = Math.max(bestWeekStreak, runWeeks);
  });

  // Meses (todos los del periodo con partido, en orden) y el mejor.
  const monthMap = new Map();
  ordered.forEach((row) => {
    const entry = monthMap.get(row.info.key) || { month: row.info.key, label: MONTHS[row.info.month - 1], matches: 0, goals: 0, assists: 0, saves: 0, wins: 0, mvps: 0 };
    entry.matches += 1;
    entry.goals += num(row.goals);
    entry.assists += num(row.assists);
    entry.saves += num(row.saves);
    entry.wins += row.result === 'win' ? 1 : 0;
    entry.mvps += num(row.is_mvp) ? 1 : 0;
    monthMap.set(row.info.key, entry);
  });
  const months = [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month));
  const bestMonth = [...months].sort((a, b) => (
    b.matches - a.matches
    || (b.goals + b.assists) - (a.goals + a.assists)
    || b.wins - a.wins
    || a.month.localeCompare(b.month)
  ))[0] || null;

  // Costumbres.
  const weekdayMode = mode(ordered.map((row) => row.info.weekday));
  const hourMode = mode(ordered.map((row) => row.info.hour));
  const fieldNames = ordered.map((row) => row.field_name).filter(Boolean);
  const fieldMode = mode(fieldNames);

  // Mejor partido: mayor puntuación; a igualdad, el más reciente.
  const best = ordered.reduce((acc, row) => {
    const score = matchScore(row);
    return !acc || score >= acc.score ? { row, score } : acc;
  }, null);
  const bestMatch = best && best.score > 0 ? {
    match_id: best.row.match_id,
    title: best.row.title,
    starts_at: best.row.starts_at,
    field_name: best.row.field_name || best.row.location_name || null,
    goals: num(best.row.goals),
    assists: num(best.row.assists),
    saves: num(best.row.saves),
    is_mvp: Boolean(num(best.row.is_mvp)),
    result: best.row.result || null,
    team: TEAMS.has(best.row.team) ? best.row.team : null,
    score: bestMatchScore && (num(bestMatchScore.white) || num(bestMatchScore.black))
      ? { white: num(bestMatchScore.white), black: num(bestMatchScore.black) }
      : null,
  } : null;

  // Gente: con quién, contra quién, mejores compañeros y némesis.
  const mineByMatch = new Map(ordered.map((row) => [Number(row.match_id), row]));
  const people = new Map();
  const seenPairs = new Set();
  coPlayers.forEach((other) => {
    const otherId = Number(other.user_id);
    const me = mineByMatch.get(Number(other.match_id));
    if (!me || !otherId || otherId === Number(userId)) return;
    const pairKey = `${other.match_id}:${otherId}`;
    if (seenPairs.has(pairKey)) return;
    seenPairs.add(pairKey);
    const person = people.get(otherId) || {
      user_id: otherId, name: other.name || 'Jugador', avatar_url: other.avatar_url || null,
      together: 0, teammate: 0, rival: 0, winsTogether: 0, lostTo: 0, beat: 0,
    };
    person.together += 1;
    const rel = relationship(me, other);
    if (rel) person[rel] += 1;
    if (me.result === 'win' && other.result === 'win') person.winsTogether += 1;
    if (me.result === 'loss' && other.result === 'win') person.lostTo += 1;
    if (me.result === 'win' && other.result === 'loss') person.beat += 1;
    people.set(otherId, person);
  });
  const peopleList = [...people.values()];

  // Socio de gol: quién te dio más goles y a quién le diste más.
  const linkCounts = (idKey, nameKey, avatarKey, filter) => {
    const counts = new Map();
    goalLinks.filter(filter).forEach((link) => {
      const id = Number(link[idKey]);
      if (!id) return;
      const entry = counts.get(id) || { user_id: id, name: link[nameKey] || 'Jugador', avatar_url: link[avatarKey] || null, count: 0 };
      entry.count += 1;
      counts.set(id, entry);
    });
    return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'))[0] || null;
  };
  const me = Number(userId);
  const assistedYouMost = linkCounts('assister_id', 'assister_name', 'assister_avatar', (link) => Number(link.scorer_id) === me && Number(link.assister_id) !== me);
  const youAssistedMost = linkCounts('scorer_id', 'scorer_name', 'scorer_avatar', (link) => Number(link.assister_id) === me && Number(link.scorer_id) !== me);

  const first = ordered[0] || null;
  const topPercent = ranking && num(ranking.total) && num(ranking.rank)
    ? Math.max(1, Math.ceil((num(ranking.rank) / num(ranking.total)) * 100))
    : null;

  return {
    year,
    period_start: periodStart,
    full: matches >= MIN_MATCHES_FOR_FULL_WRAPPED,
    totals: {
      matches, minutes, hours: Math.round(minutes / 6) / 10,
      goals, assists, saves, mvps, wins, draws, losses, win_rate: winRate,
      goal_contributions: goals + assists,
    },
    first_match: first ? { match_id: first.match_id, starts_at: first.starts_at, field_name: first.field_name || first.location_name || null } : null,
    streaks: { best_win_streak: bestWinStreak, best_week_streak: bestWeekStreak },
    months,
    best_month: bestMonth,
    habits: {
      favorite_weekday: weekdayMode ? { day: WEEKDAYS[weekdayMode.value], count: weekdayMode.count } : null,
      favorite_hour: hourMode ? { hour: hourMode.value, count: hourMode.count } : null,
      favorite_field: fieldMode ? { name: fieldMode.value, count: fieldMode.count } : null,
      distinct_fields: new Set(fieldNames).size,
    },
    best_match: bestMatch,
    people: {
      distinct_players: peopleList.length,
      most_with: personRanking(peopleList, 'teammate'),
      most_against: personRanking(peopleList, 'rival'),
      best_partners: personRanking(peopleList, 'winsTogether'),
      nemesis: personRanking(peopleList, 'lostTo'),
      victims: personRanking(peopleList, 'beat'),
    },
    goal_links: { assisted_you_most: assistedYouMost, you_assisted_most: youAssistedMost },
    ranking: ranking && num(ranking.total) ? { rank: num(ranking.rank), total: num(ranking.total), top_percent: topPercent } : null,
    persona: playerPersona({ matches, goals, assists, saves, mvps, winRate: winRate ?? 0, decided, favoriteHour: hourMode ? hourMode.value : null }),
  };
}
