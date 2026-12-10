// Las portadas en movimiento no pueden animar el SVG desde JavaScript: eso
// redibujaba la portada entera 60 veces por segundo y el perfil iba lento.
// Tienen que pintar el SVG quieto una vez y mover solo capas nativas (Piece).
/* eslint-disable react/display-name */
jest.mock('../src/components/profile/legendMotion', () => {
  const actual = jest.requireActual('../src/components/profile/legendMotion');
  const React = require('react');
  // Cualquier pieza de SVG animada desde JS se ve en el árbol con esta marca
  const js = (props) => React.createElement('JsAnimatedSvg', props);
  const { Animated } = require('react-native');
  const clock = new Animated.Value(0);
  return { ...actual, AnimatedG: js, AnimatedPath: js, AnimatedCircle: js, AnimatedRect: js, AnimatedLine: js, useNativeLegendClock: (on) => (on ? clock : null) };
});

const React = require('react');
const renderer = require('react-test-renderer');
const { InteractionManager } = require('react-native');
const { CoverArt } = require('../src/components/profile/ProfileCover');
const { CARD_BY_KEY } = require('../src/utils/weeklyCards');

jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation((fn) => { fn(); return { cancel() {} }; });

const moving = Object.values(CARD_BY_KEY).filter((card) => card.level === 'legendary' || card.level === 'special');

describe('portadas en movimiento: solo capas nativas', () => {
  it.each(moving.map((card) => [card.key]))('%s', (key) => {
    let tree;
    renderer.act(() => { tree = renderer.create(React.createElement(CoverArt, { code: `CARD:${key}`, animated: true })); });
    const root = tree.root.findAll((node) => typeof node.props?.onLayout === 'function')[0];
    renderer.act(() => { root.props.onLayout({ nativeEvent: { layout: { width: 360, height: 150 } } }); });
    expect(tree.root.findAll((node) => node.type === 'JsAnimatedSvg')).toHaveLength(0);
    // Y sí se mueve algo (al menos el brillo que cruza la portada)
    const views = tree.root.findAll((node) => node.props?.style && JSON.stringify(node.props.style).includes('translateX'));
    expect(views.length).toBeGreaterThan(0);
    renderer.act(() => tree.unmount());
  });
});
