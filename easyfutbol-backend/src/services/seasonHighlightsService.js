import { activePlusSql } from './subscriptionService.js';
import { getSeasonStatsForUsers } from './profileShareService.js';
import { computePlayerCard, parseProfileSections } from './playerCardService.js';
import { equippedEditionExtras } from './weeklyCardService.js';
import { MATCH_LOCATION_ID_SQL, getUserSedeSlug } from './rankingScope.js';
import { assistLinks, visibleStatsFor } from './headToHeadService.js';
import { buildTops, pickBestPartner } from './seasonHighlightsRules.js';

const PLAYED = "m.starts_at<UTC_TIMESTAMP() AND COALESCE(m.status,'')<>'cancelled'";
// Color con el que jugó cada uno; con entradas de los dos colores no se sabe.
const TEAMS = `SELECT i.match_id, COALESCE(i.assigned_user_id,i.user_id) AS user_id,
    CASE WHEN MIN(i.ticket_type)=MAX(i.ticket_type) THEN MIN(i.ticket_type) END AS team
  FROM inscriptions i WHERE i.status IN ('confirmed','paid','active') AND i.match_id IN (?)
  GROUP BY i.match_id, COALESCE(i.assigned_user_id,i.user_id)`;

/** Partidos en el mismo equipo con cada jugador. Como en el cara a cara, el acta manda sobre el color. */
async function teammateTotals(db, userId) {
  const [mine] = await db.query(
    `SELECT a.match_id FROM match_player_stats a JOIN matches m ON m.id=a.match_id WHERE a.user_id=? AND a.result IN ('win','draw','loss') AND ${PLAYED}`,
    [userId]
  );
  if (!mine.length) return [];
  const ids = mine.map((row) => row.match_id);
  const [rows] = await db.query(
    `SELECT b.user_id AS other_user_id, COUNT(*) AS matches, SUM(a.result='win') AS wins
     FROM match_player_stats a
     JOIN match_player_stats b ON b.match_id=a.match_id AND b.user_id<>a.user_id
     LEFT JOIN (${TEAMS}) ta ON ta.match_id=a.match_id AND ta.user_id=a.user_id
     LEFT JOIN (${TEAMS}) tb ON tb.match_id=b.match_id AND tb.user_id=b.user_id
     WHERE a.user_id=? AND a.match_id IN (?)
       AND ((a.result IN ('win','loss') AND b.result=a.result)
         OR ((a.result='draw' OR b.result IS NULL) AND COALESCE(b.result,a.result)=a.result AND ta.team IN ('white','black') AND ta.team=tb.team))
       AND NOT EXISTS(SELECT 1 FROM user_blocks ub WHERE (ub.blocker_id=? AND ub.blocked_id=b.user_id) OR (ub.blocker_id=b.user_id AND ub.blocked_id=?))
     GROUP BY b.user_id`,
    [ids, ids, userId, ids, userId, userId]
  );
  return rows;
}

/** Datos para pintar la carta de un jugador; card es null si la tiene oculta en su perfil. */
async function cardPerson(db, userId, { own = false } = {}) {
  const [[user]] = await db.query(
    `SELECT u.id, u.name, u.nickname, u.avatar_url, u.shirt_number, u.primary_position, u.equipped_card_key, p.profile_sections,
            ${activePlusSql('u.id')} AS is_plus
     FROM users u LEFT JOIN user_social_privacy p ON p.user_id=u.id WHERE u.id=?`,
    [userId]
  );
  if (!user) return null;
  const visible = own || parseProfileSections(user.profile_sections).includes('card');
  const stats = visible ? (await getSeasonStatsForUsers(db, [userId])).get(userId) : null;
  return {
    user_id: userId, name: user.name, nickname: user.nickname, avatar_url: user.avatar_url, shirt_number: user.shirt_number,
    is_plus: Boolean(Number(user.is_plus)), equipped_card_key: visible ? user.equipped_card_key : null,
    card: stats ? { ...computePlayerCard(stats, user.primary_position), ...(await equippedEditionExtras(db, userId, user.equipped_card_key)) } : null,
  };
}

async function getPartner(db, userId) {
  const best = pickBestPartner(await teammateTotals(db, userId));
  if (!best) return null;
  const them = await cardPerson(db, best.user_id);
  if (!them) return null;
  const show = await visibleStatsFor(db, userId, best.user_id);
  return {
    me: await cardPerson(db, userId, { own: true }), them,
    matches: best.matches, wins: best.wins, win_rate: best.win_rate,
    links: show.goals && show.assists ? await assistLinks(db, userId, best.user_id) : null,
  };
}

async function getTops(db, userId) {
  const sede = (await getUserSedeSlug(db, userId)) || 'valladolid';
  const [rows] = await db.query(
    `SELECT mps.user_id, COUNT(*) AS matches, SUM(mps.goals) AS goals, SUM(mps.assists) AS assists, SUM(mps.saves) AS saves,
            SUM(mps.is_mvp) AS mvps, SUM(COALESCE(mps.result='win',0)) AS wins
     FROM match_player_stats mps JOIN matches m ON m.id=mps.match_id
     WHERE ${PLAYED} AND ${MATCH_LOCATION_ID_SQL}=? GROUP BY mps.user_id`,
    [sede === 'asturias' ? 2 : 1]
  );
  return { sede: sede === 'asturias' ? 'Asturias' : 'Valladolid', ...buildTops(rows, userId) };
}

/** Las dos partes son independientes: si una falla, la otra sale igual. */
export async function getSeasonHighlights(db, userId) {
  const safe = (promise, label) => promise.catch((error) => { console.error(`[season highlights ${label}]`, error?.message || error); return null; });
  const [partner, tops] = await Promise.all([safe(getPartner(db, userId), 'partner'), safe(getTops(db, userId), 'tops')]);
  return { partner, tops };
}
