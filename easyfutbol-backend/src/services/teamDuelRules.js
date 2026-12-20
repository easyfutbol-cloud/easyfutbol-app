// Duelo de equipos antes del partido: media de las cartas de cada color. Solo
// salen medias del equipo, nunca la carta de un jugador (puede tenerla oculta).
export const MIN_RATED_PER_TEAM = 3;
// PAR y DEF no: cada jugador lleva una u otra según su posición.
const KEYS = [['gol', 'GOL'], ['asi', 'ASI'], ['vic', 'VIC'], ['mvp', 'MVP'], ['exp', 'EXP']];
const average = (values) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

/**
 * players: [{ user_id, name, avatar_url, team: 'white'|'black'|null, card }]
 * → { white, black } o null si algún equipo no llega a 3 jugadores con media.
 */
export function buildTeamDuel(players) {
  const side = (team) => {
    const members = players.filter((player) => player.team === team);
    const cards = members.map((player) => player.card).filter((card) => card && !card.provisional && Number(card.overall) > 0);
    if (cards.length < MIN_RATED_PER_TEAM) return null;
    const value = (card, key) => Number(card.attributes.find((item) => item.key === key)?.value || 45);
    return {
      players: members.map(({ user_id, name, avatar_url }) => ({ user_id, name, avatar_url })),
      rated: cards.length,
      card: {
        overall: average(cards.map((card) => Number(card.overall))),
        provisional: false,
        attributes: KEYS.map(([key, label]) => ({ key, label, value: average(cards.map((card) => value(card, key))) })),
      },
    };
  };
  const white = side('white');
  const black = side('black');
  return white && black ? { white, black } : null;
}
