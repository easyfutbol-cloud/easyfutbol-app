// Reglas puras del cara a cara entre dos jugadores: reciben los partidos en
// los que coincidieron y devuelven el duelo. Sin SQL, para poder probarlas.
import { relationship } from './wrappedRules.js';

const num = (value) => Number(value || 0);
const LAST_MATCHES = 5;
const OPPOSITE = { win: 'loss', loss: 'win', draw: 'draw' };

/**
 * @param {Array} rows una fila por partido compartido:
 *   { match_id, title, starts_at, my_result, their_result, my_team, their_team,
 *     my_goals, their_goals, my_assists, their_assists }
 * @param {object} show { goals, assists } qué estadísticas enseña el otro
 * @param {object} links { to_me, from_me } goles que se han dado entre ellos
 */
export function buildHeadToHead(rows, { show = {}, links = {} } = {}) {
  const matches = rows.map((row) => {
    let relation = relationship({ team: row.my_team, result: row.my_result }, { team: row.their_team, result: row.their_result });
    // Si el acta contradice el color de la entrada (cambiaron de equipo en el campo), manda el acta.
    const decided = ['win', 'loss'];
    if (decided.includes(row.my_result) && decided.includes(row.their_result)) relation = row.my_result === row.their_result ? 'teammate' : 'rival';
    return { ...row, relation, result: row.my_result || (relation === 'rival' ? OPPOSITE[row.their_result] : relation === 'teammate' ? row.their_result : null) || null };
  }).sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at) || b.match_id - a.match_id);

  const count = (list, result) => list.filter((row) => row.result === result).length;
  const teammates = matches.filter((row) => row.relation === 'teammate');
  const rivals = matches.filter((row) => row.relation === 'rival');
  const sum = (key) => matches.reduce((total, row) => total + num(row[key]), 0);
  const decidedTogether = count(teammates, 'win') + count(teammates, 'draw') + count(teammates, 'loss');

  return {
    matches: matches.length,
    rivals: { matches: rivals.length, my_wins: count(rivals, 'win'), draws: count(rivals, 'draw'), their_wins: count(rivals, 'loss') },
    teammates: {
      matches: teammates.length,
      wins: count(teammates, 'win'),
      draws: count(teammates, 'draw'),
      losses: count(teammates, 'loss'),
      win_rate: decidedTogether ? Math.round((count(teammates, 'win') / decidedTogether) * 100) : null,
    },
    goals: show.goals ? { mine: sum('my_goals'), theirs: sum('their_goals') } : null,
    assists: show.assists ? { mine: sum('my_assists'), theirs: sum('their_assists') } : null,
    links: show.goals && show.assists ? { to_me: num(links.to_me), from_me: num(links.from_me) } : null,
    last_matches: matches.slice(0, LAST_MATCHES).map((row) => ({
      match_id: row.match_id, title: row.title, starts_at: row.starts_at, relation: row.relation, result: row.result,
    })),
  };
}
