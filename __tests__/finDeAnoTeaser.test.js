// Adelanto de la carta de Fin de año: fases, pistas y cuenta atrás (hora de Madrid).
const { teaserPhase, unlockedClues, countdownText, TEASER_REVEAL_AT, WELCOME_RELEASE_AT } = require('../src/components/profile/finDeAnoTeaserDates');

describe('adelanto Fin de año', () => {
  it('silueta hasta el 20 de diciembre a medianoche, diseño hasta el 26 a las 10:00, luego nada', () => {
    expect(teaserPhase(Date.parse('2026-12-11T10:00:00Z'))).toBe('mystery');
    expect(teaserPhase(Date.parse('2026-12-19T22:59:59Z'))).toBe('mystery');
    expect(teaserPhase(Date.parse('2026-12-19T23:00:00Z'))).toBe('preview');
    expect(teaserPhase(Date.parse('2026-12-26T08:59:59Z'))).toBe('preview');
    expect(teaserPhase(Date.parse('2026-12-26T09:00:00Z'))).toBeNull();
  });
  it('una pista nueva cada dos días desde el 11', () => {
    expect(unlockedClues(Date.parse('2026-12-10T22:00:00Z'))).toHaveLength(0);
    expect(unlockedClues(Date.parse('2026-12-11T08:00:00Z'))).toHaveLength(1);
    expect(unlockedClues(Date.parse('2026-12-15T08:00:00Z'))).toHaveLength(3);
    expect(unlockedClues(TEASER_REVEAL_AT - 1)).toHaveLength(5);
  });
  it('cuenta atrás', () => {
    expect(countdownText(TEASER_REVEAL_AT, TEASER_REVEAL_AT - ((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000))).toBe('2d 3h 4m');
    expect(countdownText(WELCOME_RELEASE_AT, WELCOME_RELEASE_AT - 65000, true)).toBe('1m 05s');
    expect(countdownText(WELCOME_RELEASE_AT, WELCOME_RELEASE_AT + 5000)).toBe('0m');
  });
});
