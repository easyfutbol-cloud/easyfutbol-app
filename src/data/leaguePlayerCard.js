// Carta estilo FIFA de los jugadores de la liga. Usa la misma fórmula que la carta de
// EasyFutbol (easyfutbol-backend/src/services/playerCardService.js) con los datos de
// la liga, y devuelve la forma que espera components/profile/PlayerCard.
import { getPlayer, leagueOfTeam, playerStats } from './leaguePreviewData';

const MIN_MATCHES_FOR_CARD = 3;
// Topes por partido como en la app; la experiencia se mide contra las jornadas de la liga.
const CAPS = { gol: 1.5, asi: 1.2, par: 4, vic: 100, mvp: 0.4 };
const scale = (value, cap) => Math.round(45 + 54 * Math.sqrt(Math.min(1, Math.max(0, value) / cap)));

const WEIGHTS = {
  forward: { gol: 0.4, asi: 0.15, vic: 0.2, mvp: 0.15, exp: 0.1 },
  midfielder: { gol: 0.15, asi: 0.35, vic: 0.25, mvp: 0.15, exp: 0.1 },
  defender: { gol: 0.05, asi: 0.15, vic: 0.45, mvp: 0.2, exp: 0.15 },
  goalkeeper: { par: 0.5, vic: 0.25, mvp: 0.1, exp: 0.15 },
};
const POSITION_KEYS = { POR: 'goalkeeper', DEF: 'defender', MED: 'midfielder', DEL: 'forward' };
const LABELS = { gol: 'GOL', asi: 'ASI', par: 'PAR', vic: 'VIC', mvp: 'MVP', exp: 'EXP' };

const tierOf = (overall) => (overall >= 84 ? 'elite' : overall >= 72 ? 'gold' : overall >= 60 ? 'silver' : 'bronze');

function winsOf(player, league) {
  let wins = 0;
  league.finishedMatches.forEach((match) => {
    const side = match.homeId === player.teamId ? 'home' : match.awayId === player.teamId ? 'away' : null;
    if (!side) return;
    const lineup = match.lineups[side];
    const played = lineup.starters.some((item) => item.id === player.id) || lineup.bench.slice(0, 2).some((item) => item.id === player.id);
    const own = side === 'home' ? match.homeScore : match.awayScore;
    const other = side === 'home' ? match.awayScore : match.homeScore;
    if (played && own > other) wins += 1;
  });
  return wins;
}

export function leagueCardOf(playerId) {
  const player = getPlayer(playerId);
  if (!player) return null;
  const league = leagueOfTeam(player.teamId);
  const stats = playerStats[player.id];
  const matches = stats.played;
  const perMatch = (value) => (matches ? value / matches : 0);
  // En la liga no se cuentan paradas: al portero se le valora por lo poco que encaja.
  const keeperScore = matches ? Math.max(0, 3 - perMatch(stats.conceded)) + perMatch(stats.cleanSheets) * 2 : 0;
  const values = {
    gol: scale(perMatch(stats.goals), CAPS.gol),
    asi: scale(perMatch(stats.assists), CAPS.asi),
    par: player.position === 'POR' ? scale(keeperScore, CAPS.par) : 45,
    vic: matches ? scale((winsOf(player, league) / matches) * 100, CAPS.vic) : 45,
    mvp: scale(perMatch(stats.mvps), CAPS.mvp),
    exp: scale(matches, league.totalRounds),
  };
  const position = POSITION_KEYS[player.position] || 'midfielder';
  const overall = Math.round(Object.entries(WEIGHTS[position]).reduce((sum, [key, weight]) => sum + values[key] * weight, 0));
  return {
    overall,
    tier: tierOf(overall),
    position,
    provisional: matches < MIN_MATCHES_FOR_CARD,
    matches_played: matches,
    attributes: Object.keys(LABELS).map((key) => ({ key, label: LABELS[key], value: values[key] })),
  };
}

// Jugadores de una liga ordenados por media (sin cartas provisionales).
export function topCards(league, limit = 10) {
  return league.players
    .map((player) => ({ player: getPlayer(player.id), card: leagueCardOf(player.id) }))
    .filter((row) => !row.card.provisional)
    .sort((a, b) => b.card.overall - a.card.overall)
    .slice(0, limit);
}
