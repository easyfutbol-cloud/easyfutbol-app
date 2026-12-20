// Reglas puras de "lo mejor de tu temporada": con quién ganas más y en qué
// estás entre los mejores de tu sede. Sin SQL, para poder probarlas.
const num = (value) => Number(value || 0);

export const MIN_MATCHES_TOGETHER = 4;
export const MIN_MATCHES_TO_RANK = 3;
/** Con menos jugadores, "top 20 %" no significa nada. */
export const MIN_PLAYERS_TO_RANK = 20;
export const MAX_TOP_PERCENT = 25;
export const TOP_KEYS = ['goals', 'assists', 'saves', 'mvps', 'wins', 'matches'];

/**
 * Compañero con el que mejor te va: tasa de victorias con un colchón de 3 de 6
 * (un 4 de 4 no gana a un 14 de 16), y solo si ganáis al menos la mitad.
 * rows: [{ other_user_id, matches, wins }] jugados en el mismo equipo.
 */
export function pickBestPartner(rows) {
  return rows
    .map((row) => ({ user_id: num(row.other_user_id), matches: num(row.matches), wins: num(row.wins) }))
    .filter((row) => row.matches >= MIN_MATCHES_TOGETHER && row.wins * 2 >= row.matches)
    .map((row) => ({ ...row, win_rate: Math.round((row.wins / row.matches) * 100), score: (row.wins + 3) / (row.matches + 6) }))
    .sort((a, b) => b.score - a.score || b.matches - a.matches || a.user_id - b.user_id)[0] || null;
}

/**
 * En qué está el jugador entre los mejores (solo si es buena noticia).
 * rows: totales por jugador de la sede [{ user_id, matches, goals… }].
 * → { players, items: [{ key, value, position, percent }] }, de mejor a peor.
 */
export function buildTops(rows, userId, { max = 3 } = {}) {
  const pool = rows.filter((row) => num(row.matches) >= MIN_MATCHES_TO_RANK);
  const me = pool.find((row) => num(row.user_id) === num(userId));
  if (!me || pool.length < MIN_PLAYERS_TO_RANK) return { players: pool.length, items: [] };
  const items = TOP_KEYS.map((key) => {
    const value = num(me[key]);
    const position = 1 + pool.filter((row) => num(row[key]) > value).length;
    return { key, value, position, percent: Math.max(1, Math.ceil((position / pool.length) * 100)) };
  }).filter((item) => item.value > 0 && item.percent <= MAX_TOP_PERCENT)
    .sort((a, b) => a.position - b.position || TOP_KEYS.indexOf(a.key) - TOP_KEYS.indexOf(b.key))
    .slice(0, max);
  return { players: pool.length, items };
}
