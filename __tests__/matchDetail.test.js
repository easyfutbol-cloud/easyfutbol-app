const { capitalizeFirst, countdownLabel, groupByTeam, myTicketsLabel, pickAvailableShirt } = require('../src/utils/matchDetail');

const NOW = new Date(2026, 11, 21, 12, 0);
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe('countdownLabel', () => {
  test('minutes, today, tomorrow, days', () => {
    expect(countdownLabel(at(21, 12, 40), 60, NOW)).toBe('Empieza en 40 min');
    expect(countdownLabel(at(21, 20), 60, NOW)).toMatch(/^Hoy a las 20:00$/);
    expect(countdownLabel(at(22, 9), 60, NOW)).toMatch(/^Mañana a las 0?9:00$/);
    expect(countdownLabel(at(24, 9), 60, NOW)).toBe('Empieza en 3 días');
  });
  test('playing and finished', () => {
    expect(countdownLabel(at(21, 11, 30), 60, NOW)).toBe('En juego');
    expect(countdownLabel(at(21, 10, 30), 60, NOW)).toBe('Terminado');
    expect(countdownLabel('nope', 60, NOW)).toBe('');
  });
});

test('myTicketsLabel', () => {
  expect(myTicketsLabel(['white'])).toBe('Camiseta blanca · 1 plaza');
  expect(myTicketsLabel(['black', 'black'])).toBe('Camiseta negra · 2 plazas');
  expect(myTicketsLabel(['white', 'black'])).toBe('2 plazas · blanca y negra');
  expect(myTicketsLabel([])).toBe('');
});

test('groupByTeam splits by shirt, mixed in both, friends first', () => {
  const players = [
    { key: 1, ticketColor: 'white' },
    { key: 2, ticketColor: 'white', isFriend: true },
    { key: 3, ticketColor: 'black' },
    { key: 4, ticketColor: 'mixed' },
    { key: 5, ticketColor: 'orange' },
  ];
  const teams = groupByTeam(players);
  expect(teams.white.map((p) => p.key)).toEqual([2, 1, 4]);
  expect(teams.black.map((p) => p.key)).toEqual([3, 4]);
  expect(teams.other.map((p) => p.key)).toEqual([5]);
});

test('pickAvailableShirt switches only when the chosen colour is full', () => {
  expect(pickAvailableShirt('white', 0, 2)).toBe('black');
  expect(pickAvailableShirt('white', 1, 2)).toBe('white');
  expect(pickAvailableShirt('black', 2, 0)).toBe('white');
  expect(pickAvailableShirt('white', 0, 0)).toBe('white');
  expect(pickAvailableShirt('white', undefined, 0)).toBe('white');
});

test('capitalizeFirst keeps the rest lowercase', () => {
  expect(capitalizeFirst('miércoles, 23 de diciembre')).toBe('Miércoles, 23 de diciembre');
});

describe('positions', () => {
  const { positionShort, positionSummary } = require('../src/utils/matchDetail');
  test('short labels', () => {
    expect(positionShort('goalkeeper')).toBe('POR');
    expect(positionShort('forward')).toBe('DEL');
    expect(positionShort(null)).toBeNull();
    expect(positionShort('striker')).toBeNull();
  });
  test('summary in pitch order, unknown positions ignored', () => {
    const team = [{ position: 'forward' }, { position: 'defender' }, { position: 'forward' }, { position: null }, { position: 'goalkeeper' }];
    expect(positionSummary(team).text).toBe('1 POR · 1 DEF · 2 DEL');
    expect(positionSummary(team).noGoalkeeper).toBe(false);
  });
  test('warns about no goalkeeper only with enough known positions', () => {
    expect(positionSummary([{ position: 'forward' }, { position: 'forward' }, { position: 'defender' }]).noGoalkeeper).toBe(false);
    expect(positionSummary([{ position: 'forward' }, { position: 'forward' }, { position: 'defender' }, { position: 'midfielder' }]).noGoalkeeper).toBe(true);
    expect(positionSummary([]).text).toBe('');
  });
});
