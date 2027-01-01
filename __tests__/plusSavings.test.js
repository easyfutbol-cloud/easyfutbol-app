const React = require('react');
const renderer = require('react-test-renderer');
const AsyncStorage = require('@react-native-async-storage/async-storage');
const { api } = require('../src/api/client');
const { averageMonthlyMatches, breakEvenMatches, cheapestPack, listPacks, monthlySavings, planTerms } = require('../src/utils/plusSavings');
const SavingsCalculator = require('../src/components/plus/SavingsCalculator').default;

const row = (credits, cents, extra) => ({ credits, easyPassAmount: credits, price_cents: cents, original_price_cents: cents, ...extra });
const ROWS = [row(1, 350, { original_price_cents: 700, first_pack_discount_applied: true }), row(3, 1900), row(5, 3000), row(8, 4600), row(10, 5500)];
const PLAN = { code: 'plus', price_cents: 999, benefits: { monthly_easypass: 1, easypass_discount_percent: 10 } };
const terms = planTerms(PLAN);
const packs = listPacks(ROWS);
const pack = (credits) => packs.find((item) => item.credits === credits);
const calc = (matches, credits) => monthlySavings({ matches, pack: pack(credits), terms });

it('cuenta el EasyPass incluido y el 10 % en el resto', () => {
  expect(calc(4, 10)).toMatchObject({ included: 1, paid: 3, normalCents: 2200, plusCents: 1485, savedCents: 715, netCents: -284 });
  expect(calc(10, 10)).toMatchObject({ normalCents: 5500, plusCents: 4455, savedCents: 1045, netCents: 46 });
  expect(calc(1, 1)).toMatchObject({ included: 1, paid: 0, normalCents: 700, plusCents: 0, netCents: -299 });
});

it('dice desde cuántos partidos compensa con cada pack, y en el anterior aún no', () => {
  expect(packs.map((p) => [p.credits, breakEvenMatches({ pack: p, terms })])).toEqual([[1, 6], [3, 7], [5, 8], [8, 9], [10, 10]]);
  for (const p of packs) {
    const from = breakEvenMatches({ pack: p, terms });
    expect(monthlySavings({ matches: from, pack: p, terms }).netCents).toBeGreaterThanOrEqual(0);
    expect(monthlySavings({ matches: from - 1, pack: p, terms }).netCents).toBeLessThan(0);
  }
});

it('sin descuento ni EasyPass incluido no compensa nunca', () => {
  expect(breakEvenMatches({ pack: pack(10), terms: { feeCents: 999, included: 0, discountPercent: 0 } })).toBeNull();
  // Cuota exacta: cubrirla justo ya cuenta.
  expect(monthlySavings({ matches: 1, pack: pack(1), terms: { feeCents: 700, included: 1, discountPercent: 10 } }).netCents).toBe(0);
});

it('usa el precio normal: ni el -50 % del primero ni las promociones', () => {
  expect(pack(1).priceCents).toBe(700);
  expect(cheapestPack(packs).credits).toBe(10);
  expect(listPacks([row(0, 100), row(3, 0), null].filter(Boolean))).toEqual([]);
  expect(listPacks(undefined)).toEqual([]);
});

it('sin los datos del plan no hay cuenta', () => {
  expect(planTerms({ price_cents: 999 })).toBeNull();
  expect(planTerms({ ...PLAN, price_cents: null })).toBeNull();
});

it('saca la media de los últimos meses sin contar de más', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const ago = (days, extra) => ({ status: 'confirmed', starts_at: new Date(now - days * 864e5).toISOString(), ...extra });
  expect(averageMonthlyMatches([], 7, now)).toBeNull();
  expect(averageMonthlyMatches([ago(200, { match_id: 1 })], 7, now)).toBeNull();
  const old = ago(200, { match_id: 99 });
  const list = Array.from({ length: 9 }, (_, i) => ago(i * 9 + 1, { match_id: i }));
  expect(averageMonthlyMatches([...list, old], 7, now)).toBe(3);
  // Dos entradas del mismo partido, una cancelada, una futura y una para otra persona no suman.
  expect(averageMonthlyMatches([...list, old, ago(1, { match_id: 0 }), ago(3, { match_id: 50, status: 'cancelled' }), ago(-3, { match_id: 51 }), ago(4, { match_id: 52, assigned_user_id: 8 })], 7, now)).toBe(3);
  // Empezó hace 10 días: 4 partidos son 4 al mes, no 12 ni 1.
  expect(averageMonthlyMatches([1, 3, 6, 10].map((d) => ago(d, { match_id: d })), 7, now)).toBe(4);
});

describe('en pantalla', () => {
  const textOf = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => n.findAll((c) => typeof c.type === 'string').flatMap((c) => c.children.filter((x) => typeof x === 'string')).join('')).join(' | ');
  const press = (tree, label) => renderer.act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress(); });
  const mount = async (plan = PLAN) => {
    let tree;
    await renderer.act(async () => { tree = renderer.create(<SavingsCalculator plan={plan} location={{ id: 1, name: 'Valladolid' }} />); });
    await renderer.act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); });
    return tree;
  };
  beforeEach(async () => {
    await AsyncStorage.setItem('user', JSON.stringify({ id: 7 }));
    api.get = jest.fn(async (url) => ({ data: url === '/easypass/packs' ? { data: ROWS } : { data: [] } }));
  });

  it('dice claro cuándo no compensa y cambia al llegar al umbral', async () => {
    const tree = await mount();
    for (const t of ['Por solo 2,84 € al mes disfrutas de todas las ventajas Plus', 'la cuota menos lo que ahorras en EasyPass', 'a partir de 10 partidos', '−9,99 €', '−2,84 €', 'es de una sola vez', 'Precios de Valladolid']) expect(textOf(tree)).toContain(t);
    for (let i = 0; i < 6; i += 1) await press(tree, 'Un partido más');
    expect(textOf(tree)).toContain('Con Plus pagas 0,46 € menos al mes');
    expect(textOf(tree)).not.toContain('Por solo');
  });

  it('con EasyPass sueltos avisa de que el pack grande abarata sin Plus', async () => {
    const tree = await mount();
    await press(tree, '1 EasyPass por 7,00 €');
    expect(textOf(tree)).toContain('a partir de 6 partidos');
    expect(textOf(tree)).toContain('También puedes ahorrar sin Plus: con el pack de 10, cada partido sale a 5,50 €');
  });

  it('sin precios o sin datos del plan no aparece', async () => {
    expect((await mount({ price_cents: 999 })).toJSON()).toBeNull();
    api.get = jest.fn(async () => { throw new Error('sin red'); });
    expect((await mount()).toJSON()).toBeNull();
  });
});
