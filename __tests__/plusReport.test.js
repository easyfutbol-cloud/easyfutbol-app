const React = require('react');
const renderer = require('react-test-renderer');
const { AppState, Linking } = require('react-native');
const AsyncStorage = require('@react-native-async-storage/async-storage');
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useFocusEffect: (fn) => require('react').useEffect(fn, [fn]) }));
const { api } = require('../src/api/client');
const PlayerReport = require('../src/components/plus/PlayerReport');
const PlusReportScreen = require('../src/screens/PlusReportScreen').default;
const PlusScreen = require('../src/screens/PlusScreen').default;
const PackOpening = require('../src/components/profile/PackOpening').default;

const month = (m, extra = {}) => ({ month: m, matches: 4, goals: 5, assists: 2, saves: 0, mvps: 1, wins: 3, draws: 0, losses: 1, decisive: 3, best: null, previous: null, ...extra });
const REPORT = {
  locked: false, matches: 12,
  months: [month('2026-12', { previous: month('2026-11', { goals: 3 }) }), month('2026-11', { goals: 3 })],
  decisive: { goals: 6, assists: 2, winners: 3, ahead: 2, equalizers: 3, of_goals: 14, of_assists: 6, matches: 10 },
  links: [{ user_id: 3, name: 'Mario Ruiz', nickname: null, to_me: 4, from_me: 1 }],
  moments: { thirds: [1, 2, 5], total: 8, best: 2 },
  places: { weekday: { label: 'martes', win_rate: 80, overall_win_rate: 60 }, field: null },
  form: { recent: 5, peers: { players: 14, position: 'forward' }, items: [{ key: 'goals', recent: 1.6, before: 1, peers: 0.8 }] },
};
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn() });
const flush = () => renderer.act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); });
const textOf = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => n.findAll((c) => typeof c.type === 'string').flatMap((c) => c.children.filter((x) => typeof x === 'string')).join('')).join(' | ');
const mockGet = (routes) => { api.get = jest.fn(async (url) => { if (!(url in routes)) throw new Error(url); return { data: typeof routes[url] === 'function' ? routes[url]() : routes[url] }; }); };
const press = (tree, text) => renderer.act(async () => {
  tree.root.findAll((n) => n.props.accessibilityRole && n.props.onPress && n.findAll((c) => c.type === 'Text' && [].concat(c.props.children).join('') === text).length)[0].props.onPress();
});
async function mount(el) { let tree; await renderer.act(async () => { tree = renderer.create(el); }); await flush(); return tree; }

beforeEach(async () => { await AsyncStorage.clear(); await AsyncStorage.setItem('user', JSON.stringify({ id: 7, name: 'Rober' })); });

it('compara con el mes anterior y solo cuenta lo que hay', () => {
  expect(PlayerReport.monthLabel('2026-12')).toBe('Diciembre 2026');
  expect(PlayerReport.versus({ goals: 5 }, { goals: 3 }, 'goals', '2027-01')).toBe('+2 que en diciembre');
  expect(PlayerReport.versus({ goals: 1 }, { goals: 3 }, 'goals', '2026-12')).toBe('−2 que en noviembre');
  expect(PlayerReport.versus({ goals: 3 }, { goals: 3 }, 'goals', '2026-12')).toBeNull();
  expect(PlayerReport.decisiveDetail({ winners: 2, equalizers: 0, ahead: 1 })).toBe('2 para ganar · 1 para ponerse por delante');
});

it('el aviso mensual abre ese mes y se puede pasar a otro', async () => {
  mockGet({ '/plus/report': { data: REPORT } });
  const tree = await mount(<PlusReportScreen navigation={nav()} route={{ params: { month: '2026-11' } }} />);
  expect(textOf(tree)).toContain('Noviembre 2026');
  await renderer.act(async () => { tree.root.findAll((n) => n.props.accessibilityLabel === 'Mes siguiente' && n.props.onPress)[0].props.onPress(); });
  const all = textOf(tree);
  for (const t of ['Diciembre 2026', '+2 que en noviembre', 'Mario', 'Te ha dado 4 goles y le has dado 1 gol', 'Los martes ganas el 80 %', 'Otros delanteros', '1,6']) expect(all).toContain(t);
});

it('con pocos partidos dice lo que falta; sin partidos lo explica', async () => {
  const few = { ...REPORT, matches: 1, links: [], decisive: { pending: { have: 1, need: 3 } }, moments: { pending: { have: 1, need: 5 } }, places: {}, form: { pending: { have: 1, need: 8 } } };
  mockGet({ '/plus/report': { data: few } });
  expect(textOf(await mount(<PlusReportScreen navigation={nav()} route={{}} />))).toContain('Llevas 1 de los 8 partidos');
  mockGet({ '/plus/report': { data: { locked: false, matches: 0 } } });
  expect(textOf(await mount(<PlusReportScreen navigation={nav()} route={{}} />))).toContain('empieza en tu primer partido');
});

it('sin Plus solo sale su dato y el botón lleva a Plus; sin red se puede reintentar', async () => {
  const navigation = nav();
  mockGet({ '/plus/report': { data: { locked: true, teaser: { value: 8, text: 'de tus goles' } } } });
  const tree = await mount(<PlusReportScreen navigation={navigation} route={{}} />);
  await press(tree, 'Verlo todo con Plus');
  expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  mockGet({});
  expect(textOf(await mount(<PlusReportScreen navigation={nav()} route={{}} />))).toContain('Reintentar');
});

const CARD = { overall: 80, tier: 'gold', position: 'forward', matches_played: 9, attributes: [], plus: { since: '2026-12-22', tier: 0 } };
const base = (member) => ({
  '/plus/status': { data: { is_plus: member, fair_play_warnings: 0 } }, '/subscriptions/plans': { data: [] },
  '/subscriptions/me': { data: member ? { entitlements: { plan: 'plus' }, subscription: { stripe_subscription_id: 's', location_id: 1, current_period_end: '2027-01-22' } } : { entitlements: {} } },
  '/easypass/locations': { data: [{ id: 1, name: 'Valladolid' }] },
  '/plus/member': { data: { months: 0, tier: 0, next: { months: 3, on: '2027-03-22T10:00:00Z' }, easypass_received: 1, saved_cents: 0 } },
  '/plus/report': { data: { locked: true, teaser: { value: 8, text: 'de tus goles' } } },
  '/weekly-cards/me': { cards: member ? [{ key: '2026-plus', via: 'plus', earned_at: new Date().toISOString(), card: CARD }] : [] }, '/player-profile/7': { user: { name: 'Rober' }, card: CARD },
});

it('solo se puede pagar con la sede elegida, y al volver de pagar sale la bienvenida', async () => {
  let member = false; let onChange;
  api.get = jest.fn(async (url) => ({ data: base(member)[url] }));
  api.post = jest.fn(async () => ({ data: { checkout_url: 'https://x' } }));
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => { onChange = fn; return { remove() {} }; });
  const tree = await mount(<PlusScreen navigation={nav()} />);
  const buy = () => tree.root.findAll((n) => n.props.accessibilityState && 'disabled' in n.props.accessibilityState && n.props.onPress);
  expect(buy()[0].props.disabled).toBe(true);
  await press(tree, 'Valladolid');
  await press(tree, 'Hazte Plus en Valladolid');
  expect(api.post).toHaveBeenCalledWith('/subscriptions/plus/checkout', { location_id: 1 });
  await flush();
  member = true;
  await renderer.act(async () => { onChange('active'); });
  await flush(); await flush();
  expect(tree.root.findAllByType(PackOpening)).toHaveLength(1);
  expect(textOf(tree)).toContain('¡Ya eres Plus!');
  await renderer.act(async () => { tree.unmount(); });
  // La segunda vez ya no salta sola
  const again = await mount(<PlusScreen navigation={nav()} />);
  expect(again.root.findAllByType(PackOpening)).toHaveLength(0);
  const all = textOf(again);
  for (const t of ['Informe del jugador', 'Tu carta gana un detalle nuevo el 22 de marzo', 'Cancelar suscripción', 'Próxima renovación']) expect(all).toContain(t);
  expect(all).not.toContain('avisos este mes.');
  await renderer.act(async () => { again.unmount(); });
});

it('el portero ve su portería y no los avisos de goles que le faltan', async () => {
  const keeper = { matches: 14, saves: 71, saves_per_match: 5.1, best: 9, against: { matches: 12, per_match: 3.3, clean_sheets: 1, save_rate: 61 }, decided: { wins: 3, draws: 1 }, conceded_thirds: { thirds: [9, 11, 20], total: 40, worst: 2 },
  states: [{ key: 'ahead', saves: 28, shots: 40, rate: 70 }, { key: 'level', saves: 18, shots: 30, rate: 60 }, { key: 'behind', saves: 14, shots: 29, rate: 48 }], scorers: [{ user_id: 5, name: 'Dani López', goals: 6 }, { user_id: 6, name: 'Sergio', goals: 4 }] };
  mockGet({ '/plus/report': { data: { ...REPORT, keeper, decisive: { pending: { have: 1, need: 3 } } } } });
  const all = textOf(await mount(<PlusReportScreen navigation={nav()} route={{}} />));
  for (const t of ['5,1', '61 %', '3 victorias y 1 empate con paradas', 'Te marcan más al final', 'Paras más cuando vais ganando', 'Te ha marcado 6 goles']) expect(all).toContain(t);
  expect(all).not.toContain('Goles que deciden');
  expect(PlayerReport.stateHeadline([{ key: 'ahead', rate: 60 }, { key: 'behind', rate: 55 }])).toContain('casi igual');
  expect(PlayerReport.stateHeadline([{ key: 'ahead', rate: 60 }])).toBeNull();
});
