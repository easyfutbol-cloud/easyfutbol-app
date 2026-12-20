import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTops, pickBestPartner } from '../src/services/seasonHighlightsRules.js';
import { buildTeamDuel } from '../src/services/teamDuelRules.js';

test('la pareja ideal premia ganar mucho juntos, no un 4 de 4', () => {
  const best = pickBestPartner([
    { other_user_id: 2, matches: '4', wins: '4' },
    { other_user_id: 3, matches: '16', wins: '14' },
    { other_user_id: 4, matches: '3', wins: '3' },
  ]);
  assert.equal(best.user_id, 3);
  assert.equal(best.win_rate, 88);
});

test('sin suficientes partidos, o perdiendo más que ganando, no hay pareja', () => {
  assert.equal(pickBestPartner([{ other_user_id: 2, matches: 3, wins: 3 }, { other_user_id: 3, matches: 10, wins: 4 }]), null);
  assert.equal(pickBestPartner([]), null);
});

const sede = (n) => Array.from({ length: n }, (_, i) => ({ user_id: i + 1, matches: 5, goals: n - i, assists: i, saves: 0, mvps: 0, wins: 2 }));

test('solo salen las buenas noticias, con posición y porcentaje', () => {
  const { players, items } = buildTops(sede(50), 4);
  assert.equal(players, 50);
  assert.deepEqual(items.find((i) => i.key === 'goals'), { key: 'goals', value: 47, position: 4, percent: 8 });
  assert.equal(items.some((i) => i.key === 'assists'), false);
  assert.equal(items.some((i) => i.key === 'saves'), false);
});

test('con pocos jugadores o pocos partidos no se enseña ningún top', () => {
  assert.deepEqual(buildTops(sede(10), 1).items, []);
  assert.deepEqual(buildTops([...sede(30), { user_id: 99, matches: 2, goals: 100 }], 99).items, []);
});

const card = (overall, gol) => ({ overall, provisional: false, attributes: [{ key: 'gol', value: gol }, { key: 'def', value: 99 }] });
const squad = (team, overalls, from) => overalls.map((o, i) => ({ user_id: from + i, name: `J${from + i}`, team, card: o ? card(o, o) : null, email: 'x' }));

test('el duelo de equipos hace la media solo de quien ya tiene media', () => {
  const duel = buildTeamDuel([...squad('white', [80, 70, 75, null], 1), ...squad('black', [60, 60, 61], 10), ...squad(null, [99], 20)]);
  assert.equal(duel.white.card.overall, 75);
  assert.equal(duel.white.rated, 3);
  assert.equal(duel.white.players.length, 4);
  assert.equal(duel.black.card.attributes[0].value, 60);
  assert.deepEqual(Object.keys(duel.white.players[0]), ['user_id', 'name', 'avatar_url']);
});

test('con menos de 3 jugadores con media en un equipo no hay duelo', () => {
  assert.equal(buildTeamDuel([...squad('white', [80, 70], 1), ...squad('black', [60, 60, 60], 10)]), null);
});
