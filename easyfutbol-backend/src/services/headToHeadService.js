import { getFriendshipStatus } from './socialService.js';
import { buildHeadToHead } from './headToHeadRules.js';

// Color de cada jugador por partido. Con entradas de los dos colores (compró
// para otros sin asignarlas) no se sabe en cuál jugó → NULL.
const TEAMS_SQL = `SELECT i.match_id, CASE WHEN MIN(i.ticket_type)=MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
  FROM inscriptions i
  WHERE COALESCE(i.assigned_user_id,i.user_id)=? AND i.status IN ('confirmed','paid','active')
  GROUP BY i.match_id`;

/** Qué enseña `otherId` a `userId`: lo público de su perfil o, si son amigos, lo que comparte con amigos. */
export async function visibleStatsFor(db, userId, otherId) {
  const [[privacy]] = await db.query('SELECT visible_stats, show_stats_to_friends FROM user_social_privacy WHERE user_id=?', [otherId]);
  const publicStats = String(privacy?.visible_stats || '').split(',').map((key) => key.trim());
  const friendship = await getFriendshipStatus(db, userId, otherId);
  const asFriend = friendship.status === 'friends' && Number(privacy?.show_stats_to_friends ?? 1) === 1;
  return { goals: asFriend || publicStats.includes('goals'), assists: asFriend || publicStats.includes('assists') };
}

/** Goles que se han dado entre ellos (en esos partidos, o en todos). */
export async function assistLinks(db, userId, otherId, matchIds = null) {
  const [[row]] = await db.query(
    `SELECT COALESCE(SUM(user_id=? AND assist_user_id=?),0) AS to_me, COALESCE(SUM(user_id=? AND assist_user_id=?),0) AS from_me
     FROM match_live_events WHERE type='goal' AND ${matchIds ? 'match_id IN (?)' : 'user_id IN (?)'}`,
    [userId, otherId, otherId, userId, matchIds || [userId, otherId]]
  );
  return { to_me: Number(row.to_me), from_me: Number(row.from_me) };
}

export async function getHeadToHead(db, userId, otherId) {
  const [rows] = await db.query(
    `SELECT m.id AS match_id, m.title, m.starts_at,
            a.result AS my_result, b.result AS their_result, ta.team AS my_team, tb.team AS their_team,
            a.goals AS my_goals, b.goals AS their_goals, a.assists AS my_assists, b.assists AS their_assists
     FROM match_player_stats a
     JOIN match_player_stats b ON b.match_id=a.match_id AND b.user_id=?
     JOIN matches m ON m.id=a.match_id
     LEFT JOIN (${TEAMS_SQL}) ta ON ta.match_id=a.match_id
     LEFT JOIN (${TEAMS_SQL}) tb ON tb.match_id=a.match_id
     WHERE a.user_id=? AND m.starts_at<UTC_TIMESTAMP() AND COALESCE(m.status,'')<>'cancelled'`,
    [otherId, userId, otherId, userId]
  );
  const [people] = await db.query('SELECT id, name, avatar_url FROM users WHERE id IN (?,?)', [userId, otherId]);
  const person = (id) => {
    const found = people.find((item) => Number(item.id) === id);
    return found ? { user_id: id, name: found.name, avatar_url: found.avatar_url } : null;
  };
  const show = await visibleStatsFor(db, userId, otherId);
  let links = {};
  if (rows.length && show.goals && show.assists) {
    links = await assistLinks(db, userId, otherId, rows.map((item) => item.match_id));
  }
  return { me: person(userId), them: person(otherId), ...buildHeadToHead(rows, { show, links }) };
}
