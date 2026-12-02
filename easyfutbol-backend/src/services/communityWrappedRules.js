// Reglas puras del wrapped de la comunidad: reciben las filas de todos los
// partidos del año (ya leídas de la base de datos) y devuelven el resumen.
// Sin SQL aquí, para poder probarlas sin MySQL.
import { partsInMadrid } from '../utils/madridDateTime.js';

const DEFAULT_DURATION_MIN = 60;
// Se calculan más de los que se enseñan: luego se quitan los bloqueados de
// quien lo mira y se recorta a TOP_SHOWN.
export const TOP_COMPUTED = 10;
export const TOP_SHOWN = 5;
// Para el ranking de % de victorias hacen falta partidos con resultado.
export const MIN_DECIDED_FOR_WIN_RATE = 10;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const TEAMS = new Set(['white', 'black']);

const num = (value) => Number(value || 0);
const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es');

function madridInfo(value) {
  const parts = partsInMadrid(value);
  if (!parts) return null;
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  return {
    year, month, day, hour: Number(parts.hour), weekday,
    key: `${year}-${String(month).padStart(2, '0')}`,
    week: (dayNumber - ((weekday + 6) % 7)) / 7,
  };
}

function topBy(items, key, { minimum = 1, tie = () => 0, limit = TOP_COMPUTED } = {}) {
  return items
    .filter((item) => num(item[key]) >= minimum)
    .sort((a, b) => num(b[key]) - num(a[key]) || tie(a, b) || byName(a, b))
    .slice(0, limit);
}

const person = (player, value, extra = {}) => ({
  user_id: player.user_id, name: player.name, avatar_url: player.avatar_url, value, ...extra,
});

/**
 * Equipo ganador de un partido a partir de las filas de sus jugadores:
 * vale con que un jugador con color conocido ganara (o perdiera). Si todos
 * empataron → 'draw'. Sin colores ni resultado → null.
 */
export function matchWinner(rows) {
  let sawDraw = false;
  for (const row of rows) {
    if (!TEAMS.has(row.team)) {
      if (row.result === 'draw') sawDraw = true;
      continue;
    }
    if (row.result === 'win') return row.team;
    if (row.result === 'loss') return row.team === 'white' ? 'black' : 'white';
    if (row.result === 'draw') sawDraw = true;
  }
  return sawDraw ? 'draw' : null;
}

/**
 * @param {object} input
 * @param {Array} input.matches   { match_id, title, starts_at, duration_min, field_name, location_id, location_name }
 * @param {Array} input.stats     una fila por jugador y partido:
 *   { match_id, user_id, name, avatar_url, goals, assists, saves, is_mvp, result, team }
 * @param {Array} input.firstMatches { user_id, first_at }: primer partido de cada
 *   jugador en cualquier fecha (también heredados), para contar los nuevos.
 * @param {Array} input.goalLinks  goles con asistencia: { scorer_id, assister_id }
 */
export function buildCommunityWrapped({ year, periodStart, periodStartUtc = null, matches = [], stats = [], firstMatches = [], goalLinks = [] }) {
  const matchById = new Map();
  matches.forEach((match) => {
    const info = madridInfo(match.starts_at);
    if (info) matchById.set(Number(match.match_id), { ...match, match_id: Number(match.match_id), info });
  });
  const rows = stats.filter((row) => matchById.has(Number(row.match_id)) && num(row.user_id));
  const rowsByMatch = new Map();
  rows.forEach((row) => {
    const list = rowsByMatch.get(Number(row.match_id)) || [];
    list.push(row);
    rowsByMatch.set(Number(row.match_id), list);
  });
  // Solo cuentan los partidos con acta (alguien tiene estadísticas).
  const played = [...matchById.values()]
    .filter((match) => rowsByMatch.has(match.match_id))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at) || a.match_id - b.match_id);
  const playedIds = new Set(played.map((match) => match.match_id));

  // Jugadores.
  const players = new Map();
  rows.forEach((row) => {
    const id = Number(row.user_id);
    const match = matchById.get(Number(row.match_id));
    const player = players.get(id) || {
      user_id: id, name: row.name || 'Jugador', avatar_url: row.avatar_url || null,
      matches: 0, goals: 0, assists: 0, saves: 0, mvps: 0, wins: 0, draws: 0, losses: 0,
      weeks: new Set(), history: [],
    };
    player.matches += 1;
    player.goals += num(row.goals);
    player.assists += num(row.assists);
    player.saves += num(row.saves);
    player.mvps += num(row.is_mvp) ? 1 : 0;
    if (row.result === 'win') player.wins += 1;
    if (row.result === 'draw') player.draws += 1;
    if (row.result === 'loss') player.losses += 1;
    player.weeks.add(match.info.week);
    player.history.push({ at: new Date(match.starts_at).getTime(), id: match.match_id, result: row.result });
    players.set(id, player);
  });
  const playerList = [...players.values()];
  playerList.forEach((player) => {
    player.decided = player.wins + player.draws + player.losses;
    player.win_rate = player.decided ? Math.round((player.wins / player.decided) * 100) : 0;
    player.contributions = player.goals + player.assists;
    // Rachas: victorias seguidas y semanas seguidas jugando.
    player.history.sort((a, b) => a.at - b.at || a.id - b.id);
    let run = 0;
    player.best_win_streak = 0;
    player.history.forEach((entry) => {
      if (entry.result === 'win') { run += 1; player.best_win_streak = Math.max(player.best_win_streak, run); }
      else if (entry.result === 'draw' || entry.result === 'loss') run = 0;
    });
    const weeks = [...player.weeks].sort((a, b) => a - b);
    let weekRun = 0;
    player.best_week_streak = 0;
    weeks.forEach((week, index) => {
      weekRun = index > 0 && week - weeks[index - 1] === 1 ? weekRun + 1 : 1;
      player.best_week_streak = Math.max(player.best_week_streak, weekRun);
    });
  });

  // Jugadores nuevos: su primer partido (en cualquier fecha) cae en el periodo.
  const startMs = periodStartUtc ? new Date(periodStartUtc).getTime() : null;
  const firstById = new Map(firstMatches.map((row) => [Number(row.user_id), new Date(row.first_at).getTime()]));
  const isNew = (player) => {
    const first = firstById.get(player.user_id);
    return startMs === null || first === undefined || Number.isNaN(first) ? false : first >= startMs;
  };
  const newPlayerIds = new Set(playerList.filter(isNew).map((player) => player.user_id));

  // Totales.
  const minutes = played.reduce((acc, match) => acc + (num(match.duration_min) || DEFAULT_DURATION_MIN), 0);
  const sum = (key) => rows.reduce((acc, row) => acc + num(row[key]), 0);
  const fieldNames = played.map((match) => match.field_name).filter(Boolean);

  // Meses.
  const monthMap = new Map();
  const monthOf = (key, month) => monthMap.get(key) || { month: key, label: MONTHS[month - 1], matches: 0, goals: 0, players: new Set(), new_players: 0 };
  played.forEach((match) => {
    const entry = monthOf(match.info.key, match.info.month);
    entry.matches += 1;
    monthMap.set(match.info.key, entry);
  });
  rows.forEach((row) => {
    const match = matchById.get(Number(row.match_id));
    const entry = monthMap.get(match.info.key);
    entry.goals += num(row.goals);
    entry.players.add(Number(row.user_id));
  });
  playerList.forEach((player) => {
    if (!newPlayerIds.has(player.user_id)) return;
    const firstHere = matchById.get(player.history[0].id);
    const entry = monthMap.get(firstHere.info.key);
    if (entry) entry.new_players += 1;
  });
  const months = [...monthMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(({ players: ids, ...entry }) => ({ ...entry, players: ids.size }));
  const bestMonth = [...months].sort((a, b) => b.matches - a.matches || b.players - a.players || a.month.localeCompare(b.month))[0] || null;

  // Cuándo se juega.
  const countBy = (values) => {
    const counts = new Map();
    values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
    return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || (a.value > b.value ? 1 : -1));
  };
  const weekdays = countBy(played.map((match) => match.info.weekday));
  const hours = countBy(played.map((match) => match.info.hour));
  const fields = countBy(fieldNames).slice(0, 3).map(({ value, count }) => ({ name: value, matches: count }));

  // Sedes.
  const sedeMap = new Map();
  played.forEach((match) => {
    const id = num(match.location_id) || 0;
    const entry = sedeMap.get(id) || { location_id: id, name: match.location_name || 'Otra sede', matches: 0, goals: 0, players: new Set() };
    entry.matches += 1;
    (rowsByMatch.get(match.match_id) || []).forEach((row) => {
      entry.goals += num(row.goals);
      entry.players.add(Number(row.user_id));
    });
    sedeMap.set(id, entry);
  });
  const sedes = [...sedeMap.values()]
    .map(({ players: ids, ...entry }) => ({ ...entry, players: ids.size }))
    .sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name, 'es'));

  // Blancos contra negros.
  const colors = { white: 0, black: 0, draw: 0 };
  played.forEach((match) => {
    const winner = matchWinner(rowsByMatch.get(match.match_id) || []);
    if (winner) colors[winner] += 1;
  });

  // Líderes.
  const leaders = {
    goals: topBy(playerList, 'goals', { tie: (a, b) => a.matches - b.matches }).map((p) => person(p, p.goals, { matches: p.matches })),
    assists: topBy(playerList, 'assists', { tie: (a, b) => a.matches - b.matches }).map((p) => person(p, p.assists, { matches: p.matches })),
    mvps: topBy(playerList, 'mvps', { tie: (a, b) => a.matches - b.matches }).map((p) => person(p, p.mvps, { matches: p.matches })),
    matches: topBy(playerList, 'matches', { tie: (a, b) => b.contributions - a.contributions }).map((p) => person(p, p.matches)),
    saves: topBy(playerList, 'saves', { tie: (a, b) => a.matches - b.matches }).map((p) => person(p, p.saves, { matches: p.matches })),
    win_rate: topBy(playerList.filter((p) => p.decided >= MIN_DECIDED_FOR_WIN_RATE), 'win_rate', { tie: (a, b) => b.decided - a.decided })
      .map((p) => person(p, p.win_rate, { matches: p.decided })),
  };

  // Récords.
  const bestSingle = rows.reduce((acc, row) => {
    const goals = num(row.goals);
    if (!goals) return acc;
    const match = matchById.get(Number(row.match_id));
    if (!acc || goals > acc.goals || (goals === acc.goals && new Date(match.starts_at) < new Date(acc.starts_at))) {
      return { goals, row, starts_at: match.starts_at, match };
    }
    return acc;
  }, null);
  const goalsPerMatch = played.map((match) => ({
    match,
    goals: (rowsByMatch.get(match.match_id) || []).reduce((acc, row) => acc + num(row.goals), 0),
  }));
  const wildest = goalsPerMatch.reduce((acc, entry) => (!acc || entry.goals > acc.goals ? entry : acc), null);
  const streakLeader = topBy(playerList, 'best_win_streak', { minimum: 2, tie: (a, b) => b.matches - a.matches, limit: 1 })[0] || null;
  const ironLeader = topBy(playerList, 'best_week_streak', { minimum: 2, tie: (a, b) => b.matches - a.matches, limit: 1 })[0] || null;
  const records = {
    most_goals_in_match: bestSingle ? {
      ...person({ user_id: Number(bestSingle.row.user_id), name: bestSingle.row.name || 'Jugador', avatar_url: bestSingle.row.avatar_url || null }, bestSingle.goals),
      match_id: bestSingle.match.match_id, starts_at: bestSingle.match.starts_at, field_name: bestSingle.match.field_name || null,
    } : null,
    wildest_match: wildest && wildest.goals > 0 ? {
      match_id: wildest.match.match_id, title: wildest.match.title, starts_at: wildest.match.starts_at,
      field_name: wildest.match.field_name || null, goals: wildest.goals,
    } : null,
    best_win_streak: streakLeader ? person(streakLeader, streakLeader.best_win_streak) : null,
    best_week_streak: ironLeader ? person(ironLeader, ironLeader.best_week_streak) : null,
  };

  // Parejas: la que más partidos jugó en el mismo equipo y la conexión de gol.
  const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const duoCounts = new Map();
  rowsByMatch.forEach((list) => {
    const known = list.filter((row) => TEAMS.has(row.team));
    for (let i = 0; i < known.length; i += 1) {
      for (let j = i + 1; j < known.length; j += 1) {
        if (known[i].team !== known[j].team) continue;
        const a = Number(known[i].user_id);
        const b = Number(known[j].user_id);
        if (a === b) continue;
        const key = pairKey(a, b);
        duoCounts.set(key, (duoCounts.get(key) || 0) + 1);
      }
    }
  });
  const pairOut = (key, count) => {
    const [a, b] = key.split(':').map(Number);
    const pa = players.get(a);
    const pb = players.get(b);
    if (!pa || !pb) return null;
    return { players: [person(pa, null), person(pb, null)].map(({ value, ...rest }) => rest), count };
  };
  const duos = [...duoCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_COMPUTED)
    .map(([key, count]) => pairOut(key, count))
    .filter(Boolean);

  const linkCounts = new Map();
  goalLinks.forEach((link) => {
    const scorer = Number(link.scorer_id);
    const assister = Number(link.assister_id);
    if (!scorer || !assister || scorer === assister || !players.has(scorer) || !players.has(assister)) return;
    const key = `${assister}>${scorer}`;
    linkCounts.set(key, (linkCounts.get(key) || 0) + 1);
  });
  const connections = [...linkCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_COMPUTED)
    .map(([key, count]) => {
      const [assister, scorer] = key.split('>').map(Number);
      const { value: _a, ...from } = person(players.get(assister), null);
      const { value: _s, ...to } = person(players.get(scorer), null);
      return { assister: from, scorer: to, count };
    });

  return {
    year,
    period_start: periodStart,
    totals: {
      matches: played.length,
      players: playerList.length,
      new_players: newPlayerIds.size,
      minutes,
      hours: Math.round(minutes / 60),
      goals: sum('goals'),
      assists: sum('assists'),
      saves: sum('saves'),
      mvps: rows.filter((row) => num(row.is_mvp)).length,
      fields: new Set(fieldNames).size,
      player_appearances: rows.length,
      avg_players_per_match: played.length ? Math.round((rows.length / played.length) * 10) / 10 : 0,
    },
    first_match: played[0] ? { match_id: played[0].match_id, title: played[0].title, starts_at: played[0].starts_at, field_name: played[0].field_name || null } : null,
    months,
    best_month: bestMonth,
    habits: {
      favorite_weekday: weekdays[0] ? { day: WEEKDAYS[weekdays[0].value], count: weekdays[0].count } : null,
      favorite_hour: hours[0] ? { hour: hours[0].value, count: hours[0].count } : null,
      weekdays: weekdays.map(({ value, count }) => ({ day: WEEKDAYS[value], count })),
      top_fields: fields,
    },
    sedes,
    colors,
    leaders,
    records,
    duos,
    connections,
    // Para "tú en la comunidad"; el servicio lo resume para quien lo mira y
    // no se envía tal cual.
    _players: playerList.map(({ weeks, history, ...rest }) => rest),
    _played_ids: playedIds,
  };
}

/**
 * Lo que ve cada jugador: quita de las listas a quien tenga bloqueado (o le
 * tenga bloqueado), recorta a TOP_SHOWN y añade su hueco en la comunidad.
 */
export function personalizeCommunityWrapped(base, { userId = null, hiddenIds = new Set() } = {}) {
  const visible = (entry) => entry && !hiddenIds.has(Number(entry.user_id));
  const cut = (list) => list.filter(visible).slice(0, TOP_SHOWN);
  const leaders = Object.fromEntries(Object.entries(base.leaders).map(([key, list]) => [key, cut(list)]));
  const duos = base.duos.filter((duo) => duo.players.every(visible)).slice(0, TOP_SHOWN);
  const connections = base.connections.filter((link) => visible(link.assister) && visible(link.scorer)).slice(0, TOP_SHOWN);
  const records = Object.fromEntries(Object.entries(base.records).map(([key, record]) => (
    [key, record && record.user_id !== undefined && !visible(record) ? null : record]
  )));

  let you = null;
  const me = userId ? base._players.find((player) => player.user_id === Number(userId)) : null;
  if (me) {
    const total = base._players.length;
    const rank = base._players.filter((player) => player.matches > me.matches).length + 1;
    const share = (mine, all) => (all ? Math.round((mine / all) * 1000) / 10 : 0);
    you = {
      matches: me.matches,
      goals: me.goals,
      assists: me.assists,
      rank,
      total,
      top_percent: Math.max(1, Math.ceil((rank / total) * 100)),
      share_of_matches: share(me.matches, base.totals.matches),
      share_of_goals: share(me.goals, base.totals.goals),
    };
  }

  const { _players, _played_ids, ...rest } = base;
  return { ...rest, leaders, duos, connections, records, you };
}
