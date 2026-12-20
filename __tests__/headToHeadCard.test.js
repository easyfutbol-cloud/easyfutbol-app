const React = require('react');
const renderer = require('react-test-renderer');
const { Text } = require('react-native');
const { api } = require('../src/api/client');
const { default: HeadToHeadCard, duelLine } = require('../src/components/social/HeadToHeadCard');

const DATA = {
  me: { name: 'Rober' }, them: { name: 'Lucía Gil' }, matches: 12,
  rivals: { matches: 8, my_wins: 5, draws: 1, their_wins: 2 },
  teammates: { matches: 4, wins: 3, draws: 0, losses: 1, win_rate: 75 },
  goals: null, assists: null, links: null,
  last_matches: [{ match_id: 3, title: 'P', starts_at: '2026-12-01T19:00:00Z', relation: 'rival', result: 'win' }],
};
const texts = (tree) => tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
const render = async (props = {}) => {
  let tree;
  await renderer.act(async () => { tree = renderer.create(<HeadToHeadCard userId={7} navigation={{ navigate: jest.fn() }} fallback={<Text>ANTIGUO</Text>} {...props} />); });
  return tree;
};

it('enseña el duelo y cómo os va juntos, sin goles si el otro los oculta', async () => {
  api.get.mockImplementation(() => Promise.resolve({ data: { data: DATA } }));
  const all = texts(await render());
  expect(all).toEqual(expect.arrayContaining(['CARA A CARA', '5', '2', 'Vas ganando el duelo por 3', 'Juntos ganáis el 75%']));
  expect(all).not.toContain('Goles');
});

it('enseña goles y pases entre ellos cuando se comparten', async () => {
  api.get.mockImplementation(() => Promise.resolve({ data: { data: { ...DATA, goals: { mine: 9, theirs: 4 }, links: { to_me: 1, from_me: 2 } } } }));
  expect(texts(await render())).toEqual(expect.arrayContaining(['Goles', 'Te ha dado 1 gol · Le has dado 2 goles']));
});

it('sin partidos en común no sale, salvo entre amigos; con servidor antiguo, lo de antes', async () => {
  const none = { ...DATA, matches: 0, rivals: { matches: 0 }, teammates: { matches: 0 }, last_matches: [] };
  api.get.mockImplementation(() => Promise.resolve({ data: { data: none } }));
  expect((await render()).toJSON()).toBeNull();
  expect(texts(await render({ isFriend: true }))).toContain('Todavía no habéis coincidido en ningún partido.');
  api.get.mockImplementation(() => Promise.reject(new Error('404')));
  expect(texts(await render())).toEqual(['ANTIGUO']);
});

it('frase del duelo', () => {
  expect(duelLine({ matches: 0 }, 'Ana')).toBeNull();
  expect(duelLine({ matches: 2, my_wins: 1, their_wins: 1 }, 'Ana')).toContain('igualado');
  expect(duelLine({ matches: 2, my_wins: 0, their_wins: 2 }, 'Ana')).toBe('Ana va ganando el duelo por 2');
});
