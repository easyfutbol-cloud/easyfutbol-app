// Hitos (antes "logros"): partidos, goles, asistencias, MVP y partidos
// especiales de la temporada. Cada hito alcanzado da sus EasyPoints una sola
// vez: queda apuntado en easypoints_ledger con source_key "hito:<CODE>", así
// que volver a evaluarlo nunca suma dos veces. La carta postpartido enseña
// los hitos que se cumplieron justo en ese partido.
import { ACHIEVEMENT_CATALOG, SEASON_START, getAchievementProgress } from './achievementCatalog.js';

export const MILESTONES = ACHIEVEMENT_CATALOG;

const ICON_BY_TYPE = {
  matches: 'calendar',
  goals: 'football',
  assists: 'swap-horizontal',
  mvps: 'star',
  best_goals_in_match: 'flame',
  best_assists_in_match: 'git-network',
  complete_player: 'flash',
};

export const milestoneKey = (code) => `hito:${code}`;

const isReached = (milestone, progress) => Number(progress?.[milestone.type] || 0) >= milestone.target;

/** Lo que se apunta en el libro de EasyPoints por cada hito alcanzado. */
export function milestoneCandidates(progress) {
  return MILESTONES
    .filter((milestone) => isReached(milestone, progress))
    .map((milestone) => ({
      amount: milestone.points,
      type: 'milestone',
      key: milestoneKey(milestone.code),
      description: `Hito: ${milestone.title}`,
    }));
}

/** Los hitos con su progreso, para la pantalla de Racha y retos. */
export function milestoneList(progress) {
  return MILESTONES.map((milestone) => {
    const raw = Number(progress?.[milestone.type] || 0);
    return {
      code: milestone.code,
      type: milestone.type,
      icon: ICON_BY_TYPE[milestone.type] || 'ribbon',
      title: milestone.title,
      description: milestone.description,
      reward: milestone.points,
      target: milestone.target,
      progress: Math.min(raw, milestone.target),
      completed: raw >= milestone.target,
    };
  });
}

/** Progreso de la temporada del jugador (todos sus partidos). */
export const getMilestoneProgress = (db, userId) => getAchievementProgress(db, userId);

/**
 * Hitos que el jugador cumplió justo en este partido: los alcanzados contando
 * el partido y no sin él. Se calcula siempre igual, se viera o no la carta.
 */
export async function milestonesReachedInMatch(db, { userId, matchId }) {
  const [[match]] = await db.query('SELECT id, starts_at FROM matches WHERE id = ? LIMIT 1', [matchId]);
  if (!match?.starts_at || new Date(match.starts_at) < new Date(SEASON_START.replace(' ', 'T'))) return [];
  const until = { startsAt: match.starts_at, matchId: match.id };
  const [before, after] = await Promise.all([
    getAchievementProgress(db, userId, { until: { ...until, inclusive: false } }),
    getAchievementProgress(db, userId, { until: { ...until, inclusive: true } }),
  ]);
  return MILESTONES
    .filter((milestone) => isReached(milestone, after) && !isReached(milestone, before))
    .map((milestone) => ({
      code: milestone.code,
      icon: ICON_BY_TYPE[milestone.type] || 'ribbon',
      title: milestone.title,
      reward: milestone.points,
    }));
}
