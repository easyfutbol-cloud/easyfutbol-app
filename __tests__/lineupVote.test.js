import { closeLabel, firstPendingStep, lineupVoteState } from '../src/utils/lineupVote';

const cands = (n, from) => Array.from({ length: n }, (_, i) => ({ id: from + i, name: `J${from + i}` }));
const candidates = { portero: cands(1, 1), defensa: cands(5, 10), centrocampista: cands(4, 20), delantero: cands(4, 30) };
const now = new Date(2026, 11, 22, 10, 0);
const close = new Date(2026, 11, 23, 19, 0);
const data = (my_votes, extra = {}) => ({ poll: { id: 1, scheduled_close_at: close.toISOString() }, candidates, my_votes, ...extra });
const full = { portero: [1], defensa: [10, 11, 12], centrocampista: [20, 21], delantero: [30, 31] };

describe('lineupVoteState', () => {
  test('no poll, or already past its closing time, counts as closed', () => {
    expect(lineupVoteState({ poll: null }).phase).toBe('closed');
    expect(lineupVoteState(null).phase).toBe('closed');
    expect(lineupVoteState(data({}), new Date(2026, 11, 23, 19, 5)).phase).toBe('closed');
  });
  test('pending, partial and done', () => {
    expect(lineupVoteState(data({}), now)).toMatchObject({ phase: 'pending', voted: 0, total: 8 });
    expect(lineupVoteState(data({ portero: [1], defensa: [10, 11] }), now)).toMatchObject({ phase: 'partial', voted: 3, total: 8 });
    expect(lineupVoteState(data(full), now)).toMatchObject({ phase: 'done', voted: 8, total: 8 });
  });
  test('a position with few candidates does not block finishing', () => {
    const short = { ...candidates, delantero: cands(1, 30) };
    expect(lineupVoteState({ ...data({ ...full, delantero: [30] }), candidates: short }, now)).toMatchObject({ phase: 'done', total: 7 });
  });
  test('one face per position and the nomination', () => {
    const state = lineupVoteState(data({}, { my_nomination: { position_label: 'Delantero' } }), now);
    expect(state.faces.map((f) => f.id)).toEqual([1, 10, 20, 30]);
    expect(state.nomination.position_label).toBe('Delantero');
  });
});

test('firstPendingStep opens the vote where it was left', () => {
  expect(firstPendingStep({ candidates, votes: {} })).toBe(0);
  expect(firstPendingStep({ candidates, votes: { portero: [1], defensa: [10] } })).toBe(1);
  expect(firstPendingStep({ candidates, votes: full })).toBe(4);
});

test('closeLabel', () => {
  expect(closeLabel(close, now)).toBe('Cierra mañana a las 19:00');
  expect(closeLabel(close, new Date(2026, 11, 23, 9, 0))).toBe('Cierra hoy a las 19:00');
  expect(closeLabel(close, new Date(2026, 11, 21, 20, 0))).toBe('Cierra el miércoles a las 19:00');
  expect(closeLabel(close, new Date(2026, 11, 23, 18, 35))).toBe('Quedan 25 min');
  expect(closeLabel(close, new Date(2026, 11, 23, 19, 0))).toBeNull();
  expect(closeLabel(null, now)).toBeNull();
});
