import test from 'node:test';
import assert from 'node:assert/strict';
import { hasEventCover, plusCardChanges,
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
  assert.equal(isKnownCardKey('2026-nicaragua'), true);
  assert.equal(hasEventCover('2026-nicaragua'), true);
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

test('club cards: one slot per card, never a Monday, never another special slot', async () => {
  const { CLUB_CARDS, CLUB_CARD_KEYS, CARD_TITLES, FOUNDERS_SLOT, HOF_SLOT, isKnownCardKey } = await import('../src/services/weeklyCardRules.js');
  assert.equal(CLUB_CARDS.length, 13);
  const slots = CLUB_CARDS.map((c) => c.slot);
  assert.equal(new Set(slots).size, slots.length);
  for (const slot of slots) {
    assert.notEqual(new Date(`${slot}T12:00:00Z`).getUTCDay(), 1, slot);
    assert.ok(slot !== FOUNDERS_SLOT && slot !== HOF_SLOT);
  }
  for (const key of CLUB_CARD_KEYS) {
    assert.ok(CARD_TITLES[key], key);
    assert.ok(isKnownCardKey(key), key);
  }
  // Sin carta: 200 partidos y 200 paradas.
  assert.ok(!CLUB_CARD_KEYS.has('2026-club-matches-200'));
  assert.ok(!CLUB_CARD_KEYS.has('2026-club-saves-200'));
  assert.ok(CLUB_CARD_KEYS.has('2026-club-goals-200'));
});

test('clubCardsDue gives every reached tier with a design, minus the owned ones', async () => {
  const { clubCardsDue } = await import('../src/services/weeklyCardRules.js');
  const totals = new Map([
    [1, { matches: 230, goals: 60, mvps: 9, saves: 0 }],
    [2, { matches: 24, goals: 0, mvps: 10, saves: 120 }],
  ]);
  const keys = (list, id) => list.filter((d) => d.user_id === id).map((d) => d.key);
  const due = clubCardsDue(totals);
  assert.deepEqual(keys(due, 1), ['2026-club-matches-25', '2026-club-matches-50', '2026-club-matches-100', '2026-club-goals-25', '2026-club-goals-50']);
  assert.deepEqual(keys(due, 2), ['2026-club-mvps-10', '2026-club-saves-25', '2026-club-saves-50', '2026-club-saves-100']);
  assert.equal(due.find((d) => d.key === '2026-club-goals-50').value, 60);
  const later = clubCardsDue(totals, new Set(['1:2026-club-matches-25', '2:2026-club-saves-25']));
  assert.ok(!keys(later, 1).includes('2026-club-matches-25'));
  assert.ok(!keys(later, 2).includes('2026-club-saves-25'));
  assert.equal(later.length, due.length - 2);
});

test('carta Plus: se da a los Plus que no la tienen y se quita a quien ya no es Plus', () => {
  assert.equal(isKnownCardKey('2026-plus'), true);
  assert.equal(hasEventCover('2026-plus'), true);
  assert.deepEqual(plusCardChanges([3, 1, 2], [2, 5]), { grant: [1, 3], revoke: [5] });
  assert.deepEqual(plusCardChanges(['7'], [7]), { grant: [], revoke: [] });
  assert.deepEqual(plusCardChanges([], [4]), { grant: [], revoke: [4] });
});

test('Hall of Fame: temporada en juego, número libre y carta al día', async () => {
  const { HOF_SEASONS, currentHofSeason, hasEventCover, isKnownCardKey, nextHofNumber, sameHof, CARD_TITLES } = await import('../src/services/weeklyCardRules.js');
  assert.equal(currentHofSeason(new Date('2026-12-31T22:59:59Z')).year, 2026);
  assert.equal(currentHofSeason(new Date('2026-12-31T23:00:00Z')).year, 2027);
  assert.equal(currentHofSeason(new Date('2028-02-01T00:00:00Z')).year, 2027);
  assert.equal(new Set(HOF_SEASONS.map((s) => s.slot)).size, HOF_SEASONS.length);
  for (const { key, slot } of HOF_SEASONS) {
    assert.ok(isKnownCardKey(key) && hasEventCover(key) && CARD_TITLES[key]);
    assert.notEqual(new Date(`${slot}T12:00:00Z`).getUTCDay(), 1);
  }
  assert.equal(nextHofNumber([1, 2, 5], false), 6);
  assert.equal(nextHofNumber([1, 2, 5], true), 3);
  assert.equal(nextHofNumber([], false), 1);
  const hof = { totals: { goals: 2, matches: 1 }, records: [{ key: 'goals', value: 2, place: null }] };
  assert.ok(sameHof(hof, { totals: { matches: 1, goals: 2 }, records: [{ place: null, value: 2, key: 'goals' }] }));
  assert.ok(!sameHof(hof, { ...hof, records: [] }));
});
