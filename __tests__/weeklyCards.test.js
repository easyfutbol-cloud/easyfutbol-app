import { WEEKLY_CARDS_2027, SPECIAL_CARDS } from '../src/utils/weeklyCardCalendar2027';
import { albumMonths, currentWeekStart, keyFor, slotState, CARD_BY_KEY } from '../src/utils/weeklyCards';
import { REYES_CHALLENGES, REYES_KEY, REYES_WEEK } from '../src/components/profile/reyesTeaserDates';
import { CARD_TITLES, CHALLENGES, EVENT_KEYS, LEGENDARY_KEYS, WEEKS_BY_SEDE, cardForWeek } from '../easyfutbol-backend/src/services/weeklyCardRules';

describe('cartas semanales: app y servidor usan el mismo calendario', () => {
  const all = [...SPECIAL_CARDS, ...WEEKLY_CARDS_2027];

  it('el adelanto de Reyes cuenta los mismos retos y la misma semana', () => {
    expect(REYES_CHALLENGES).toEqual(Object.fromEntries(Object.entries(CHALLENGES).map(([pos, c]) => [pos, c.text])));
    expect(cardForWeek(REYES_WEEK).key).toBe(REYES_KEY);
  });

  it('las legendarias coinciden', () => {
    const app = all.filter((card) => card.level === 'legendary').map((card) => card.key).sort();
    expect(app).toEqual([...LEGENDARY_KEYS].sort());
  });

  it('las de evento (que traen portada) coinciden', () => {
    const app = all.filter((card) => card.level === 'event').map((card) => card.key).sort();
    expect(app).toEqual([...EVENT_KEYS].sort());
  });

  it('las semanas por sede coinciden', () => {
    const app = [...new Set(WEEKLY_CARDS_2027.filter((card) => card.sede).map((card) => card.week))].sort((a, b) => a - b);
    expect(app).toEqual([...WEEKS_BY_SEDE].sort((a, b) => a - b));
  });

  it('los nombres de los avisos coinciden', () => {
    expect(Object.fromEntries(all.map((card) => [card.key, card.title]))).toEqual(CARD_TITLES);
  });
});

describe('álbum', () => {
  it('53 huecos: Fin de año y las 52 semanas, por meses', () => {
    const months = albumMonths();
    expect(months[0].title).toBe('Diciembre 2026');
    expect(months.reduce((sum, month) => sum + month.slots.length, 0)).toBe(53);
    expect(months[1]).toMatchObject({ title: 'Enero', slots: [{ week: 1, week_start: '2027-01-04' }, { week: 2 }, { week: 3 }, { week: 4 }] });
    expect(months[months.length - 1].slots.pop()).toEqual({ week: 52, week_start: '2027-12-27' });
  });

  it('cada hueco tiene su diseño', () => {
    for (const month of albumMonths()) {
      for (const slot of month.slots) {
        expect(CARD_BY_KEY[keyFor(slot.week, 'valladolid')]).toBeTruthy();
        expect(CARD_BY_KEY[keyFor(slot.week, 'asturias')]).toBeTruthy();
      }
    }
    expect(keyFor(16, 'asturias')).toBe('2027-w16-asturias');
    expect(keyFor(1, 'asturias')).toBe('2027-w1');
  });

  it('estado de cada hueco', () => {
    expect(slotState({ week_start: '2027-01-04' }, true, '2027-01-11')).toBe('earned');
    expect(slotState({ week_start: '2027-01-04' }, false, '2027-01-11')).toBe('missed');
    expect(slotState({ week_start: '2027-01-11' }, false, '2027-01-11')).toBe('current');
    expect(slotState({ week_start: '2027-01-18' }, false, '2027-01-11')).toBe('future');
    expect(currentWeekStart(new Date(2027, 0, 10, 23))).toBe('2027-01-04');
    expect(currentWeekStart(new Date(2027, 0, 11, 9))).toBe('2027-01-11');
  });
});
