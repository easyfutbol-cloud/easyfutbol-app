import { isWrappedSeason } from '../src/utils/wrapped';

test('el wrapped de 2026 desaparece a medianoche del 1 de enero (Madrid)', () => {
  expect(isWrappedSeason(Date.parse('2026-12-31T22:59:59Z'))).toBe(true);
  expect(isWrappedSeason(Date.parse('2026-12-31T23:00:00Z'))).toBe(false);
});
