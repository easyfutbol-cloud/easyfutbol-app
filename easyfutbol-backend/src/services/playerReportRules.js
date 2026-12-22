// Informe del jugador (ventaja Plus): cuándo, con quién y cuánto pesa lo que
// hace. Reglas puras, sin SQL, para poder probarlas. Solo se usa lo fiable: un
// partido con goles sin apuntar o con el marcador que no cuadra con el acta no
// cuenta, y cada apartado espera a tener datos suficientes para significar algo.
import { partsInMadrid } from '../utils/madridDateTime.js';

const num = (value) => Number(value || 0);
const OTHER = { white: 'black', black: 'white' };
const round = (value, decimals = 1) => Math.round(value * 10 ** decimals) / 10 ** decimals;
const time = (value) => (value ? new Date(value).getTime() : NaN);

export const MIN_GOALS_DECISIVE = 3;
export const MIN_GOALS_MOMENTS = 5;
export const MIN_MATCHES_PLACE = 3;
export const RECENT_MATCHES = 5;
export const MIN_MATCHES_FORM = 8;
/** Portería: partidos para hablar de medias, tiros para un porcentaje y goles encajados para saber cuándo le marcan. */
export const MIN_KEEPER_MATCHES = 3;
export const MIN_SHOTS = 5;
export const MIN_CONCEDED = 6;
export const MIN_PEERS = 10;
export const MIN_PEER_MATCHES = 3;
/** Goles apuntados todos de golpe (al acabar): ni el orden ni la hora valen. */
const BULK_MS = 3 * 60 * 1000;

/** Goles en el orden en que cayeron, o null si no se puede saber. */
export function orderGoals(goals) {
  if (!goals.length) return null;
  const timed = goals.every((goal) => Number.isFinite(time(goal.occurred_at)));
  if (timed) {
    const list = [...goals].sort((a, b) => time(a.occurred_at) - time(b.occurred_at) || a.id - b.id);
    if (list.length >= 3 && time(list.at(-1).occurred_at) - time(list[0].occurred_at) < BULK_MS) return null;
    return list;
  }
  if (!goals.every((goal) => goal.minute != null)) return null;
  const list = [...goals].sort((a, b) => num(a.minute) - num(b.minute) || a.id - b.id);
  // Dos equipos marcando en el mismo minuto: no se sabe quién fue antes.
  if (list.some((goal, i) => i && num(list[i - 1].minute) === num(goal.minute) && list[i - 1].team_color !== goal.team_color)) return null;
  return list;
}

/** Color con el que jugó: el de sus goles y asistencias si es siempre el mismo; si no tiene, el de su entrada. */
function teamOf(match, goals, userId) {
  const colors = new Set(goals.filter((g) => num(g.user_id) === userId || num(g.assist_user_id) === userId).map((g) => g.team_color));
  if (colors.size > 1) return null;
  return [...colors][0] || (OTHER[match.team] ? match.team : null);
}

/**
 * Recorre el marcador de un partido y dice qué pasó con cada gol en el que
 * participó: { kind: 'winner'|'ahead'|'equalizer'|null, role, own, against }.
 * 'winner' = puso a su equipo por delante y ya no perdió la ventaja.
 * null si el partido no es fiable.
 */
export function readMatch(match, goals, userId) {
  if (!goals.length || goals.some((goal) => !OTHER[goal.team_color])) return null;
  const team = teamOf(match, goals, userId);
  const ordered = orderGoals(goals);
  if (!team || !ordered) return null;
  const total = ordered.filter((goal) => goal.team_color === team).length;
  const conceded = ordered.length - total;
  const result = total > conceded ? 'win' : total < conceded ? 'loss' : 'draw';
  if (match.result !== result) return null;

  let own = 0; let against = 0; let lastAhead = null;
  const steps = ordered.map((goal) => {
    const before = own - against;
    if (goal.team_color === team) own += 1; else against += 1;
    let kind = null;
    if (goal.team_color === team) {
      if (before === 0) kind = 'ahead';
      else if (before === -1) kind = 'equalizer';
    }
    const step = { goal, kind, own, against, before };
    if (kind === 'ahead') lastAhead = step;
    return step;
  });
  if (result === 'win' && lastAhead) lastAhead.kind = 'winner';
  return {
    team, own: total, against: conceded, result, steps,
    mine: steps
      .filter(({ goal }) => goal.team_color === team && (num(goal.user_id) === userId || num(goal.assist_user_id) === userId))
      .map(({ goal, before: _before, ...step }) => ({ ...step, role: num(goal.user_id) === userId ? 'goal' : 'assist', occurred_at: goal.occurred_at || null })),
  };
}

function buildDecisive(matches, reads) {
  const out = { goals: 0, assists: 0, winners: 0, ahead: 0, equalizers: 0, of_goals: 0, of_assists: 0, matches: 0 };
  let last = null;
  for (const match of matches) {
    const read = reads.get(match.match_id);
    if (!read) continue;
    out.matches += 1;
    for (const step of read.mine) {
      out[step.role === 'goal' ? 'of_goals' : 'of_assists'] += 1;
      if (!step.kind) continue;
      out[step.role === 'goal' ? 'goals' : 'assists'] += 1;
      out[{ winner: 'winners', ahead: 'ahead', equalizer: 'equalizers' }[step.kind]] += 1;
      if (!last) last = { match_id: match.match_id, title: match.title, starts_at: match.starts_at, kind: step.kind, role: step.role, own: step.own, against: step.against };
    }
  }
  const have = out.of_goals + out.of_assists;
  return have >= MIN_GOALS_DECISIVE ? { ...out, last } : { pending: { have, need: MIN_GOALS_DECISIVE } };
}

/** Tercio del partido (0, 1, 2) en el que cae una hora, o null si se apuntó fuera del partido. */
function thirdOf(match, at) {
  const length = num(match.duration_min) || 60;
  const minute = (time(at) - time(match.starts_at)) / 60000;
  if (!(minute >= 0 && minute <= length + 15)) return null;
  return Math.min(2, Math.floor((minute / length) * 3));
}

/** El tercio con más goles, o null si hay empate. */
const topThird = (thirds) => {
  const max = Math.max(...thirds);
  return thirds.filter((value) => value === max).length > 1 ? null : thirds.indexOf(max);
};

/** Sus paradas con el marcador que había en ese momento, o null si no se puede saber. */
export function savesInContext(match, read, saves, userId) {
  if (!read) return null;
  const mine = saves.filter((save) => num(save.user_id) === userId);
  const timed = [...mine.map((save) => save.occurred_at), ...read.steps.map(({ goal }) => goal.occurred_at)];
  if (!mine.length || timed.some((at) => thirdOf(match, at) == null)) return null;
  const at = mine.map((save) => time(save.occurred_at));
  if (at.length >= 3 && Math.max(...at) - Math.min(...at) < BULK_MS) return null; // apuntadas todas al acabar
  return at.map((when) => {
    const last = read.steps.filter(({ goal }) => time(goal.occurred_at) <= when).at(-1);
    return { at: when, diff: last ? last.own - last.against : 0 };
  });
}

/**
 * ¿Una parada suya sostuvo el resultado? 'win': ganó por un gol y paró después
 * del gol de la victoria. 'draw': empató y paró después del último gol. Encajar
 * ahí habría cambiado el resultado.
 */
export function savedResult(read, context) {
  if (!read || !context) return null;
  const margin = read.own - read.against;
  if (margin !== 0 && margin !== 1) return null;
  const key = margin === 1 ? read.steps.find((step) => step.kind === 'winner') : read.steps.at(-1);
  const saves = context.filter((save) => save.at > time(key.goal.occurred_at)).length;
  return saves ? { result: margin === 1 ? 'win' : 'draw', saves } : null;
}

const stateOf = (diff) => (diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'level');

/**
 * Apartado de portería, o null si no es portero. La app no guarda quién se puso
 * en cada partido: cuentan aquellos en los que paró algo y nadie de su equipo paró más.
 * scorers: goles que le ha marcado cada jugador (sin filtrar por privacidad).
 */
export function buildKeeper({ userId, matches, reads, saves, position, teamIds = new Map() }) {
  const savesOf = new Map();
  for (const save of saves) savesOf.set(num(save.match_id), [...(savesOf.get(num(save.match_id)) || []), save]);
  const played = matches.filter((match) => {
    if (num(match.saves) < 1) return false;
    const list = savesOf.get(match.match_id) || [];
    const own = list.find((save) => num(save.user_id) === userId)?.team_color || match.team;
    const others = new Map();
    for (const save of list) {
      if (num(save.user_id) === userId || save.team_color !== own) continue;
      const who = save.user_id || `g:${save.guest_player_name}`;
      others.set(who, (others.get(who) || 0) + 1);
    }
    return Math.max(0, ...others.values()) <= num(match.saves);
  });
  const isKeeper = position === 'goalkeeper' || (played.length >= 5 && played.length * 2 >= matches.length);
  if (!isKeeper) return null;
  if (played.length < MIN_KEEPER_MATCHES) return { pending: { have: played.length, need: MIN_KEEPER_MATCHES } };

  const total = played.reduce((sum, match) => sum + num(match.saves), 0);
  const known = played.filter((match) => reads.get(match.match_id));
  const conceded = known.reduce((sum, match) => sum + reads.get(match.match_id).against, 0);
  const knownSaves = known.reduce((sum, match) => sum + num(match.saves), 0);
  const thirds = [0, 0, 0];
  const states = { ahead: [0, 0], level: [0, 0], behind: [0, 0] }; // [paradas, goles encajados]
  const decided = { wins: 0, draws: 0 };
  const scorers = new Map();
  for (const match of known) {
    const read = reads.get(match.match_id);
    const against = read.steps.filter(({ goal }) => goal.team_color !== read.team);
    for (const { goal } of against) {
      const third = thirdOf(match, goal.occurred_at);
      if (third != null) thirds[third] += 1;
      const who = num(goal.user_id);
      // En propia puerta: quien marca es de su equipo.
      if (who && who !== userId && teamIds.get(`${match.match_id}:${who}`) !== read.team) scorers.set(who, (scorers.get(who) || 0) + 1);
    }
    const context = savesInContext(match, read, savesOf.get(match.match_id) || [], userId);
    if (!context) continue;
    for (const save of context) states[stateOf(save.diff)][0] += 1;
    for (const { before } of against) states[stateOf(before)][1] += 1;
    const kept = savedResult(read, context);
    if (kept) decided[kept.result === 'win' ? 'wins' : 'draws'] += 1;
  }
  const timedGoals = thirds.reduce((a, b) => a + b, 0);
  return {
    matches: played.length,
    saves: total,
    saves_per_match: round(total / played.length),
    best: Math.max(...played.map((match) => num(match.saves))),
    against: known.length >= MIN_KEEPER_MATCHES ? {
      matches: known.length,
      per_match: round(conceded / known.length),
      clean_sheets: known.filter((match) => reads.get(match.match_id).against === 0).length,
      save_rate: knownSaves + conceded ? Math.round((knownSaves / (knownSaves + conceded)) * 100) : null,
    } : null,
    decided,
    conceded_thirds: timedGoals >= MIN_CONCEDED ? { thirds, total: timedGoals, worst: topThird(thirds) } : null,
    states: Object.entries(states)
      .filter(([, [stopped, goals]]) => stopped + goals >= MIN_SHOTS)
      .map(([key, [stopped, goals]]) => ({ key, saves: stopped, shots: stopped + goals, rate: Math.round((stopped / (stopped + goals)) * 100) })),
    scorers: [...scorers.entries()].filter(([, goals]) => goals >= 2).map(([user_id, goals]) => ({ user_id, goals })).sort((a, b) => b.goals - a.goals || a.user_id - b.user_id),
  };
}

/** En qué parte del partido marca, solo con la hora real de cada gol. */
function buildMoments(matches, reads) {
  const thirds = [0, 0, 0];
  for (const match of matches) {
    const read = reads.get(match.match_id);
    if (!read) continue;
    for (const step of read.mine) {
      const third = step.role === 'goal' && step.occurred_at ? thirdOf(match, step.occurred_at) : null;
      if (third != null) thirds[third] += 1;
    }
  }
  const total = thirds.reduce((a, b) => a + b, 0);
  if (total < MIN_GOALS_MOMENTS) return { pending: { have: total, need: MIN_GOALS_MOMENTS } };
  return { thirds, total, best: topThird(thirds) };
}

const WEEKDAY = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long' });
const summary = (list) => {
  const wins = list.filter((match) => match.result === 'win').length;
  return {
    matches: list.length, wins, win_rate: Math.round((wins / list.length) * 100),
    contributions: round(list.reduce((sum, m) => sum + num(m.goals) + num(m.assists), 0) / list.length),
  };
};

/** El grupo (día o campo) donde más gana. Solo si de verdad mejora su media y hay con qué comparar. */
function bestGroup(matches, labelOf) {
  const decided = matches.filter((match) => match.result);
  const groups = new Map();
  for (const match of decided) {
    const label = labelOf(match);
    if (label) groups.set(label, [...(groups.get(label) || []), match]);
  }
  const valid = [...groups.entries()].filter(([, list]) => list.length >= MIN_MATCHES_PLACE).map(([label, list]) => ({ label, ...summary(list) }));
  if (valid.length < 2) return null;
  const overall = summary(decided);
  // Colchón de 2 de 4: un 3 de 3 no gana a un 9 de 10.
  const best = valid.sort((a, b) => (b.wins + 2) / (b.matches + 4) - (a.wins + 2) / (a.matches + 4) || b.matches - a.matches || a.label.localeCompare(b.label, 'es'))[0];
  return best.win_rate > overall.win_rate ? { ...best, overall_win_rate: overall.win_rate } : null;
}

function buildForm(matches, peers) {
  if (matches.length < MIN_MATCHES_FORM) return { pending: { have: matches.length, need: MIN_MATCHES_FORM } };
  const avg = (list, key) => round(list.reduce((sum, m) => sum + num(m[key]), 0) / list.length);
  const recent = matches.slice(0, RECENT_MATCHES);
  const before = matches.slice(RECENT_MATCHES);
  const enough = num(peers?.players) >= MIN_PEERS;
  const keys = ['goals', 'assists', 'saves'].filter((key) => matches.some((m) => num(m[key]) > 0));
  return {
    recent: recent.length,
    peers: enough ? { players: num(peers.players), position: peers.position } : null,
    items: keys.map((key) => ({ key, recent: avg(recent, key), before: avg(before, key), peers: enough ? round(num(peers[key])) : null })),
  };
}

const monthOf = (value) => { const p = partsInMadrid(value); return p ? `${p.year}-${p.month}` : null; };

function monthTotals(list) {
  return {
    matches: list.length,
    goals: list.reduce((sum, m) => sum + num(m.goals), 0),
    assists: list.reduce((sum, m) => sum + num(m.assists), 0),
    saves: list.reduce((sum, m) => sum + num(m.saves), 0),
    mvps: list.reduce((sum, m) => sum + (num(m.is_mvp) ? 1 : 0), 0),
    wins: list.filter((m) => m.result === 'win').length,
    draws: list.filter((m) => m.result === 'draw').length,
    losses: list.filter((m) => m.result === 'loss').length,
  };
}

/** Resumen de cada mes jugado, del más nuevo al más antiguo. previous: el mes natural anterior, si jugó. */
export function buildMonths(matches, reads, max = 12) {
  const byMonth = new Map();
  for (const match of matches) {
    const key = monthOf(match.starts_at);
    if (key) byMonth.set(key, [...(byMonth.get(key) || []), match]);
  }
  const previousKey = (key) => {
    const [y, m] = key.split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  };
  return [...byMonth.keys()].sort().reverse().slice(0, max).map((month) => {
    const list = byMonth.get(month);
    const weight = (m) => num(m.goals) * 2 + num(m.assists) * 2 + num(m.saves) + (num(m.is_mvp) ? 3 : 0) + (m.result === 'win' ? 1 : 0);
    const best = [...list].sort((a, b) => weight(b) - weight(a) || time(b.starts_at) - time(a.starts_at))[0];
    const previous = byMonth.get(previousKey(month));
    return {
      month, ...monthTotals(list),
      decisive: list.reduce((sum, m) => sum + (reads.get(m.match_id)?.mine.filter((step) => step.kind).length || 0), 0),
      best: weight(best) > 1 ? {
        match_id: best.match_id, title: best.title, starts_at: best.starts_at, result: best.result || null,
        goals: num(best.goals), assists: num(best.assists), saves: num(best.saves), is_mvp: Boolean(num(best.is_mvp)),
      } : null,
      previous: previous ? monthTotals(previous) : null,
    };
  });
}

export function readMatches(matches, goals, userId) {
  const byMatch = new Map();
  for (const goal of goals) byMatch.set(num(goal.match_id), [...(byMatch.get(num(goal.match_id)) || []), goal]);
  return new Map(matches.map((match) => [match.match_id, readMatch(match, byMatch.get(num(match.match_id)) || [], userId)]));
}

/** Partidos que se mandan a la app para los gráficos. */
export const MAX_SERIES = 400;

/**
 * Sus partidos uno a uno, del más antiguo al más nuevo, para dibujar los gráficos.
 * own/against/involved (goles de su equipo, encajados y en cuántos participó)
 * solo si el partido está bien apuntado; si no, null.
 */
export function buildSeries(matches, reads = new Map(), max = MAX_SERIES) {
  return matches.slice(0, max).reverse().map((match) => {
    const read = reads.get(match.match_id);
    return {
      match_id: match.match_id, title: match.title, field: match.field_name || null, starts_at: match.starts_at,
      month: monthOf(match.starts_at), weekday: WEEKDAY.format(new Date(match.starts_at)), result: match.result || null,
      goals: num(match.goals), assists: num(match.assists), saves: num(match.saves), is_mvp: Boolean(num(match.is_mvp)),
      own: read ? read.own : null, against: read ? read.against : null, involved: read ? read.mine.length : null,
    };
  });
}

/** Lo justo para la tarjeta de Inicio: su dato principal, cómo va últimamente y sus últimos partidos. */
export function buildReportSummary({ matches, position = null }) {
  const sum = (list, key) => list.reduce((total, m) => total + num(m[key]), 0);
  const keeper = position === 'goalkeeper' && sum(matches, 'saves') > 0;
  const value = (m) => (keeper ? num(m.saves) : num(m.goals) + num(m.assists));
  const avg = (list) => round(list.reduce((total, m) => total + value(m), 0) / list.length);
  const recent = matches.slice(0, RECENT_MATCHES);
  return {
    matches: matches.length,
    metric: keeper ? 'saves' : 'contributions',
    recent: recent.length ? { matches: recent.length, average: avg(recent) } : null,
    // Con menos partidos, comparar con "antes" no dice nada.
    before: matches.length >= MIN_MATCHES_FORM ? avg(matches.slice(RECENT_MATCHES)) : null,
    bars: matches.slice(0, 10).reverse().map((m) => ({ match_id: m.match_id, value: value(m), result: m.result || null })),
  };
}

/**
 * matches: los suyos ya jugados, del más nuevo al más antiguo.
 * goals: todos los goles apuntados en esos partidos. peers: medias de su posición en su sede.
 */
export function buildPlayerReport({ userId, matches, goals, peers = null, saves = [], position = null, teamIds }) {
  const reads = readMatches(matches, goals, userId);
  return {
    matches: matches.length,
    series: buildSeries(matches, reads),
    months: buildMonths(matches, reads),
    decisive: buildDecisive(matches, reads),
    moments: buildMoments(matches, reads),
    places: { weekday: bestGroup(matches, (m) => WEEKDAY.format(new Date(m.starts_at))), field: bestGroup(matches, (m) => m.field_name) },
    form: buildForm(matches, peers),
    keeper: buildKeeper({ userId, matches, reads, saves, position, teamIds }),
  };
}

/** Con quién se entiende: goles que le ha dado cada uno y los que él ha dado. */
export function countLinks(goals, userId) {
  const links = new Map();
  const entry = (id) => { if (!links.has(id)) links.set(id, { user_id: id, to_me: 0, from_me: 0 }); return links.get(id); };
  for (const goal of goals) {
    const scorer = num(goal.user_id); const assist = num(goal.assist_user_id);
    if (!scorer || !assist) continue;
    if (scorer === userId) entry(assist).to_me += 1;
    else if (assist === userId) entry(scorer).from_me += 1;
  }
  return [...links.values()].sort((a, b) => (b.to_me + b.from_me) - (a.to_me + a.from_me) || b.to_me - a.to_me || a.user_id - b.user_id);
}

const KIND_ORDER = ['winner', 'equalizer', 'ahead'];

/**
 * El dato del partido que solo ve un Plus, o null si no hay nada que contar.
 * previous: sus partidos anteriores a este, del más nuevo al más antiguo.
 */
export function matchHighlight({ match, read, previous = [], kept = null }) {
  const steps = (read?.mine || []).filter((step) => step.kind)
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.role === 'goal' ? 0 : 1) - (b.role === 'goal' ? 0 : 1) || b.own - a.own);
  const step = steps[0];
  if (step) {
    const what = step.role === 'goal' ? 'Tu gol' : 'Tu asistencia';
    const score = step.role === 'goal' ? ` del ${step.own}-${step.against}` : ` en el ${step.own}-${step.against}`;
    const text = {
      winner: `${what}${score} puso a tu equipo por delante hasta el final.`,
      equalizer: `${what}${score} empató el partido.`,
      ahead: `${what}${score} puso a tu equipo por delante.`,
    }[step.kind];
    return { kind: step.kind, title: step.kind === 'winner' ? 'Fuiste decisivo' : 'Cambiaste el marcador', text };
  }
  if (kept) {
    return {
      kind: 'saved', title: kept.result === 'win' ? 'Salvaste la victoria' : 'Salvaste el empate',
      text: `${kept.saves === 1 ? 'Hiciste una parada' : `Hiciste ${kept.saves} paradas`} después del ${kept.result === 'win' ? 'gol de la victoria, y ganasteis por uno' : 'último gol, y acabó en empate'}.`,
    };
  }
  if (previous.length >= 3) {
    for (const [key, label, never] of [['goals', 'goles', 'marcado tantos'], ['saves', 'paradas', 'hecho tantas'], ['assists', 'asistencias', 'dado tantas']]) {
      const value = num(match[key]);
      if (value >= 2 && value > Math.max(...previous.map((m) => num(m[key])))) {
        return { kind: 'record', title: 'Tu mejor marca', text: `${value} ${label}: nunca habías ${never} en un partido.` };
      }
    }
  }
  if (match.result === 'win') {
    let streak = 1;
    for (const item of previous) { if (item.result !== 'win') break; streak += 1; }
    if (streak >= 3) return { kind: 'streak', title: 'En racha', text: `Llevas ${streak} victorias seguidas.` };
  }
  return null;
}

/** Lo que ve quien no es Plus: un dato suyo de verdad. El resto no sale del servidor. */
export function buildTeaser(report, links = []) {
  const k = report.keeper;
  if (k && !k.pending) {
    const saved = k.decided.wins + k.decided.draws;
    if (saved) return { keeper: true, value: saved, text: saved === 1 ? 'partido se sostuvo hasta el final con paradas tuyas.' : 'partidos se sostuvieron hasta el final con paradas tuyas.' };
    return { keeper: true, value: k.saves, text: `paradas en ${k.matches} partidos en la portería.` };
  }
  const d = report.decisive;
  const total = num(d.goals) + num(d.assists);
  if (total) return { value: total, text: `${total === 1 ? 'de tus goles o asistencias ha empatado un partido o puesto' : 'de tus goles y asistencias han empatado un partido o puesto'} por delante a tu equipo.` };
  const partners = links.length;
  if (partners) return { value: partners, text: partners === 1 ? 'jugador con el que ya has fabricado goles.' : 'jugadores con los que ya has fabricado goles.' };
  if (report.matches) return { value: report.matches, text: report.matches === 1 ? 'partido ya cuenta para tu informe.' : 'partidos ya cuentan para tu informe.' };
  return null;
}

// ---------- antigüedad ----------

/** Meses de Plus que suben de nivel la carta. */
export const TENURE_TIERS = [3, 6, 12];

/** Tiempo total como Plus, juntando periodos que se pisan y sin contar las bajas. → { months, days, tier, next } */
export function plusTenure(periods, now = new Date()) {
  const list = periods
    .map((p) => ({ start: time(p.start), end: Math.min(Number.isFinite(time(p.end)) ? time(p.end) : Infinity, now.getTime()) }))
    .filter((p) => Number.isFinite(p.start) && p.end > p.start)
    .sort((a, b) => a.start - b.start);
  let total = 0; let reached = -Infinity;
  for (const p of list) {
    if (p.end <= reached) continue;
    total += p.end - Math.max(p.start, reached);
    reached = p.end;
  }
  // Como si hubiera sido seguido hasta hoy: así un alta del 14 de octubre cumple 3 meses el 14 de enero.
  const from = new Date(now.getTime() - total);
  let months = (now.getUTCFullYear() - from.getUTCFullYear()) * 12 + now.getUTCMonth() - from.getUTCMonth();
  const reachedOn = (n) => {
    const d = new Date(from);
    d.setUTCDate(1); d.setUTCMonth(from.getUTCMonth() + n);
    d.setUTCDate(Math.min(from.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d;
  };
  if (reachedOn(months) > now) months -= 1;
  const tier = TENURE_TIERS.filter((value) => months >= value).at(-1) || 0;
  const next = TENURE_TIERS.find((value) => months < value) || null;
  return { months, tier, next: next ? { months: next, on: reachedOn(next).toISOString() } : null };
}
