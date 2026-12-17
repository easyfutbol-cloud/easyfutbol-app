import { getCancellationPolicy, cancellationPolicyMessage } from '../src/utils/cancellationPolicy';
import { buildCityOptions, canonicalCity, pickAsturiasCity } from '../src/utils/matchCityGroups';
import { getPackSavings } from '../src/utils/easypassPackSavings';
import { getActiveTab, shouldShowPrimaryNav, usesSharedBackdrop } from '../src/navigation/appNavigation';

// Mismos casos que easyfutbol-backend/test/cancellationPolicyService.test.js:
// la app y el servidor tienen que decir lo mismo al jugador.
describe('política de cancelación', () => {
  test('8 horas para un jugador normal, 4 para Plus', () => {
    const startsAt = '2026-08-05T18:00:00.000Z'; // 20:00 en Madrid
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-08-05T09:59:59Z')).refundEligible).toBe(true);
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-08-05T10:00:00Z')).refundEligible).toBe(false);
    expect(getCancellationPolicy(startsAt, true, Date.parse('2026-08-05T13:59:59Z')).refundEligible).toBe(true);
  });

  test('partido antes de las 13:00: devolución solo hasta las 16:00 del día anterior', () => {
    const startsAt = '2026-08-05T08:00:00.000Z'; // 10:00 en Madrid
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-08-04T13:59:59Z')).refundEligible).toBe(true);
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-08-04T14:00:00Z')).refundEligible).toBe(false);
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-08-04T14:00:00Z')).morningMatch).toBe(true);
  });

  test('la regla de la mañana respeta el horario de invierno', () => {
    const startsAt = '2026-11-07T09:00:00.000Z'; // 10:00 en Madrid (UTC+1)
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-11-06T14:59:59Z')).refundEligible).toBe(true);
    expect(getCancellationPolicy(startsAt, false, Date.parse('2026-11-06T15:00:00Z')).refundEligible).toBe(false);
  });

  test('una fecha inválida nunca da devolución', () => {
    expect(getCancellationPolicy('no-es-fecha', false).refundEligible).toBe(false);
  });

  test('el mensaje explica la regla de la mañana con el día', () => {
    const policy = getCancellationPolicy('2026-08-05T08:00:00.000Z', false, Date.parse('2026-08-01T10:00:00Z'));
    expect(cancellationPolicyMessage(policy)).toMatch(/antes de las 13:00.*16:00 del martes 4 de agosto/);
  });
});

describe('ciudades', () => {
  test('Aviles y Avilés son la misma sede', () => {
    expect(canonicalCity('aviles')).toBe('Avilés');
    expect(canonicalCity(' Avilés ')).toBe('Avilés');
  });

  test('Valladolid va primero y Asturias agrupa sus ciudades', () => {
    const options = buildCityOptions([{ city: 'Gijon' }, { city: 'Burgos' }, { city: 'Valladolid' }]);
    expect(options.regions).toEqual(['Valladolid', 'Asturias', 'Burgos']);
    expect(options.asturiasCities).toEqual(['Avilés', 'Gijón', 'Oviedo']);
  });

  test('al entrar en Asturias se abre la primera ciudad con partidos', () => {
    expect(pickAsturiasCity(['Avilés', 'Oviedo'], [{ city: 'Oviedo' }])).toBe('Oviedo');
    expect(pickAsturiasCity(['Avilés', 'Oviedo'], [])).toBe('Avilés');
  });
});

describe('ahorro de packs EasyPass', () => {
  const packs = [
    { credits: 1, price_cents: 700, location_id: 1 },
    { credits: 5, price_cents: 3000, location_id: 1 },
    { credits: 1, price_cents: 500, location_id: 2 },
  ];

  test('compara con el pack suelto de la misma sede', () => {
    expect(getPackSavings(packs[1], packs)).toMatchObject({ separatePriceCents: 3500, savingsCents: 500, savingsPercent: 14, unitPriceCents: 600 });
  });

  test('sin pack suelto en la sede no inventa un ahorro', () => {
    expect(getPackSavings({ credits: 5, price_cents: 3000, location_id: 3 }, packs).savingsCents).toBe(0);
  });

  test('un pack mal configurado no rompe la pantalla', () => {
    expect(getPackSavings({ credits: 0, price_cents: 3000 }, packs)).toBeNull();
  });
});

describe('barra inferior', () => {
  test('cada pantalla marca su pestaña', () => {
    expect(getActiveTab('Match')).toBe('matches');
    expect(getActiveTab('MisPartidos')).toBe('myMatches');
    expect(getActiveTab('Ruta-que-no-existe')).toBeNull();
  });

  test('el login no la muestra y el panel admin sí', () => {
    expect(shouldShowPrimaryNav('Access')).toBe(false);
    expect(shouldShowPrimaryNav('AdminPanel')).toBe(true);
    expect(shouldShowPrimaryNav('AdminMatchLive')).toBe(true);
    expect(shouldShowPrimaryNav('Home')).toBe(true);
  });
});

describe('fondo común', () => {
  test('va detrás de las pantallas normales y no de las que tienen el suyo', () => {
    expect(usesSharedBackdrop('MySeason')).toBe(true);
    expect(usesSharedBackdrop('AdminPanel')).toBe(true);
    expect(usesSharedBackdrop('Home')).toBe(false);
    expect(usesSharedBackdrop('Wrapped')).toBe(false);
    expect(usesSharedBackdrop('LeagueHome', true)).toBe(false);
    expect(usesSharedBackdrop(undefined)).toBe(false);
  });
});

describe('partidos de tu sede', () => {
  const { isMatchInSede } = require('../src/utils/matchCityGroups');
  test('Valladolid solo ve Valladolid y Asturias ve toda la región', () => {
    expect(isMatchInSede({ city: 'Valladolid' }, 'Valladolid')).toBe(true);
    expect(isMatchInSede({ city: 'Oviedo' }, 'Valladolid')).toBe(false);
    expect(isMatchInSede({ city: 'Aviles' }, 'Oviedo')).toBe(true);
    expect(isMatchInSede({ city: 'Valladolid' }, 'Avilés')).toBe(false);
    expect(isMatchInSede({ city: 'Oviedo' }, null)).toBe(true);
  });
});
