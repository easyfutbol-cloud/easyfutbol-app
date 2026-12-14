// Pantalla "Estás nominado al 8": guion del vídeo, y qué se ve si te nominan o no.
jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (effect) => React.useEffect(effect, []),
  };
});
jest.mock('../src/components/profile/PlayerCard', () => (props) => require('react').createElement('PlayerCard', props));

const React = require('react');
const renderer = require('react-test-renderer');
const { api } = require('../src/api/client');
const Screen = require('../src/screens/WeeklyLineupNomineeScreen');
const { voteMeMessage } = require('../src/components/WeeklyLineupVoteMeCard');

const NOMINATION = { candidate_id: 4, position: 'defensa', position_label: 'Defensa', name: 'Lucía Pérez', nickname: 'La Pulga', avatar_url: null, card: { overall: 80, tier: 'gold', position: 'defensa' } };

const textOf = (tree) => JSON.stringify(tree.toJSON());
const mount = async () => {
  let tree;
  await renderer.act(async () => { tree = renderer.create(React.createElement(Screen.default, { navigation: { navigate: jest.fn(), goBack: jest.fn() } })); });
  await renderer.act(async () => {});
  return tree;
};

test('the share text names the position and the deadline', () => {
  expect(voteMeMessage(NOMINATION)).toContain('nominado a defensa');
  expect(voteMeMessage(NOMINATION)).toContain('miércoles a las 19:00');
});

test('the video layers match the backend layout', () => {
  const { LAYERS } = require('../src/components/WeeklyLineupVoteMeCard');
  const fs = require('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '../easyfutbol-backend/src/services/voteMeVideoService.js'), 'utf8');
  for (const name of ['headline', 'card', 'footer']) {
    const { width, height, top } = LAYERS[name];
    expect(src).toContain(`${name}: { width: ${name === 'card' ? width : 'VIDEO_WIDTH'}, height: ${height}, top: ${top} }`);
  }
});

test('a nominee gets a ready-made video, with nothing to record', async () => {
  api.get.mockResolvedValue({ data: { poll: { id: 1 }, my_nomination: NOMINATION } });
  const text = textOf(await mount());
  expect(text).toContain('¡Estás nominado!');
  expect(text).toContain('Subir a Instagram');
  expect(text).toContain('Descargar vídeo');
  expect(text).not.toContain('Grabar');
});

test('someone not nominated is told so', async () => {
  api.get.mockResolvedValue({ data: { poll: { id: 1 }, my_nomination: null } });
  expect(textOf(await mount())).toContain('Esta semana no estás nominado');
});
