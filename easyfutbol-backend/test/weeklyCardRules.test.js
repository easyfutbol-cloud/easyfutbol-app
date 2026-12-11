import test from 'node:test';
import assert from 'node:assert/strict';
import { hasEventCover,
  cardForWeek, challengeMet, evaluateWeek, isKnownCardKey, positionForWeek, sedeForWeek, weekNumber,
} from '../src/services/weeklyCardRules.js';

const m = (over = {}) => ({ goals: 0, assists: 0, saves: 0, result: 'loss', conceded: null, ...over });

test('semanas: número y carta', () => {
  assert.equal(weekNumber('2027-01-04'), 1);
  assert.equal(weekNumber('2027-12-27'), 52);
  assert.equal(weekNumber('2028-01-03'), null);
  assert.equal(weekNumber('2027-01-05'), null); // no es lunes
  assert.deepEqual(cardForWeek('2027-01-04'), { key: '2027-w1', week: 1, legendary: true, welcome: false });
  assert.equal(cardForWeek('2027-01-11').legendary, false);
  assert.equal(cardForWeek('2027-04-19', 'asturias').key, '2027-w16-asturias');
  assert.equal(cardForWeek('2027-04-19', 'valladolid').key, '2027-w16-valladolid');
  assert.equal(cardForWeek('2027-04-19', 'otra').key, '2027-w16-valladolid');
  assert.equal(cardForWeek('2027-09-06', 'asturias').legendary, true); // Día de Asturias
  assert.equal(cardForWeek('2026-12-21'), null);
  assert.deepEqual(cardForWeek('2026-12-28'), { key: '2026-fin-de-ano', week: null, legendary: true, welcome: true });
});

test('claves válidas para ponérsela', () => {
  assert.equal(isKnownCardKey('2027-w1'), true);
  assert.equal(isKnownCardKey('2026-fin-de-ano'), true);
  assert.equal(isKnownCardKey('2026-hall-of-fame'), true);
  assert.equal(hasEventCover('2026-hall-of-fame'), true);
  assert.equal(isKnownCardKey('2027-w16-asturias'), true);
  assert.equal(isKnownCardKey('2027-w16'), false);
  assert.equal(isKnownCardKey('2027-w2-asturias'), false);
  assert.equal(isKnownCardKey('2027-w53'), false);
  assert.equal(isKnownCardKey("2027-w1' OR 1"), false);
});

test('retos por posición', () => {
  assert.equal(challengeMet('goalkeeper', m({ saves: 6 })), true);
  assert.equal(challengeMet('goalkeeper', m({ saves: 5 })), false);
  assert.equal(challengeMet('defender', m({ result: 'win', conceded: 3 })), true);
  assert.equal(challengeMet('defender', m({ result: 'win', conceded: 4 })), false);
  assert.equal(challengeMet('defender', m({ result: 'draw', conceded: 0 })), false);
  assert.equal(challengeMet('defender', m({ result: 'win', conceded: null })), false); // marcador no fiable
  assert.equal(challengeMet('midfielder', m({ assists: 2 })), true);
  assert.equal(challengeMet('midfielder', m({ assists: 1, goals: 5 })), false);
  assert.equal(challengeMet('forward', m({ goals: 3 })), true);
  assert.equal(challengeMet('forward', m({ goals: 2 })), false);
  assert.equal(challengeMet(null, m({ goals: 9 })), false);
});

test('ganar la carta de la semana', () => {
  const normal = cardForWeek('2027-01-11');
  const legendary = cardForWeek('2027-01-04');
  const welcome = cardForWeek('2026-12-28');
  assert.equal(evaluateWeek({ card: normal, matches: [] }).earned, false);
  assert.equal(evaluateWeek({ card: normal, matches: [m()] }).earned, false);
  assert.equal(evaluateWeek({ card: normal, matches: [m(), m()] }).via, 'two_matches');
  assert.equal(evaluateWeek({ card: normal, matches: [m({ goals: 3 })], position: 'forward' }).via, 'challenge');
  assert.equal(evaluateWeek({ card: normal, matches: [m({ goals: 3 })], position: 'goalkeeper' }).earned, false);
  // Las legendarias, como cualquier semana: 2 partidos o el reto
  assert.equal(evaluateWeek({ card: legendary, matches: [m()] }).earned, false);
  assert.equal(evaluateWeek({ card: legendary, matches: [m(), m()] }).via, 'two_matches');
  assert.equal(evaluateWeek({ card: legendary, matches: [m({ goals: 3 })], position: 'forward' }).via, 'challenge');
  assert.equal(evaluateWeek({ card: legendary, matches: [] }).matches_needed, 2);
  assert.equal(evaluateWeek({ card: welcome, matches: [], playedIn2026: true }).via, 'welcome');
  assert.equal(evaluateWeek({ card: welcome, matches: [], playedIn2026: false }).earned, false);
  assert.equal(evaluateWeek({ card: null, matches: [m(), m()] }).earned, false);
});

test('el cambio de posición cuenta desde el lunes siguiente', () => {
  const user = { position: 'forward', previous: 'defender', changedWeek: '2027-01-11' };
  assert.equal(positionForWeek(user, '2027-01-11'), 'defender');
  assert.equal(positionForWeek(user, '2027-01-18'), 'forward');
  // La primera vez que elige posición cuenta en el acto
  assert.equal(positionForWeek({ position: 'forward', previous: null, changedWeek: '2027-01-11' }, '2027-01-11'), 'forward');
  assert.equal(positionForWeek({ position: null }, '2027-01-11'), null);
});

test('sede de la carta: la del último partido', () => {
  assert.equal(sedeForWeek([
    { starts_at: '2027-04-20T18:00:00Z', location_id: 2 },
    { starts_at: '2027-04-19T18:00:00Z', location_id: 1 },
  ]), 'asturias');
  assert.equal(sedeForWeek([]), 'valladolid');
});

test('la carta de Fin de año se reparte desde el sábado 26 de diciembre a las 10:00 de Madrid', async () => {
  const { weeksToGrant, WELCOME_WEEK } = await import('../src/services/weeklyCardRules.js');
  assert.deepEqual(weeksToGrant('2026-12-21', '2026-12-14', new Date('2026-12-26T08:59:59Z')), ['2026-12-14', '2026-12-21']);
  assert.deepEqual(weeksToGrant('2026-12-21', '2026-12-14', new Date('2026-12-26T09:00:00Z')), ['2026-12-14', '2026-12-21', WELCOME_WEEK]);
  // Ya en su semana (y después) va por el camino normal, sin repetirla.
  assert.deepEqual(weeksToGrant(WELCOME_WEEK, '2026-12-21', new Date('2026-12-28T10:00:00Z')), ['2026-12-21', WELCOME_WEEK]);
  assert.deepEqual(weeksToGrant('2027-01-04', WELCOME_WEEK, new Date('2027-01-04T10:00:00Z')), [WELCOME_WEEK, '2027-01-04']);
});
