// Perfil social v3: carta de jugador (media y atributos calculados de sus
// partidos), evolución mensual y los campos que el jugador personaliza
// (apodo, dorsal, bio, equipo, color y qué secciones enseña en qué orden).
import { containsOffensiveText, validatePublicName } from './publicNameModerationService.js';

// Secciones del perfil que el jugador puede ordenar u ocultar. Las de amistad
// (comparativa, partidos juntos, próximos partidos) van siempre al final.
export const PROFILE_SECTION_KEYS = ['card', 'evolution', 'form', 'stats', 'photos', 'showcase', 'reactions'];
// Sin elegir nada se ve lo de antes: carta y evolución son opt-in, igual que
// las estadísticas, porque dejan deducir goles y asistencias.
export const DEFAULT_PROFILE_SECTIONS = ['form', 'stats', 'photos', 'showcase', 'reactions'];
// Solo claves; los colores los pinta la app.
export const PROFILE_ACCENTS = ['orange', 'red', 'gold', 'green', 'sky', 'blue', 'purple', 'pink'];

export const MIN_MATCHES_FOR_CARD = 3;

export function parseProfileSections(raw) {
  if (raw === null || raw === undefined) return [...DEFAULT_PROFILE_SECTIONS];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  // 'comments' era la sección de comentarios, sustituida por las reacciones.
  return [...new Set(list.map((s) => String(s).trim()).map((s) => (s === 'comments' ? 'reactions' : s)))].filter((s) => PROFILE_SECTION_KEYS.includes(s));
}

const cleanText = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

/**
 * Valida lo que llega de la pantalla de edición. Solo se tocan los campos
 * presentes en el body; '' o null borra el valor.
 */
export function normalizeProfileCustomization(body = {}) {
  const values = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (has('nickname')) {
    const nickname = cleanText(body.nickname);
    if (!nickname) values.nickname = null;
    else {
      if (nickname.length > 24) return { ok: false, msg: 'El apodo puede tener como mucho 24 caracteres' };
      const check = validatePublicName(nickname);
      if (!check.ok) return { ok: false, msg: check.code === 'OFFENSIVE_PUBLIC_NAME' ? 'Ese apodo no está permitido' : 'El apodo debe tener al menos 2 caracteres' };
      values.nickname = check.name;
    }
  }
  if (has('shirt_number')) {
    const raw = body.shirt_number;
    if (raw === null || raw === '') values.shirt_number = null;
    else {
      const number = Number(raw);
      if (!Number.isInteger(number) || number < 1 || number > 99) return { ok: false, msg: 'El dorsal debe ser un número del 1 al 99' };
      values.shirt_number = number;
    }
  }
  if (has('bio')) {
    // La bio puede tener saltos de línea, pero sin párrafos vacíos de relleno.
    const bio = String(body.bio ?? '').trim().replace(/\n{3,}/g, '\n\n');
    if (bio.length > 160) return { ok: false, msg: 'La bio puede tener como mucho 160 caracteres' };
    if (bio && containsOffensiveText(bio)) return { ok: false, msg: 'La bio tiene palabras que no están permitidas' };
    values.bio = bio || null;
  }
  if (has('favorite_team')) {
    const team = cleanText(body.favorite_team);
    if (team.length > 40) return { ok: false, msg: 'El equipo puede tener como mucho 40 caracteres' };
    if (team && containsOffensiveText(team)) return { ok: false, msg: 'Ese equipo no está permitido' };
    values.favorite_team = team || null;
  }
  if (has('profile_accent')) {
    const accent = body.profile_accent || null;
    if (accent && !PROFILE_ACCENTS.includes(accent)) return { ok: false, msg: 'Color no válido' };
    values.profile_accent = accent;
  }
  if (has('profile_sections')) {
    if (!Array.isArray(body.profile_sections)) return { ok: false, msg: 'Secciones no válidas' };
    values.profile_sections = parseProfileSections(body.profile_sections).join(',');
  }
  return { ok: true, values };
}

// --- carta de jugador ---

// Cada atributo va de 45 (nada aún) a 99 (tope). La raíz cuadrada hace que
// los primeros goles suban más que los del jugador que ya está arriba.
const ATTRIBUTE_CAPS = { gol: 1.5, asi: 1.2, par: 5, vic: 100, mvp: 0.4, exp: 40 };
const scale = (value, cap) => Math.round(45 + 54 * Math.sqrt(Math.min(1, Math.max(0, value) / cap)));

const WEIGHTS = {
  forward: { gol: 0.4, asi: 0.15, vic: 0.2, mvp: 0.15, exp: 0.1 },
  midfielder: { gol: 0.15, asi: 0.35, vic: 0.25, mvp: 0.15, exp: 0.1 },
  defender: { gol: 0.05, asi: 0.15, vic: 0.45, mvp: 0.2, exp: 0.15 },
  goalkeeper: { par: 0.5, vic: 0.25, mvp: 0.1, exp: 0.15 },
  // Defensa con marcadores suficientes: pesa sobre todo lo poco que encaja su equipo.
  defender_conceded: { def: 0.5, vic: 0.2, exp: 0.15, mvp: 0.08, asi: 0.07 },
  default: { gol: 0.25, asi: 0.2, vic: 0.25, mvp: 0.15, exp: 0.15 },
};

const ATTRIBUTE_LABELS = { gol: 'GOL', asi: 'ASI', par: 'PAR', vic: 'VIC', mvp: 'MVP', exp: 'EXP', def: 'DEF' };
const BASE_ATTRIBUTES = ['gol', 'asi', 'par', 'vic', 'mvp', 'exp'];

// Con menos partidos con marcador, un defensa se puntúa como hasta ahora.
export const MIN_MATCHES_FOR_DEFENSE = 3;

// Lo normal en EasyFutbol es que un equipo encaje 5-6 goles por partido.
export const NORMAL_CONCEDED = 5.5;

/**
 * Nota de defensa (45-99): 84 si su equipo encaja lo normal; 4,4 puntos más o
 * menos por cada gol de diferencia (2 goles encajados ≈ 99). Se le suman 2
 * partidos normales para que pocos partidos no disparen la nota.
 */
export function defenseScore(defense) {
  const matches = Number(defense?.matches || 0);
  if (matches < MIN_MATCHES_FOR_DEFENSE) return null;
  const conceded = (Number(defense.conceded) + NORMAL_CONCEDED * 2) / (matches + 2);
  return Math.round(Math.min(99, Math.max(45, 84 + 4.4 * (NORMAL_CONCEDED - conceded))));
}

export function cardTier(overall) {
  if (overall >= 84) return 'elite';
  if (overall >= 72) return 'gold';
  if (overall >= 60) return 'silver';
  return 'bronze';
}

/** Valores de cada atributo y media sin redondear. */
function scoreCard(stats, position) {
  const matches = Number(stats?.matches_played || 0);
  const perMatch = (value) => (matches ? Number(value || 0) / matches : 0);
  const values = {
    gol: scale(perMatch(stats?.goals), ATTRIBUTE_CAPS.gol),
    asi: scale(perMatch(stats?.assists), ATTRIBUTE_CAPS.asi),
    par: scale(perMatch(stats?.saves), ATTRIBUTE_CAPS.par),
    vic: matches ? scale(Number(stats?.win_rate || 0), ATTRIBUTE_CAPS.vic) : 45,
    mvp: scale(perMatch(stats?.mvp_count), ATTRIBUTE_CAPS.mvp),
    exp: scale(matches, ATTRIBUTE_CAPS.exp),
  };
  const def = position === 'defender' ? defenseScore(stats?.defense) : null;
  if (def !== null) values.def = def;
  const weights = def !== null ? WEIGHTS.defender_conceded : (WEIGHTS[position] || WEIGHTS.default);
  // La carta tiene seis huecos: en un defensa, DEF sustituye a PAR.
  const keys = def !== null ? BASE_ATTRIBUTES.map((key) => (key === 'par' ? 'def' : key)) : BASE_ATTRIBUTES;
  const raw = Object.entries(weights).reduce((sum, [key, weight]) => sum + values[key] * weight, 0);
  return { matches, values, keys, raw };
}

/** stats: lo que devuelve getSeasonStats. position: users.primary_position. */
export function computePlayerCard(stats, position) {
  const { matches, values, keys, raw } = scoreCard(stats, position);
  const overall = Math.round(raw);
  return {
    overall,
    tier: cardTier(overall),
    position: position || null,
    provisional: matches < MIN_MATCHES_FOR_CARD,
    matches_played: matches,
    attributes: keys.map((key) => ({ key, label: ATTRIBUTE_LABELS[key], value: values[key] })),
  };
}

// --- la carta tras un partido: cuánto ha subido y qué falta para subir ---

export const TIER_ORDER = ['bronze', 'silver', 'gold', 'elite'];
export const TIER_THRESHOLDS = { silver: 60, gold: 72, elite: 84 };
const TIER_LABELS = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro', elite: 'Élite' };

/** Totales crudos (como getSeasonTotals) → lo que espera computePlayerCard. */
export function statsFromTotals(totals, defense = null) {
  const wins = Number(totals?.wins || 0);
  const decided = wins + Number(totals?.losses || 0) + Number(totals?.draws || 0);
  return {
    matches_played: Number(totals?.matches_played || 0),
    goals: Number(totals?.goals || 0),
    assists: Number(totals?.assists || 0),
    saves: Number(totals?.saves || 0),
    mvp_count: Number(totals?.mvp_count || 0),
    win_rate: decided ? Math.round((wins / decided) * 100) : 0,
    defense,
  };
}

/** Suma (sign 1) o resta (sign -1) un partido a los totales. */
export function applyMatch(totals, match, sign = 1) {
  const add = (key, value) => Math.max(0, Number(totals?.[key] || 0) + sign * Number(value || 0));
  return {
    matches_played: add('matches_played', 1),
    goals: add('goals', match.goals),
    assists: add('assists', match.assists),
    saves: add('saves', match.saves),
    mvp_count: add('mvp_count', match.is_mvp ? 1 : 0),
    wins: add('wins', match.result === 'win' ? 1 : 0),
    losses: add('losses', match.result === 'loss' ? 1 : 0),
    draws: add('draws', match.result === 'draw' ? 1 : 0),
  };
}

function applyDefense(defense, conceded, sign = 1) {
  if (!defense || conceded === null || conceded === undefined) return defense;
  const matches = Number(defense.matches) + sign;
  if (matches <= 0) return null;
  return { ...defense, matches, conceded: Math.max(0, Number(defense.conceded) + sign * Number(conceded)) };
}

// Pistas para subir, de menos a más esfuerzo. Todas son en victoria: solo se
// enseña lo que sube la media, nunca lo que la baja.
const NEXT_STEP_SCENARIOS = {
  forward: [
    ['win', 'Gana tu próximo partido', {}],
    ['win_goal', 'Gana y marca un gol', { goals: 1 }],
    ['win_goal_assist', 'Gana, marca y asiste', { goals: 1, assists: 1 }],
    ['win_two_goals', 'Gana y marca dos goles', { goals: 2 }],
    ['win_mvp', 'Gana, marca dos y sé el MVP', { goals: 2, is_mvp: true }],
  ],
  midfielder: [
    ['win', 'Gana tu próximo partido', {}],
    ['win_assist', 'Gana y da una asistencia', { assists: 1 }],
    ['win_goal_assist', 'Gana, marca y asiste', { goals: 1, assists: 1 }],
    ['win_mvp', 'Gana, asiste y sé el MVP', { assists: 1, is_mvp: true }],
  ],
  goalkeeper: [
    ['win', 'Gana tu próximo partido', {}],
    ['win_saves', 'Gana con 5 paradas', { saves: 5 }],
    ['win_more_saves', 'Gana con 8 paradas', { saves: 8 }],
    ['win_mvp', 'Gana con 8 paradas y sé el MVP', { saves: 8, is_mvp: true }],
  ],
  default: [
    ['win', 'Gana tu próximo partido', {}],
    ['win_assist', 'Gana y da una asistencia', { assists: 1 }],
    ['win_goal', 'Gana y marca un gol', { goals: 1 }],
    ['win_mvp', 'Gana y sé el MVP', { goals: 1, is_mvp: true }],
  ],
};

/** La primera forma (la más sencilla) de subir la media en el próximo partido, o null. */
export function nextStepHint(totals, defense, position, currentOverall) {
  const scenarios = NEXT_STEP_SCENARIOS[position] || NEXT_STEP_SCENARIOS.default;
  // En defensa se supone que el equipo encaja lo que suele encajar: ni premio ni castigo.
  const usualConceded = defense?.matches ? Number(defense.conceded) / Number(defense.matches) : null;
  for (const [key, text, extra] of scenarios) {
    const next = applyMatch(totals, { result: 'win', ...extra });
    const overall = computePlayerCard(statsFromTotals(next, applyDefense(defense, usualConceded)), position).overall;
    if (overall > currentOverall) return { key, text, overall };
  }
  return null;
}

/**
 * Carta antes y después de un partido (el último que ha jugado) y qué le falta.
 * Si la media no sube, "before" es igual que "after": la app nunca enseña una bajada.
 */
export function buildCardProgress({ totals, match, defense = null, concededThisMatch = null, position = null }) {
  const afterStats = statsFromTotals(totals, defense);
  const after = computePlayerCard(afterStats, position);
  const beforeTotals = applyMatch(totals, match, -1);
  const beforeCard = computePlayerCard(statsFromTotals(beforeTotals, applyDefense(defense, concededThisMatch, -1)), position);

  const unlocked = beforeCard.provisional && !after.provisional;
  const wentUp = !beforeCard.provisional && !after.provisional && after.overall > beforeCard.overall;
  const tierUp = wentUp && TIER_ORDER.indexOf(after.tier) > TIER_ORDER.indexOf(beforeCard.tier);
  const shownBefore = wentUp ? { overall: beforeCard.overall, tier: beforeCard.tier } : { overall: after.overall, tier: after.tier };

  return {
    before: { ...shownBefore, provisional: beforeCard.provisional },
    after,
    went_up: wentUp,
    tier_up: tierUp,
    unlocked,
    ...cardOutlookFor(after, afterStats, { totals, defense, position }),
  };
}

// Lo que le falta a una carta para subir: siempre en positivo.
function cardOutlookFor(card, stats, { totals, defense, position }) {
  const nextTier = TIER_ORDER[TIER_ORDER.indexOf(card.tier) + 1] || null;
  const raw = scoreCard(stats, position).raw;
  return {
    // Cuánto llevas del siguiente punto de media (0-1): la media sube al pasar de x,5.
    point_progress: card.provisional ? null : Math.round(Math.min(1, Math.max(0, raw - (card.overall - 0.5))) * 100) / 100,
    next_tier: nextTier && !card.provisional
      ? { tier: nextTier, label: TIER_LABELS[nextTier], at: TIER_THRESHOLDS[nextTier], points: TIER_THRESHOLDS[nextTier] - card.overall }
      : null,
    matches_to_card: card.provisional ? MIN_MATCHES_FOR_CARD - card.matches_played : 0,
    hint: card.provisional ? null : nextStepHint(totals, defense, position, card.overall),
  };
}

/** Qué le falta a tu carta de ahora para subir (para tu propio perfil). */
export function buildCardOutlook({ totals, defense = null, position = null }) {
  const stats = statsFromTotals(totals, defense);
  const card = computePlayerCard(stats, position);
  return { overall: card.overall, tier: card.tier, provisional: card.provisional, ...cardOutlookFor(card, stats, { totals, defense, position }) };
}

const LINEUP_CARD_POSITIONS = { portero: 'goalkeeper', defensa: 'defender', centrocampista: 'midfielder', delantero: 'forward' };

/**
 * Carta de un ganador del 8: misma media que en su perfil, pero con la posición
 * en la que ha ganado y sin atributos, para no dejar deducir goles ni asistencias.
 */
export function computeLineupCard(stats, primaryPosition, lineupPosition) {
  const { overall, tier, provisional, matches_played: matchesPlayed } = computePlayerCard(stats, primaryPosition);
  return {
    overall,
    tier,
    provisional,
    matches_played: matchesPlayed,
    position: LINEUP_CARD_POSITIONS[lineupPosition] || primaryPosition || null,
  };
}

// --- evolución mensual ---

const monthKey = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

/** Lista de los últimos `months` meses (YYYY-MM), del más antiguo al actual. */
export function lastMonthKeys(months, now = new Date()) {
  const keys = [];
  for (let i = months - 1; i >= 0; i -= 1) keys.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  return keys;
}

/**
 * Partidos, goles, asistencias y victorias por mes (meses sin partidos a 0).
 * Goles/asistencias/victorias van a null si el jugador no los enseña.
 */
export async function getMonthlyEvolution(db, userId, { months = 6, now = new Date(), show = {} } = {}) {
  const keys = lastMonthKeys(months, now);
  const [rows] = await db.query(
    `SELECT DATE_FORMAT(m.starts_at,'%Y-%m') AS month, COUNT(DISTINCT mps.match_id) AS matches_played,
            COALESCE(SUM(mps.goals),0) AS goals, COALESCE(SUM(mps.assists),0) AS assists,
            COALESCE(SUM(mps.result='win'),0) AS wins
     FROM match_player_stats mps JOIN matches m ON m.id = mps.match_id
     WHERE mps.user_id = ? AND m.starts_at >= ? AND m.starts_at < ?
     GROUP BY DATE_FORMAT(m.starts_at,'%Y-%m')`,
    [userId, `${keys[0]}-01`, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))]
  );
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return keys.map((month) => {
    const row = byMonth.get(month);
    return {
      month,
      matches_played: Number(row?.matches_played || 0),
      goals: show.goals ? Number(row?.goals || 0) : null,
      assists: show.assists ? Number(row?.assists || 0) : null,
      wins: show.wins ? Number(row?.wins || 0) : null,
    };
  });
}
