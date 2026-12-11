// Adelanto de la carta de Fin de año: fases, pistas y cuenta atrás (hora de Madrid).
const { teaserPhase, unlockedPieces, nextPiece, welcomeLine, countdownText, TEASER_REVEAL_AT, WELCOME_RELEASE_AT } = require('../src/components/profile/finDeAnoTeaserDates');

describe('adelanto Fin de año', () => {
  it('silueta hasta el 20 de diciembre a medianoche, diseño hasta el 26 a las 10:00, luego nada', () => {
    expect(teaserPhase(Date.parse('2026-12-11T10:00:00Z'))).toBe('mystery');
    expect(teaserPhase(Date.parse('2026-12-19T22:59:59Z'))).toBe('mystery');
    expect(teaserPhase(Date.parse('2026-12-19T23:00:00Z'))).toBe('preview');
    expect(teaserPhase(Date.parse('2026-12-26T08:59:59Z'))).toBe('preview');
    expect(teaserPhase(Date.parse('2026-12-26T09:00:00Z'))).toBeNull();
  });
  it('un trozo nuevo cada dos días desde el 11', () => {
    expect(unlockedPieces(Date.parse('2026-12-10T22:00:00Z'))).toHaveLength(0);
    expect(unlockedPieces(Date.parse('2026-12-11T08:00:00Z'))).toHaveLength(1);
    expect(unlockedPieces(Date.parse('2026-12-15T08:00:00Z'))).toHaveLength(3);
    expect(unlockedPieces(TEASER_REVEAL_AT - 1)).toHaveLength(5);
    expect(nextPiece(Date.parse('2026-12-15T08:00:00Z')).day).toBe('17 dic');
    expect(nextPiece(TEASER_REVEAL_AT - 1)).toBeNull();
  });
  it('frase personal según si ya ha jugado en 2026', () => {
    expect(welcomeLine(null)).toBeNull();
    expect(welcomeLine({ eligible: true, matches_played: 14 })).toBe('Ya es tuya: has jugado 14 partidos en 2026. Te llega el 26 de diciembre.');
    expect(welcomeLine({ eligible: true, matches_played: 1 }, true)).toBe('Ya es tuya: 1 partido en 2026.');
    expect(welcomeLine({ eligible: false, matches_played: 0, last_day: '2027-01-03' })).toBe('Juega un partido antes del 3 de enero y será tuya.');
  });
  it('cuenta atrás', () => {
    expect(countdownText(TEASER_REVEAL_AT, TEASER_REVEAL_AT - ((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000))).toBe('2d 3h 4m');
    expect(countdownText(WELCOME_RELEASE_AT, WELCOME_RELEASE_AT - 65000, true)).toBe('1m 05s');
    expect(countdownText(WELCOME_RELEASE_AT, WELCOME_RELEASE_AT + 5000)).toBe('0m');
  });
});
