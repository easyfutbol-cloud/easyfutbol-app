// Hall of Fame: récords y clubes. Sin base de datos, para poder probarlo.
import { shiftWeek, weekKey } from './engagementRules.js';

// stat: qué estadística del perfil revela (en el perfil ajeno solo sale si el
// jugador la enseña; los partidos jugados siempre se ven).
export const RECORDS = [
  { key: 'matches', emoji: '📅', title: 'Más partidos', unit: ['partido', 'partidos'], stat: null },
  { key: 'goals', emoji: '⚽', title: 'Máximo goleador', unit: ['gol', 'goles'], stat: 'goals' },
  { key: 'assists', emoji: '🎯', title: 'Máximo asistente', unit: ['asistencia', 'asistencias'], stat: 'assists' },
  { key: 'mvps', emoji: '⭐', title: 'Más MVP', unit: ['MVP', 'MVP'], stat: 'mvp_count' },
  { key: 'saves', emoji: '🧤', title: 'Más paradas', unit: ['parada', 'paradas'], stat: 'saves' },
  { key: 'goals_match', emoji: '🔥', title: 'Más goles en un partido', unit: ['gol', 'goles'], stat: 'goals', match: true },
  { key: 'saves_match', emoji: '🧱', title: 'Más paradas en un partido', unit: ['parada', 'paradas'], stat: 'saves', match: true },
  { key: 'win_streak', emoji: '🏆', title: 'Más victorias seguidas', unit: ['victoria', 'victorias'], stat: 'win_rate' },
  { key: 'week_streak', emoji: '⚡', title: 'Más semanas seguidas jugando', unit: ['semana', 'semanas'], stat: null },
];

export const CLUBS = [
  { key: 'matches', emoji: '📅', title: 'partidos', tiers: [200, 100, 50, 25], stat: null },
  { key: 'goals', emoji: '⚽', title: 'goles', tiers: [200, 100, 50, 25], stat: 'goals' },
  { key: 'mvps', emoji: '⭐', title: 'MVP', tiers: [50, 25, 10], stat: 'mvp_count' },
  { key: 'saves', emoji: '🧤', title: 'paradas', tiers: [200, 100, 50, 25], stat: 'saves' },
];

const time = (value) => new Date(value).getTime();

/**
 * rows: una por jugador y partido { match_id, title, starts_at, user_id, goals,
 * assists, saves, is_mvp, result }. Las paradas anteriores a savesSince no cuentan.
 *
 * Quien iguala un récord lo comparte con quien ya lo tenía (cada uno desde el
 * día en que llegó); superarlo se lo queda solo para él.
 */
export function buildHallOfFame(rows, { savesSince = null } = {}) {
  const sorted = [...rows].sort((a, b) => time(a.starts_at) - time(b.starts_at) || a.match_id - b.match_id || a.user_id - b.user_id);
  const savesFrom = savesSince ? time(savesSince) : -Infinity;
  const totals = new Map();
  const best = Object.fromEntries(RECORDS.map((record) => [record.key, { value: 0, holders: [] }]));
  const reached = new Map(); // "club:nivel:jugador" → fecha

  const claim = (key, userId, value, row) => {
    const record = best[key];
    const holder = { user_id: userId, at: row.starts_at, match_id: row.match_id, match_title: row.title };
    if (value > record.value) {
      const sole = record.holders.length === 1 && record.holders[0].user_id === userId;
      // Mejorar tu propio récord no cambia desde cuándo lo tienes.
      const since = sole ? record.holders[0].since : row.starts_at;
      best[key] = { value, holders: [{ ...holder, since }] };
    } else if (value > 0 && value === record.value && !record.holders.some((h) => h.user_id === userId)) {
      record.holders.push({ ...holder, since: row.starts_at });
    }
  };

  for (const row of sorted) {
    const id = Number(row.user_id);
    const t = totals.get(id) || { matches: 0, goals: 0, assists: 0, mvps: 0, saves: 0, win_run: 0, week_run: 0, best_week_run: 0, week: null };
    totals.set(id, t);
    const goals = Number(row.goals || 0);
    const saves = time(row.starts_at) >= savesFrom ? Number(row.saves || 0) : 0;
    t.matches += 1;
    t.goals += goals;
    t.assists += Number(row.assists || 0);
    t.mvps += Number(row.is_mvp || 0);
    t.saves += saves;
    if (row.result === 'win') t.win_run += 1;
    else if (row.result) t.win_run = 0; // sin acta no corta la racha
    const week = weekKey(row.starts_at);
    if (week !== t.week) {
      t.week_run = t.week && shiftWeek(t.week, 1) === week ? t.week_run + 1 : 1;
      t.week = week;
      t.best_week_run = Math.max(t.best_week_run, t.week_run);
    }
    for (const key of ['matches', 'goals', 'assists', 'mvps', 'saves']) claim(key, id, t[key], row);
    claim('goals_match', id, goals, row);
    claim('saves_match', id, saves, row);
    claim('win_streak', id, t.win_run, row);
    claim('week_streak', id, t.week_run, row);
    for (const club of CLUBS) {
      for (const tier of club.tiers) {
        const key = `${club.key}:${tier}:${id}`;
        if (t[club.key] >= tier && !reached.has(key)) reached.set(key, row.starts_at);
      }
    }
  }

  return {
    totals,
    records: RECORDS.map((record) => ({ ...record, ...best[record.key] })).filter((record) => record.holders.length),
    // Cada jugador sale solo en su nivel más alto, por orden de llegada.
    clubs: CLUBS.map((club) => ({
      ...club,
      tiers: club.tiers.map((tier, index) => ({
        tier,
        members: [...totals.entries()]
          .filter(([, t]) => t[club.key] >= tier && (index === 0 || t[club.key] < club.tiers[index - 1]))
          .map(([id, t]) => ({ user_id: id, value: t[club.key], since: reached.get(`${club.key}:${tier}:${id}`) }))
          .sort((a, b) => time(a.since) - time(b.since) || a.user_id - b.user_id),
      })),
    })),
  };
}

/**
 * El Hall of Fame de una temporada: los récords son solo de esa temporada; los
 * clubes (y el progreso hacia ellos), de toda la carrera.
 */
export const seasonHall = (career, season) => ({ ...career, records: season.records, seasonTotals: season.totals });

const unitFor = (record) => record.unit[record.value === 1 ? 0 : 1];

/** Lo que ve un jugador: con nombres, sin bloqueados y con su propio progreso. */
export function presentHallOfFame(hall, { users, viewerId, hiddenIds = new Set() }) {
  const person = (id) => {
    const user = users.get(id);
    if (!user || hiddenIds.has(id)) return null;
    return { id, name: user.name, nickname: user.nickname, avatar_url: user.avatar_url, is_plus: Boolean(Number(user.is_plus)), is_me: id === viewerId };
  };
  const mine = hall.totals.get(viewerId);
  return {
    records: hall.records.map((record) => ({
      key: record.key, emoji: record.emoji, title: record.title, value: record.value, unit: unitFor(record),
      // Empatado, salen todos los que lo tienen, el último en llegar primero, con
      // su partido y su fecha (se puede comprobar en los vídeos). Los bloqueados
      // no salen; si lo están todos, sale uno sin nombre (la marca es la que es).
      holders: (() => {
        const visible = [...record.holders].reverse().filter((h) => person(h.user_id));
        const list = visible.length ? visible : [record.holders[record.holders.length - 1]];
        return list.map((h) => ({
          ...(person(h.user_id) || { id: null, name: 'Jugador', nickname: null, avatar_url: null, is_plus: false, is_me: false }),
          since: h.since, match_title: record.match ? h.match_title : null,
        }));
      })(),
    })),
    clubs: hall.clubs.map((club) => {
      const value = mine?.[club.key] || 0;
      const next = [...club.tiers].reverse().find((t) => t.tier > value)?.tier || null;
      return {
        key: club.key, emoji: club.emoji, title: club.title,
        me: { value, next },
        tiers: club.tiers.map((t) => ({
          tier: t.tier,
          members: t.members.map((m) => { const p = person(m.user_id); return p && { ...p, since: m.since }; }).filter(Boolean),
        })),
      };
    }),
  };
}

/** Placas de un jugador para su perfil. visibleStats null = es su propio perfil. */
export function playerPlaques(hall, userId, { visibleStats = null, place = null, year = null } = {}) {
  const shows = (stat) => !stat || !visibleStats || visibleStats.includes(stat);
  const records = hall.records
    .filter((record) => shows(record.stat) && record.holders.some((h) => h.user_id === userId))
    .map((record) => ({
      type: 'record', key: record.key, emoji: record.emoji,
      title: `${record.title}${year ? ` ${year}` : ''}${place ? ` (${place})` : ''}`,
      detail: `Récord: ${record.value} ${unitFor(record)}`,
    }));
  if (place) return records;
  const clubs = hall.clubs.filter((club) => shows(club.stat)).flatMap((club) => club.tiers
    .filter((t) => t.members.some((m) => m.user_id === userId))
    .map((t) => ({ type: 'club', key: `${club.key}_${t.tier}`, emoji: club.emoji, title: `Club ${t.tier} ${club.title}`, detail: 'Hall of Fame' })));
  return [...records, ...clubs];
}

/**
 * Récords que tiene un jugador en varias clasificaciones: la general primero y
 * luego cada sede ({ hall, place }). Un récord que ya tiene en general no se
 * repite por la sede. Devuelve [{ key, value, place }] (place null = general).
 */
export function heldRecords(halls, userId) {
  const id = Number(userId);
  const out = [];
  for (const { hall, place = null } of halls) {
    if (!hall) continue;
    for (const record of hall.records) {
      if (!record.holders.some((h) => h.user_id === id) || out.some((r) => r.key === record.key)) continue;
      out.push({ key: record.key, value: record.value, place });
    }
  }
  return out;
}

/**
 * Quién está en el Hall of Fame: todo el que tiene ahora algún récord, en la
 * general o en el de alguna sede. Ordenados por número de récords y luego por
 * partidos jugados (así se reparten los números de la carta).
 */
export function hallOfFameMembers(halls) {
  const general = halls.find((h) => !h.place)?.hall || halls[0]?.hall;
  const ids = new Set();
  for (const { hall } of halls) for (const record of hall?.records || []) for (const h of record.holders) ids.add(Number(h.user_id));
  return [...ids]
    .map((userId) => ({ user_id: userId, records: heldRecords(halls, userId), matches: (general?.seasonTotals || general?.totals)?.get(userId)?.matches || 0 }))
    .sort((a, b) => b.records.length - a.records.length || b.matches - a.matches || a.user_id - b.user_id);
}

/**
 * Datos para la carta Hall of Fame de un jugador: sus totales y los récords
 * que tiene ahora, generales y de su sede ({ key, value, place }). null si no
 * ha jugado. sedeHalls: [{ hall, place }] de cada sede.
 */
export function hallOfFameCardStats(hall, userId, sedeHalls = []) {
  const t = (hall.seasonTotals || hall.totals).get(Number(userId));
  if (!t) return null;
  return {
    totals: {
      matches: t.matches, goals: t.goals, assists: t.assists, mvps: t.mvps, saves: t.saves, week_streak: t.best_week_run,
    },
    records: heldRecords([{ hall, place: null }, ...sedeHalls], userId),
  };
}
