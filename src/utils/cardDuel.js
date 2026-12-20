// Duelo de cartas: se comparan los atributos que tienen las dos (un defensa
// lleva DEF donde otros llevan PAR) y, al final, la media. Cada uno es un asalto.
import { ATTRIBUTE_NAMES } from './profileTheme';

const winnerOf = (mine, theirs) => (mine === theirs ? null : mine > theirs ? 'me' : 'them');

export function canDuel(card) {
  return Boolean(card && !card.provisional && Number(card.overall) > 0 && card.attributes?.length);
}

/**
 * { rounds: [{ key, label, mine, theirs, winner, score: { me, them } }], score, winner, byOverall }
 * Gana quien se lleva más asaltos; si empatan, la media; si también es igual, empate (winner null).
 */
export function buildCardDuel(myCard, theirCard) {
  const theirValues = Object.fromEntries((theirCard.attributes || []).map((item) => [item.key, Number(item.value)]));
  const pairs = (myCard.attributes || [])
    .filter((item) => Number.isFinite(theirValues[item.key]))
    .map((item) => ({ key: item.key, label: ATTRIBUTE_NAMES[item.key] || item.label, mine: Number(item.value), theirs: theirValues[item.key] }));
  pairs.push({ key: 'overall', label: 'Media', mine: Number(myCard.overall), theirs: Number(theirCard.overall) });

  const score = { me: 0, them: 0 };
  const rounds = pairs.map((pair) => {
    const winner = winnerOf(pair.mine, pair.theirs);
    if (winner) score[winner] += 1;
    return { ...pair, winner, score: { ...score } };
  });
  const byRounds = winnerOf(score.me, score.them);
  const overall = winnerOf(Number(myCard.overall), Number(theirCard.overall));
  return { rounds, score, winner: byRounds || overall, byOverall: !byRounds && Boolean(overall) };
}

export function duelResultText({ winner, byOverall, score }, rivalName) {
  const total = `${Math.max(score.me, score.them)}-${Math.min(score.me, score.them)}`;
  if (!winner) return { title: '¡EMPATE!', sub: 'Vuestras cartas están igualadas' };
  const how = byOverall ? 'Empate en asaltos: decide la media' : `Por ${total} en asaltos`;
  return winner === 'me' ? { title: '¡GANA TU CARTA!', sub: how } : { title: `GANA ${String(rivalName).toUpperCase()}`, sub: how };
}
