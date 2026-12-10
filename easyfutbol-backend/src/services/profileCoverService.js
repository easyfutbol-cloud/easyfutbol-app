// Números de carrera con los que se ganan las portadas (ver profileCoverRules.js).
// Se calculan al consultar: no hay que guardar desbloqueos ni rellenar nada,
// y los jugadores que ya cumplen la regla las tienen desde el primer día.
import { getProfileStreak, getSeasonTotals } from './profileShareService.js';
import { getLineupRecord } from './weeklyLineupService.js';

export async function getCoverMetrics(db, userId) {
  const [totals, streak, lineup, [[awards]]] = await Promise.all([
    getSeasonTotals(db, userId),
    getProfileStreak(db, userId),
    getLineupRecord(db, userId).catch((error) => {
      console.error('[cover metrics lineup]', error?.message || error);
      return { wins: 0 };
    }),
    db.query('SELECT COUNT(*) AS c FROM weekly_awards WHERE user_id = ?', [userId]),
  ]);
  return {
    matches_played: totals.matches_played,
    goals: totals.goals,
    assists: totals.assists,
    saves: totals.saves,
    mvp_count: totals.mvp_count,
    best_streak: Number(streak?.best || 0),
    lineup_wins: Number(lineup?.wins || 0),
    weekly_awards: Number(awards?.c || 0),
  };
}

/** Claves de las cartas del álbum que tiene el jugador. */
export async function getOwnedCardKeys(db, userId) {
  const [rows] = await db.query('SELECT card_key FROM user_weekly_cards WHERE user_id = ? ORDER BY week_start', [userId]);
  return rows.map((row) => row.card_key);
}
