import { getSeasonStatsForUsers } from './profileShareService.js';
import { computePlayerCard } from './playerCardService.js';
import { buildTeamDuel } from './teamDuelRules.js';

/** Duelo de los dos colores de un partido que aún no ha empezado, o null si no se puede hacer todavía. */
export async function getTeamDuel(db, matchId, userId) {
  const [[match]] = await db.query(
    "SELECT id, title, starts_at FROM matches WHERE id=? AND starts_at>UTC_TIMESTAMP() AND COALESCE(status,'')<>'cancelled'",
    [matchId]
  );
  if (!match) return null;
  // Los equipos salen de las entradas confirmadas de ahora mismo: si alguien cambia, cambia el duelo.
  const [rows] = await db.query(
    `SELECT u.id AS user_id, u.name, u.avatar_url, u.primary_position,
            CASE WHEN MIN(i.ticket_type)=MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
     FROM inscriptions i JOIN users u ON u.id=COALESCE(i.assigned_user_id,i.user_id)
     WHERE i.match_id=? AND i.status='confirmed'
     GROUP BY u.id, u.name, u.avatar_url, u.primary_position ORDER BY MIN(i.id)`,
    [matchId]
  );
  const stats = await getSeasonStatsForUsers(db, rows.map((row) => row.user_id));
  const players = rows.map((row) => {
    const season = stats.get(row.user_id);
    return { ...row, card: season ? computePlayerCard(season, row.primary_position) : null };
  });
  const duel = buildTeamDuel(players);
  if (!duel) return null;
  const mine = players.find((player) => Number(player.user_id) === Number(userId))?.team;
  return { match, my_team: ['white', 'black'].includes(mine) ? mine : null, ...duel };
}
