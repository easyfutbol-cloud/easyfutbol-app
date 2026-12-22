// Cuentas de los gráficos del Informe del jugador. series: sus partidos del más
// antiguo al más nuevo, como los manda /plus/report. Sin red ni pantalla.

export const RANGES = [
  { key: 'last10', label: 'Últimos 10' },
  { key: 'months3', label: '3 meses' },
  { key: 'all', label: 'Todo' },
];
export const METRICS = {
  goals: { label: 'Goles', one: 'gol', many: 'goles', did: 'marcaste', now: 'marcas' },
  assists: { label: 'Asistencias', one: 'asistencia', many: 'asistencias', did: 'asististe', now: 'asistes' },
  saves: { label: 'Paradas', one: 'parada', many: 'paradas', did: 'paraste', now: 'paras' },
};
/** Partidos de un grupo para que su porcentaje signifique algo. */
export const MIN_GROUP = 3;

const round = (value) => Math.round(value * 10) / 10;
const total = (list, key) => list.reduce((sum, m) => sum + Number(m[key] || 0), 0);
const percent = (part, all) => Math.round((part / all) * 100);

export function inRange(series, range, now = new Date()) {
  if (range === 'last10') return series.slice(-10);
  if (range !== 'months3') return series;
  const from = new Date(now); from.setMonth(from.getMonth() - 3);
  return series.filter((m) => new Date(m.starts_at) >= from);
}

/** Las estadísticas que tiene: goles siempre; asistencias y paradas si alguna vez hizo alguna. */
export const metricsOf = (series) => Object.keys(METRICS).filter((key) => key === 'goals' || total(series, key) > 0);

export function metricSummary(list, key) {
  if (!list.length) return null;
  const sum = total(list, key);
  return { total: sum, average: round(sum / list.length), matches: list.length, with: list.filter((m) => m[key] > 0).length };
}

/** Media por partido de cada mes jugado. */
export function byMonth(list, key) {
  const months = new Map();
  for (const m of list) months.set(m.month, [...(months.get(m.month) || []), m]);
  return [...months.entries()].slice(-6).map(([month, items]) => ({ month, matches: items.length, average: round(total(items, key) / items.length) }));
}

export function results(list) {
  const decided = list.filter((m) => m.result);
  if (!decided.length) return null;
  const wins = decided.filter((m) => m.result === 'win').length;
  const draws = decided.filter((m) => m.result === 'draw').length;
  return { matches: decided.length, wins, draws, losses: decided.length - wins - draws, rate: percent(wins, decided.length) };
}

/** Cuánto gana su equipo cuando hace algo de esa estadística y cuando no. null si a un lado le faltan partidos. */
export function winImpact(list, key) {
  const decided = list.filter((m) => m.result);
  const groups = [decided.filter((m) => m[key] > 0), decided.filter((m) => !(m[key] > 0))];
  if (groups.some((group) => group.length < MIN_GROUP)) return null;
  const [did, didNot] = groups.map(results);
  return { did, didNot };
}

/** Porcentaje de los goles de su equipo en los que marcó o asistió, solo en partidos bien apuntados. */
export function teamShare(list) {
  const known = list.filter((m) => m.own != null);
  const own = total(known, 'own');
  if (known.length < MIN_GROUP || !own) return null;
  const involved = total(known, 'involved');
  return { matches: known.length, own, involved, rate: percent(involved, own) };
}

/** Porcentaje de victorias por grupo (día o campo), de más a menos partidos. Con un solo grupo no hay nada que comparar. */
export function winsBy(list, key, max = 5) {
  const groups = new Map();
  for (const m of list) if (m.result && m[key]) groups.set(m[key], [...(groups.get(m[key]) || []), m]);
  const out = [...groups.entries()].filter(([, items]) => items.length >= MIN_GROUP).map(([label, items]) => ({ label, ...results(items) }));
  return out.length < 2 ? [] : out.sort((a, b) => b.matches - a.matches || b.rate - a.rate).slice(0, max);
}

function longest(list, ok) {
  let best = 0; let run = 0;
  for (const m of list) { run = ok(m) ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

/** Sus mejores marcas. Solo las que merecen contarse (2 o más). */
export function records(series) {
  const top = (key) => series.reduce((best, m) => (m[key] >= 2 && m[key] >= (best?.[key] || 0) ? m : best), null);
  const out = Object.keys(METRICS).map((key) => {
    const m = top(key);
    return m ? { key, value: m[key], label: `${METRICS[key].many} en un partido`, match: m } : null;
  });
  const wins = longest(series, (m) => m.result === 'win');
  const scoring = longest(series, (m) => m.goals > 0);
  if (wins >= 2) out.push({ key: 'wins', value: wins, label: 'victorias seguidas' });
  if (scoring >= 2) out.push({ key: 'scoring', value: scoring, label: 'partidos seguidos marcando' });
  return out.filter(Boolean);
}
