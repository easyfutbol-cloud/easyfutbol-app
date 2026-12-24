// Semanas (lunes AAAA-MM-DD) del gol y la parada de la semana.
export const AWARD_CATEGORIES = [
  { key: 'goal', emoji: '⚽', title: 'Gol de la semana', short: 'Gol' },
  { key: 'save', emoji: '🧤', title: 'Parada de la semana', short: 'Parada' },
];

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const utc = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export function addWeeks(iso, weeks) {
  const date = utc(iso);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

export function weekLabel(iso) {
  const start = utc(iso);
  const end = utc(addWeeks(iso, 1));
  end.setUTCDate(end.getUTCDate() - 1);
  const sm = MONTHS[start.getUTCMonth()];
  const em = MONTHS[end.getUTCMonth()];
  return sm === em ? `${start.getUTCDate()}–${end.getUTCDate()} ${em}` : `${start.getUTCDate()} ${sm} – ${end.getUTCDate()} ${em}`;
}

/** Semanas desde first hasta last (incluidas), de la más reciente a la más antigua. */
export function weeksBetween(first, last) {
  const weeks = [];
  for (let week = last; week >= first; week = addWeeks(week, -1)) weeks.push(week);
  return weeks;
}

/** Sede del jugador (preferred_location guarda el slug) entre las activas, o null. */
export function playerLocationId(user, locations) {
  const slug = String(user?.preferred_location || '').trim().toLowerCase();
  if (!slug) return null;
  return locations.find((l) => [l.slug, l.name].some((v) => String(v || '').toLowerCase() === slug))?.id ?? null;
}
