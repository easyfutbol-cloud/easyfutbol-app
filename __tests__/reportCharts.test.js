const React = require('react');
const renderer = require('react-test-renderer');
const AsyncStorage = require('@react-native-async-storage/async-storage');
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useFocusEffect: (fn) => require('react').useEffect(fn, [fn]) }));
const { api } = require('../src/api/client');
const C = require('../src/utils/reportCharts');
const { default: ReportHomeCard, clearReportCard, trendText } = require('../src/components/home/ReportHomeCard');
const PlusReportScreen = require('../src/screens/PlusReportScreen').default;

// Uno por semana; el último, el 20 de diciembre de 2026.
const game = (i, n, extra = {}) => {
  const starts_at = new Date(Date.UTC(2026, 11, 20, 19) - (n - 1 - i) * 7 * 864e5).toISOString();
  return { match_id: i + 1, title: `Partido ${i + 1}`, field: i % 2 ? 'Canterac' : 'Pisuerga', starts_at, month: starts_at.slice(0, 7), weekday: i % 2 ? 'martes' : 'jueves', result: 'win', goals: 0, assists: 0, saves: 0, is_mvp: false, own: null, against: null, involved: null, ...extra };
};
const series = Array.from({ length: 16 }, (_, i) => game(i, 16, { goals: i % 2 ? 2 : 0, result: i % 2 ? 'win' : i % 4 ? 'draw' : 'loss', own: 4, against: 2, involved: i % 2 ? 2 : 0 }));
const textOf = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join('')).join(' | ');
const flush = () => renderer.act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true });
async function mount(el) { let tree; await renderer.act(async () => { tree = renderer.create(el); }); await flush(); return tree; }
const press = (tree, label) => renderer.act(async () => {
  tree.root.findAll((n) => n.props.onPress && n.props.accessibilityRole && (n.props.accessibilityLabel === label || n.findAll((c) => c.type === 'Text' && [].concat(c.props.children).join('') === label).length))[0].props.onPress();
});

beforeEach(async () => { jest.restoreAllMocks(); clearReportCard(); await AsyncStorage.clear(); await AsyncStorage.setItem('token', 't'); });

it('filtra por tiempo', () => {
  expect(C.inRange(series, 'last10')).toHaveLength(10);
  expect(C.inRange(series, 'all')).toHaveLength(16);
  expect(C.inRange(series, 'months3', new Date('2026-12-22T10:00:00Z'))).toHaveLength(13);
  expect(C.metricsOf(series)).toEqual(['goals']);
});

it('hace bien las cuentas', () => {
  expect(C.metricSummary(series, 'goals')).toEqual({ total: 16, average: 1, matches: 16, with: 8 });
  expect(C.results(series)).toEqual({ matches: 16, wins: 8, draws: 4, losses: 4, rate: 50 });
  expect(C.winImpact(series, 'goals')).toMatchObject({ did: { rate: 100, matches: 8 }, didNot: { rate: 0, matches: 8 } });
  expect(C.teamShare(series)).toEqual({ matches: 16, own: 64, involved: 16, rate: 25 });
  expect(C.winsBy(series, 'field').map((f) => [f.label, f.rate])).toEqual([['Canterac', 100], ['Pisuerga', 0]]);
  expect(C.byMonth(series, 'goals').reduce((sum, m) => sum + m.matches, 0)).toBeLessThanOrEqual(16);
});

it('sin partidos suficientes no da porcentajes', () => {
  const few = series.slice(0, 4);
  expect(C.winImpact(few, 'goals')).toBeNull();
  expect(C.winsBy(few, 'weekday')).toEqual([]);
  expect(C.teamShare(few.map((m) => ({ ...m, own: null })))).toBeNull();
  expect(C.results(few.map((m) => ({ ...m, result: null })))).toBeNull();
});

it('récords: el más reciente si empata y rachas', () => {
  const list = [game(0, 4, { goals: 3 }), game(1, 4, { goals: 3 }), game(2, 4, { goals: 1, result: 'loss' }), game(3, 4)];
  const out = C.records(list);
  expect(out.find((r) => r.key === 'goals')).toMatchObject({ value: 3, match: { match_id: 2 } });
  expect(out.find((r) => r.key === 'wins').value).toBe(2);
  expect(out.find((r) => r.key === 'scoring').value).toBe(3);
});

const REPORT = { locked: false, matches: 16, series, months: [], decisive: { pending: { have: 0, need: 3 } }, links: [], moments: { pending: { have: 0, need: 5 } }, places: {}, form: { pending: { have: 1, need: 8 } }, keeper: null };

it('gráficos: se filtra, se toca una barra y se abre el partido', async () => {
  jest.spyOn(api, 'get').mockResolvedValue({ data: { data: REPORT } });
  const navigation = nav();
  const tree = await mount(<PlusReportScreen navigation={navigation} route={{ params: { tab: 'charts' } }} />);
  expect(textOf(tree)).toContain('Goles por partido');
  await press(tree, 'Todo');
  const bar = tree.root.findAll((n) => n.props.onPress && /: 0 goles, derrota$/.test(n.props.accessibilityLabel || ''))[0];
  await renderer.act(async () => bar.props.onPress());
  await press(tree, 'Abrir Partido 1');
  expect(navigation.navigate).toHaveBeenCalledWith('PostMatchSummary', { matchId: 1 });
  await press(tree, 'Ver la lista de partidos');
  expect(textOf(tree)).toContain('Partido a partido');
  await press(tree, 'Resumen');
  expect(textOf(tree)).not.toContain('Goles por partido');
});

it('con un servidor sin actualizar no hay pestaña de gráficos', async () => {
  jest.spyOn(api, 'get').mockResolvedValue({ data: { data: { ...REPORT, series: undefined } } });
  const tree = await mount(<PlusReportScreen navigation={nav()} route={{ params: { tab: 'charts' } }} />);
  expect(textOf(tree)).not.toContain('Gráficos');
  expect(textOf(tree)).toContain('Toda tu temporada');
});

it('un jugador sin partidos ve el informe vacío, no un error', async () => {
  jest.spyOn(api, 'get').mockResolvedValue({ data: { data: { ...REPORT, matches: 0, series: [] } } });
  expect(textOf(await mount(<PlusReportScreen navigation={nav()} route={{ params: { tab: 'charts' } }} />))).toContain('Aún no hay partidos que dibujar');
});

it('tarjeta de Inicio: socio, sin Plus y error', async () => {
  const get = jest.spyOn(api, 'get').mockResolvedValue({ data: { data: { locked: false, summary: { matches: 9, metric: 'contributions', recent: { matches: 5, average: 2.2 }, before: 0.8, bars: [1, 2, 3].map((v) => ({ match_id: v, value: v })) } } } });
  get.mockClear();
  const navigation = nav();
  const tree = await mount(<ReportHomeCard navigation={navigation} enabled />);
  expect(textOf(tree)).toContain('2,2');
  await press(tree, 'Gráficos');
  expect(navigation.navigate).toHaveBeenCalledWith('PlusReport', { tab: 'charts' });
  await mount(<ReportHomeCard navigation={navigation} enabled />);
  expect(get).toHaveBeenCalledTimes(1); // no repite la petición
  clearReportCard();
  get.mockResolvedValue({ data: { data: { locked: true, teaser: { value: 19, text: 'de tus goles' } } } });
  expect(textOf(await mount(<ReportHomeCard navigation={navigation} enabled />))).toContain('de tus goles');
  clearReportCard();
  get.mockRejectedValue(new Error('404'));
  expect((await mount(<ReportHomeCard navigation={navigation} enabled />)).toJSON()).toBeNull();
});

it('la frase de la tarjeta compara solo cuando toca', () => {
  expect(trendText({ metric: 'saves', recent: { matches: 5, average: 4 }, before: 3.5 })).toBe('paradas por partido en tus últimos 5. Antes, 3,5.');
  expect(trendText({ metric: 'contributions', recent: { matches: 1, average: 2 }, before: null })).toBe('goles y asistencias por partido en tu último partido.');
});
