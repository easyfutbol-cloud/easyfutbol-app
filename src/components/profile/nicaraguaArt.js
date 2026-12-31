// Carta y portada "Nicaragua, tierra de lagos y volcanes": edición especial
// para un grupo de jugadores, que se da a mano (npm run nicaragua:grant).
// Mismo formato que weeklyCardArt.js (carta, 200x290) y eventCoverArt.js
// (portada, 320x180); los colores están en weeklyCardCalendar2027.js.
// Escena: la isla de Ometepe (volcanes Concepción y Maderas) en el lago
// Cocibolca, un guardabarranco (ave nacional) en una rama de sacuanjoche (flor
// nacional) y, de guiño, la aleta del tiburón del lago.
import React from 'react';
import { Circle, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { GALA_FONT, LiveSpark, Piece, cycled, star4 } from './weeklyCardArt';
import { pulse } from './legendMotion';

const PETAL = 'M0 0 C -5.4 -3 -5.6 -10 -0.6 -12.4 C 4.6 -11.6 5 -4.4 0 0 Z';
function Flower({ id, x, y, s = 1, rot = 0 }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Path key={a} d={PETAL} transform={`rotate(${a})`} fill={`url(#${id}-petal)`} stroke="#d7a9a0" strokeWidth={0.35} />
      ))}
      <Circle r={1.1} fill="#e08a12" />
    </G>
  );
}
const Leaf = ({ x, y, s = 1, rot = 0 }) => (
  <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <Path d="M0 0 C 5 -5 15 -5 21 0 C 15 4 5 4 0 0 Z" fill="#1c7a52" />
    <Path d="M0 0 C 5 -5 15 -5 21 0 Z" fill="#2fa56f" />
    <Path d="M0 0 L20 0" stroke="#0b4630" strokeWidth={0.5} />
  </G>
);

// Guardabarranco posado: patas en (0,0), cabeza arriba, cola colgando `tail` unidades.
// part: 'tail' (se balancea como un péndulo), 'body' o todo.
function Guardabarranco({ id, x, y, s = 1, tail = 47, part }) {
  const racket = (tx, ty, r) => (
    <G transform={`translate(${tx} ${ty}) rotate(${r})`}>
      <Path d="M0 -6 C 3.6 -4.6 4 1.6 0 4.6 C -4 1.6 -3.6 -4.6 0 -6 Z" fill={`url(#${id}-teal)`} />
      <Path d="M-3 0.2 C -2.4 2.6 -1.2 3.9 0 4.6 C 1.2 3.9 2.4 2.6 3 0.2 C 1 1.4 -1 1.4 -3 0.2 Z" fill="#06131f" />
    </G>
  );
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      {part === 'body' ? null : <G>
      {/* Cola: arranca ancha, sigue en dos raquis finos y acaba en raquetas */}
      <Path d={`M-7 2 L-2.6 3 L-4.4 ${tail * 0.5} L-6 ${tail * 0.58} L-7.8 ${tail * 0.5} Z`} fill={`url(#${id}-teal)`} />
      <Path d={`M-7 ${tail * 0.5} L-8.6 ${tail - 5} M-5 ${tail * 0.5} L-3 ${tail - 1}`} stroke="#0c5f78" strokeWidth={0.75} fill="none" />
      {racket(-8.8, tail - 2, 4)}
      {racket(-2.8, tail + 2, -5)}
      </G>}
      {part === 'tail' ? null : <G>
      {/* Cuerpo */}
      <Path d="M3 -24.5 C 8 -24.5 9.8 -20.5 8.7 -17 C 8.1 -14 9 -11 7.4 -6 C 5.8 -1 1 3 -4 4 C -6.4 1 -7.4 -4 -5.8 -10 C -4.7 -14 -3 -16 -2.9 -19 C -2.7 -22.4 0 -24.5 3 -24.5 Z" fill={`url(#${id}-bird)`} />
      <Path d="M8.3 -13 C 8.7 -10 8.2 -8 7.4 -6 C 5.8 -1 1 3 -4 4 C -0.6 0.4 1.8 -3 2.6 -7 C 3.4 -10.4 6 -12.6 8.3 -13 Z" fill="#d9813f" />
      {/* Ala */}
      <Path d="M-5.6 -11 C -0.6 -12.4 2.6 -8.4 1.6 -3.4 C 0.6 0.8 -3 4 -6.6 9 C -8.8 3 -8.4 -5 -5.6 -11 Z" fill="#3f8f5e" />
      <Path d="M-7.4 -3.4 C -3.4 -5 0 -4.6 1.6 -3.4 C 0.6 0.8 -3 4 -6.6 9 C -8 5 -8 0.6 -7.4 -3.4 Z" fill={`url(#${id}-teal)`} />
      <Path d="M-0.6 1.2 C -2.6 3.6 -4.8 6 -6.6 9 C -7.2 7.2 -7.5 5.4 -7.6 3.6 C -5 3.4 -2.6 2.6 -0.6 1.2 Z" fill="#06131f" />
      {/* Cara: antifaz negro, ceja turquesa, pico y mancha del pecho */}
      <Path d="M9 -20.6 C 5 -21.6 1 -20.4 -2.6 -16.8 C 2 -16.4 6 -17 9 -18.2 Z" fill="#06131f" />
      <Path d="M9 -21.8 C 5.2 -24.4 0.4 -23.6 -2.8 -18.4 C 1 -21 5 -21.6 9 -20.6 Z" fill="#8ff7f0" />
      <Circle cx={4.6} cy={-19.4} r={1.15} fill="#d8452a" />
      <Circle cx={4.7} cy={-19.4} r={0.6} fill="#000" />
      <Path d="M8.4 -21.4 C 12 -21.4 15 -19.8 16.6 -16.6 C 13.4 -17.6 10.8 -17.8 8.4 -17.6 Z" fill="#0a1420" />
      <Path d="M8.8 -20.3 C 11.6 -20.2 13.6 -19.2 15 -17.8" stroke="#5b7389" strokeWidth={0.5} fill="none" />
      <Path d="M7.4 -14.4 L5.4 -8.6 L4.6 -13.8 Z" fill="#06131f" stroke="#5be3e6" strokeWidth={0.5} />
      <Path d="M-1.4 2.6 L-0.8 5 M1.2 1.4 L2 4.6" stroke="#2b2320" strokeWidth={1.1} strokeLinecap="round" />
      </G>}
    </G>
  );
}

// Volcanes sobre una orilla en y = 0. Concepción: cono perfecto, cráter en (0,-h).
function Concepcion({ id, h = 48, w = 78 }) {
  const cone = `M${-w} 0 C ${-w * 0.5} ${-h * 0.1} ${-w * 0.2} ${-h * 0.55} -5.5 ${-h} L -2 ${-h + 1.6} L 2 ${-h + 0.8} L 5.5 ${-h} C ${w * 0.2} ${-h * 0.55} ${w * 0.5} ${-h * 0.1} ${w} 0 Z`;
  return (
    <G>
      <Path d={cone} fill={`url(#${id}-cone)`} />
      <Path d={`M5.5 ${-h} C ${w * 0.2} ${-h * 0.55} ${w * 0.5} ${-h * 0.1} ${w} 0 L ${w * 0.12} 0 C ${w * 0.1} ${-h * 0.3} ${w * 0.01} ${-h * 0.6} 1 ${-h + 1} Z`} fill="#4a7fd8" opacity={0.3} />
      {[[-0.42, 0.1], [-0.24, 0.25], [0.2, 0.28], [0.38, 0.1]].map(([k, t]) => (
        <Path key={k} d={`M${k * 14} ${-h * 0.82} C ${k * w * 0.35} ${-h * 0.55} ${k * w * 0.7} ${-h * 0.3} ${k * w * 1.1} ${-h * t * 0.5}`} stroke="#071a4d" strokeWidth={0.7} fill="none" opacity={0.55} />
      ))}
      {/* Lava */}
      <Path d={`M-4.8 ${-h + 0.6} L -2 ${-h + 1.8} L 2 ${-h + 1} L 4.8 ${-h + 0.6} C 4 ${-h + 6} 5 ${-h + 9} 7.4 ${-h + 15} C 3.6 ${-h + 12} 2.4 ${-h + 9} 1.4 ${-h + 7} C 1.6 ${-h + 14} -0.6 ${-h + 19} -3 ${-h + 27} C -3.4 ${-h + 19} -2 ${-h + 13} -2.4 ${-h + 7} C -4 ${-h + 10} -5.6 ${-h + 12} -8 ${-h + 14} C -5.8 ${-h + 9} -4.6 ${-h + 5} -4.8 ${-h + 0.6} Z`} fill={`url(#${id}-lava)`} />
    </G>
  );
}
const Maderas = ({ id, h = 30, w = 52 }) => (
  <G>
    <Path d={`M${-w} 0 C ${-w * 0.6} ${-h * 0.18} ${-w * 0.4} ${-h * 0.7} ${-w * 0.16} ${-h * 0.94} C ${-w * 0.06} ${-h * 1.04} ${w * 0.02} ${-h * 0.92} ${w * 0.1} ${-h} C ${w * 0.3} ${-h * 0.8} ${w * 0.55} ${-h * 0.2} ${w} 0 Z`} fill={`url(#${id}-cone2)`} />
    <Path d={`M${w * 0.1} ${-h} C ${w * 0.3} ${-h * 0.8} ${w * 0.55} ${-h * 0.2} ${w} 0 L ${w * 0.3} 0 C ${w * 0.26} ${-h * 0.4} ${w * 0.1} ${-h * 0.6} ${w * 0.1} ${-h} Z`} fill="#6ea0ee" opacity={0.22} />
  </G>
);
const Cloud = ({ x, y, s = 1, o = 0.8 }) => (
  <Path transform={`translate(${x} ${y}) scale(${s})`} opacity={o} fill="#e6f1ff"
    d="M-20 2 C -16 -1 -12 -1.6 -9 -1.2 C -7 -4.4 -2 -4.8 0 -2.2 C 3 -4 7 -3.2 8 -1 C 12 -1.6 17 0 20 2 C 10 3.2 -10 3.2 -20 2 Z" />
);
// Penacho de humo que sale del cráter (0,0) y se lo lleva el viento
const Plume = ({ id, flip = 1, s = 1, x, y }) => (
  <G transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
    <Path d="M-4 0 C -7 -8 0 -12 -3 -19 C -5 -27 6 -31 14 -29 C 18 -38 34 -38 38 -31 C 46 -34 56 -30 60 -25 C 48 -24 40 -23 32 -20 C 24 -22 18 -18 14 -16 C 9 -14 9 -8 4 0 Z" fill={`url(#${id}-smoke)`} />
  </G>
);
const EMBERS = [[-6, -9, 0.9], [5, -13, 0.7], [-2, -20, 0.8], [9, -6, 0.6], [2, -28, 0.6], [-10, -18, 0.55], [11, -21, 0.6]];
const Fin = ({ x, y, s = 1 }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Path d="M-6 0 C -3 -3 0 -7 5.6 -9 C 4 -5.4 4.4 -2.4 6 0 Z" fill="#8fb6ea" />
    <Path d="M-6 0 C -3 -3 0 -7 5.6 -9 C 1.4 -5.6 -0.6 -2.6 -1 0 Z" fill="#5c86c4" />
    <Path d="M-11 0.6 Q -5 2.2 0 0.9 T 12 0.6 M-7 3 Q 0 4.4 7 3" stroke="#cfe5ff" strokeWidth={0.7} fill="none" opacity={0.8} />
  </G>
);
const Boat = ({ x, y, s = 1 }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Path d="M0.6 -13 L0.6 -2.4 L8 -2.4 Z" fill="#ffffff" />
    <Path d="M-0.6 -11 L-0.6 -2.4 L-6 -2.4 Z" fill="#a9d4ff" />
    <Path d="M-8 -1.4 L9 -1.4 L6 1.6 L-5.6 1.6 Z" fill="#ffb36b" />
    <Path d="M-10 3 Q -4 4.4 0 3 T 11 3" stroke="#cfe5ff" strokeWidth={0.7} fill="none" opacity={0.7} />
  </G>
);
const ripples = (cx, y0, n, spread, seed) => Array.from({ length: n }, (_, i) => {
  const y = y0 + i * 6.2 + (i * i) * 0.12;
  const x = cx + (((i * 47 + seed) % 100) / 100 - 0.5) * spread;
  const l = 9 + ((i * 31 + seed) % 14);
  return `M${(x - l).toFixed(1)} ${y.toFixed(1)} Q ${(x - l / 2).toFixed(1)} ${(y - 1.2).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)} T ${(x + l).toFixed(1)} ${y.toFixed(1)}`;
}).join(' ');

const sharedDefs = (id) => [
  <LinearGradient key="teal" id={`${id}-teal`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#7df3f0" /><Stop offset="0.5" stopColor="#1cb4d4" /><Stop offset="1" stopColor="#0f6fb8" /></LinearGradient>,
  <LinearGradient key="bird" id={`${id}-bird`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#6fc58a" /><Stop offset="0.6" stopColor="#4d9b62" /><Stop offset="1" stopColor="#b9713c" /></LinearGradient>,
  <LinearGradient key="petal" id={`${id}-petal`} x1="0" y1="1" x2="0" y2="0"><Stop offset="0" stopColor="#f59f1a" /><Stop offset="0.32" stopColor="#ffd75e" /><Stop offset="0.62" stopColor="#fffdf4" /><Stop offset="1" stopColor="#ffe3e6" /></LinearGradient>,
  <LinearGradient key="cone" id={`${id}-cone`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#33457f" /><Stop offset="0.45" stopColor="#152c6e" /><Stop offset="1" stopColor="#0a2358" /></LinearGradient>,
  <LinearGradient key="cone2" id={`${id}-cone2`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2e5cb4" /><Stop offset="1" stopColor="#12357f" /></LinearGradient>,
  <LinearGradient key="lava" id={`${id}-lava`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff0b0" /><Stop offset="0.3" stopColor="#ff9a2e" /><Stop offset="1" stopColor="#ff3d0a" stopOpacity={0.55} /></LinearGradient>,
  <LinearGradient key="smoke" id={`${id}-smoke`} x1="0" y1="1" x2="0.8" y2="0"><Stop offset="0" stopColor="#ffb27a" stopOpacity={0.95} /><Stop offset="0.35" stopColor="#c7d6f7" stopOpacity={0.6} /><Stop offset="1" stopColor="#dbe9ff" stopOpacity={0.12} /></LinearGradient>,
  <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#ffb14a" stopOpacity={0.95} /><Stop offset="0.35" stopColor="#ff6a1f" stopOpacity={0.45} /><Stop offset="1" stopColor="#ff5a00" stopOpacity={0} /></RadialGradient>,
  <LinearGradient key="sky" id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#06154a" /><Stop offset="0.5" stopColor="#1549b4" /><Stop offset="1" stopColor="#5fa6f5" /></LinearGradient>,
  <LinearGradient key="lake" id={`${id}-lake`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#3a83e0" /><Stop offset="0.25" stopColor="#1a50b4" /><Stop offset="1" stopColor="#051440" /></LinearGradient>,
];

// --- Movimiento ---------------------------------------------------------------
// Todo en capas nativas (Piece): el SVG grande se pinta una vez y quieto.
const only = (id, ...keys) => sharedDefs(id).filter((d) => keys.includes(d.key));
const sway = (clock, a, unit = 1) => clock.interpolate({ inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], outputRange: [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7, 0].map((v) => v * a * unit) });
const swayDeg = (clock, a) => clock.interpolate({ inputRange: [0, 0.0625, 0.125, 0.1875, 0.25, 0.3125, 0.375, 0.4375, 0.5, 0.5625, 0.625, 0.6875, 0.75, 0.8125, 0.875, 0.9375, 1], outputRange: [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7, 0].map((v) => `${v * a}deg`) });

// Chispas sueltas: [desvío x, altura, radio, fase]
const LIVE_EMBERS = [[-9, 30, 0.8, 0.05], [7, 26, 0.7, 0.24], [-4, 36, 0.6, 0.42], [11, 22, 0.7, 0.66], [2, 33, 0.8, 0.83]];
// Erupción, una vez por ciclo: salen a la vez y caen en arco [x final, altura]
const BURST_AT = 0.5;
const BURST = [[-19, 15], [-13, 23], [-7, 28], [-2, 32], [5, 29], [11, 24], [17, 17], [22, 11]];
// Gotas de lava ladera abajo: [x final, y final, radio, fase]
const DROPS = [[-3, 25, 1.3, 0], [-3, 25, 1, 0.34], [-3, 25, 1.2, 0.68], [6.6, 14, 1, 0.18], [6.6, 14, 0.9, 0.7], [-7, 13, 1, 0.45], [-7, 13, 0.9, 0.93]];

function LiveVolcano({ id, u, clock, x, y, flip = 1 }) {
  const v = `${id}-v`;
  const flash = clock.interpolate({ inputRange: [0, 0.12, 0.25, 0.38, BURST_AT - 0.03, BURST_AT + 0.04, BURST_AT + 0.24, 0.87, 1], outputRange: [0.35, 0.6, 0.35, 0.6, 0.4, 1, 0.45, 0.6, 0.35] });
  return (
    <>
      <Piece u={u} box={[x - 30, y - 30, 60, 60]} defs={only(v, 'glow')} style={{ opacity: flash, transform: [{ scale: clock.interpolate({ inputRange: [0, BURST_AT - 0.03, BURST_AT + 0.04, BURST_AT + 0.3, 1], outputRange: [0.8, 0.8, 1.1, 0.8, 0.8] }) }] }}>
        <Circle cx={x} cy={y} r={30} fill={`url(#${v}-glow)`} />
      </Piece>
      {/* Penacho que se mece desde el cráter y bocanadas que suben con el viento */}
      <Piece u={u} box={[flip > 0 ? x - 10 : x - 62, y - 40, 72, 41]} origin={[x, y]} defs={only(v, 'smoke')} style={{
        opacity: pulse(clock, 0.7, 1, 1),
        transform: [{ rotate: swayDeg(clock, 1.6) }, { scaleY: pulse(clock, 0.94, 1.05, 2) }, { scaleX: pulse(clock, 0.97, 1.05, 1) }],
      }}>
        <Plume id={v} x={x} y={y} s={0.95} flip={flip} />
      </Piece>
      {[0.02, 0.27, 0.52, 0.77].map((phase) => (
        <Piece key={phase} u={u} box={[x - 9, y - 9, 18, 18]} defs={[<RadialGradient key="puff" id={`${v}-puff`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#e6efff" stopOpacity={0.6} /><Stop offset="0.6" stopColor="#c7d6f7" stopOpacity={0.3} /><Stop offset="1" stopColor="#c7d6f7" stopOpacity={0} /></RadialGradient>]} style={{
          opacity: cycled(clock, phase, [[0, 0], [0.12, 0.9], [0.6, 0.55], [1, 0]]),
          transform: [
            { translateX: cycled(clock, phase, [[0, 0], [0.35, 2 * flip * u], [0.7, 16 * flip * u], [1, 38 * flip * u]]) },
            { translateY: cycled(clock, phase, [[0, 0], [0.35, -15 * u], [0.7, -25 * u], [1, -30 * u]]) },
            { scale: cycled(clock, phase, [[0, 0.35], [1, 1.5]]) },
          ],
        }}>
          <Circle cx={x} cy={y} r={9} fill={`url(#${v}-puff)`} />
        </Piece>
      ))}
      {/* Lava: el cráter late y bajan gotas encendidas */}
      <Piece u={u} box={[x - 7, y - 1.5, 14, 8]} style={{ opacity: pulse(clock, 0.1, 0.85, 4) }}>
        <Path d={`M${x - 4.8} ${y + 0.6} L ${x - 2} ${y + 1.8} L ${x + 2} ${y + 1} L ${x + 4.8} ${y + 0.6} L ${x + 3} ${y + 5} L ${x} ${y + 4} L ${x - 3} ${y + 5} Z`} fill="#fff6c8" />
      </Piece>
      {DROPS.map(([dx, dy, dr, phase]) => (
        <Piece key={`${dx}-${phase}`} u={u} box={[x - 2, y, 4, 7]} style={{
          opacity: cycled(clock, phase, [[0, 0], [0.12, 1], [0.7, 0.8], [1, 0]]),
          transform: [
            { translateX: cycled(clock, phase, [[0, dx * 0.2 * u], [0.45, dx * 0.4 * u], [1, dx * u]]) },
            { translateY: cycled(clock, phase, [[0, 0], [1, (dy - 5) * u]]) },
          ],
        }}>
          <Ellipse cx={x} cy={y + 3.5} rx={dr * 0.75} ry={dr * 2.2} fill="#ffe27a" />
        </Piece>
      ))}
      {LIVE_EMBERS.map(([dx, up, er, phase]) => (
        <Piece key={phase} u={u} box={[x - er, y - er, er * 2, er * 2]} style={{
          opacity: cycled(clock, phase, [[0, 0], [0.1, 1], [0.65, 0.8], [1, 0]]),
          transform: [{ translateX: cycled(clock, phase, [[0, 0], [0.5, dx * 0.3 * u], [1, dx * u]]) }, { translateY: cycled(clock, phase, [[0, 0], [1, -up * u]]) }],
        }}>
          <Circle cx={x} cy={y} r={er} fill="#ffc46b" />
        </Piece>
      ))}
      {BURST.map(([dx, up], i) => {
        const t = [0, BURST_AT, BURST_AT + 0.03, BURST_AT + 0.07, BURST_AT + 0.12, BURST_AT + 0.17, BURST_AT + 0.21, BURST_AT + 0.25, 1];
        const at = (values, k) => clock.interpolate({ inputRange: t, outputRange: values.map((n) => n * k) });
        const er = i % 2 ? 0.75 : 1;
        return (
          <Piece key={dx} u={u} box={[x - er, y - er, er * 2, er * 2]} style={{
            opacity: at([0, 0, 1, 1, 1, 0.9, 0.6, 0, 0], 1),
            transform: [{ translateX: at([0, 0, 0.12, 0.28, 0.48, 0.68, 0.84, 1, 0], dx * u) }, { translateY: at([0, 0, 0.45, 0.8, 1, 0.92, 0.7, 0.3, 0], -up * u) }],
          }}>
            <Circle cx={x} cy={y} r={er} fill={i % 2 ? '#ffe27a' : '#ff8a2e'} />
          </Piece>
        );
      })}
    </>
  );
}

// Olas en dos capas que van y vienen al contrario, y el reflejo de la lava
// box: zona de agua donde se mueven (con margen: se desplazan 3 unidades)
function LiveWater({ id, u, clock, box, a, b, glow, glowBox }) {
  const v = `${id}-w`;
  const [gx, gy, gw, gh] = glowBox;
  return (
    <>
      <Piece u={u} box={box} style={{ opacity: pulse(clock, 0.2, 0.5, 2), transform: [{ translateX: sway(clock, 3, u) }] }}>
        <Path d={a} stroke="#cfe5ff" strokeWidth={0.7} fill="none" />
      </Piece>
      <Piece u={u} box={box} style={{ opacity: pulse(clock, 0.42, 0.14, 2), transform: [{ translateX: sway(clock, -3, u) }] }}>
        <Path d={b} stroke="#ffffff" strokeWidth={0.55} fill="none" />
      </Piece>
      <Piece u={u} box={glowBox} defs={only(v, 'glow')} style={{ opacity: clock.interpolate({ inputRange: [0, 0.12, 0.25, 0.38, 0.47, 0.54, 0.74, 0.87, 1], outputRange: [0.14, 0.26, 0.14, 0.26, 0.16, 0.5, 0.18, 0.26, 0.14] }) }}>
        <Ellipse cx={gx + gw / 2} cy={gy + gh / 2} rx={gw / 2} ry={gh / 2} fill={`url(#${v}-glow)`} />
      </Piece>
      <Piece u={u} box={[gx - 6, gy, gw + 12, gh]} style={{ opacity: pulse(clock, 0.35, 0.75, 3), transform: [{ scaleX: pulse(clock, 0.82, 1.12, 4) }] }}>
        <Path d={glow} stroke="#ffb36b" strokeWidth={0.8} fill="none" />
      </Piece>
    </>
  );
}

// La aleta sale del agua, avanza y se hunde
const LiveFin = ({ u, clock, x, y, s, run, phase = 0.1 }) => (
  <Piece u={u} box={[x - 13 * s, y - 10 * s, 27 * s, 15 * s]} origin={[x, y + 1]} style={{
    opacity: cycled(clock, phase, [[0, 0], [0.08, 1], [0.62, 1], [0.72, 0], [1, 0]]),
    transform: [{ translateX: cycled(clock, phase, [[0, 0], [0.72, -run * u], [1, -run * u]]) }, { scaleY: cycled(clock, phase, [[0, 0.05], [0.12, 1], [0.58, 1], [0.72, 0.05], [1, 0.05]]) }],
  }}>
    <Fin x={x} y={y} s={s} />
  </Piece>
);

function LiveBird({ id, u, clock, x, y, s, tail, swing = 5 }) {
  const v = `${id}-b`;
  return (
    <>
      <Piece u={u} box={[x - 18 * s, y, 26 * s, (tail + 10) * s]} origin={[x - 4.6 * s, y + 3 * s]} defs={only(v, 'teal')} style={{ transform: [{ rotate: swayDeg(clock, swing) }] }}>
        <Guardabarranco id={v} x={x} y={y} s={s} tail={tail} part="tail" />
      </Piece>
      <Piece u={u} box={[x - 10 * s, y - 26 * s, 28 * s, 37 * s]} defs={only(v, 'teal', 'bird')}>
        <Guardabarranco id={v} x={x} y={y} s={s} tail={tail} part="body" />
      </Piece>
    </>
  );
}
const LiveStars = ({ u, clock, stars }) => stars.map(([x, y, r], i) => <LiveSpark key={`${x}-${y}`} u={u} clock={clock} x={x} y={y} r={r * 1.8} k={0.2} fill="#fff" phase={(i * 0.29) % 0.75} min={0.3} max={1} length={0.24} />);

const SHORE = 151.5; // la orilla cae justo bajo el nombre
const PEAK = { x: 80, h: 50 };
const STARS = [[22, 40, 1.6], [64, 26, 1.3], [184, 40, 1.5], [18, 92, 1.3], [183, 104, 1.1], [44, 30, 0.9]];

const CARD_BIRD = { x: 91.6, y: 34.4, s: 0.84, tail: 50 };
const CARD_LAVA_RIPPLES = ripples(PEAK.x, SHORE + 34, 7, 16, 5);

export const nicaraguaCard = {
  hideEmblem: true, hideDivider: true, footerRibbon: true, yearInArt: true,
  subText: () => '', // el lema va en over(), más estrecho que el texto normal del pie para no tocar el borde
  defs: sharedDefs,
  back: (id, clock, card, live) => (
    <G>
      <Rect width={200} height={SHORE} fill={`url(#${id}-sky)`} />
      {live ? null : STARS.map(([x, y, r]) => <Path key={`${x}-${y}`} d={star4(x, y, r * 1.6, 0.2)} fill="#fff" opacity={0.75} />)}
      <Circle cx={PEAK.x} cy={SHORE - PEAK.h} r={40} fill={`url(#${id}-glow)`} />
      {live ? null : <Plume id={id} x={PEAK.x} y={SHORE - PEAK.h} s={0.95} flip={-1} />}
      <G transform={`translate(162 ${SHORE})`}><Maderas id={id} h={34} w={56} /></G>
      <G transform={`translate(${PEAK.x} ${SHORE})`}><Concepcion id={id} h={PEAK.h} w={92} /></G>
      <Cloud x={122} y={134} s={0.9} o={0.35} /><Cloud x={30} y={139} s={0.8} o={0.3} />
      {/* Lago con el reflejo */}
      <Rect y={SHORE} width={200} height={290 - SHORE} fill={`url(#${id}-lake)`} />
      <G transform={`translate(0 ${SHORE}) scale(1 -1.25)`} opacity={0.4}>
        <G transform="translate(162 0)"><Maderas id={id} h={34} w={56} /></G>
        <G transform={`translate(${PEAK.x} 0)`}><Concepcion id={id} h={PEAK.h} w={92} /></G>
      </G>
      <Ellipse cx={PEAK.x} cy={SHORE + 62} rx={20} ry={46} fill={`url(#${id}-glow)`} opacity={0.4} />
      <Path d={`M0 ${SHORE} L200 ${SHORE}`} stroke="#e4f1ff" strokeWidth={0.9} opacity={0.85} />
      <Path d={ripples(100, SHORE + 6, 18, 170, 13)} stroke="#a9d4ff" strokeWidth={0.7} fill="none" opacity={live ? 0.14 : 0.32} />
      <Path d={ripples(60, SHORE + 9, 15, 150, 61)} stroke="#ffffff" strokeWidth={0.5} fill="none" opacity={live ? 0.1 : 0.22} />
      {live ? null : <Path d={CARD_LAVA_RIPPLES} stroke="#ffb36b" strokeWidth={0.8} fill="none" opacity={0.4} />}
    </G>
  ),
  over: (id, clock, card, live) => (
    <G>
      {live ? null : EMBERS.map(([x, y, r]) => <Circle key={`${x}${y}`} cx={PEAK.x + x} cy={SHORE - PEAK.h + y} r={r} fill="#ffc46b" />)}
      {/* Rama de sacuanjoche por encima de la foto */}
      <Path d="M200 25 C 172 25 146 32 122 33 C 106 34 94 37 79 36.5" stroke="#4a3226" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M200 24.4 C 172 24.4 146 31.2 122 32.2 C 106 33.2 94 36.2 79 35.8" stroke="#8a6248" strokeWidth={0.8} fill="none" strokeLinecap="round" />
      <Leaf x={146} y={30} s={0.75} rot={-150} /><Leaf x={164} y={27} s={0.7} rot={-22} />
      <Flower id={id} x={154} y={26} s={0.62} rot={8} />
      <Flower id={id} x={170} y={29} s={0.5} rot={40} />
      <Flower id={id} x={121} y={32} s={0.45} rot={-20} />
      {live ? null : <G><Guardabarranco id={id} {...CARD_BIRD} /><Fin x={29} y={236} s={0.85} /><Boat x={171} y={236} s={0.8} /></G>}
      <SvgText x={100} y={251.6} textAnchor="middle" fontSize={5.6} fontWeight="800" fill="#dcebff" letterSpacing={0.85}>TIERRA DE LAGOS Y VOLCANES</SvgText>
      <Leaf x={92} y={264} s={0.72} rot={186} /><Leaf x={108} y={264} s={0.72} rot={-6} />
      <Flower id={id} x={100} y={264.5} s={0.95} />
    </G>
  ),
  live: ({ id, u, clock }) => (
    <>
      <LiveStars u={u} clock={clock} stars={STARS} />
      <LiveVolcano id={id} u={u} clock={clock} x={PEAK.x} y={SHORE - PEAK.h} flip={-1} />
      <LiveWater id={id} u={u} clock={clock} box={[13, SHORE + 2, 174, 74]} a={ripples(100, SHORE + 6, 11, 170, 13)} b={ripples(60, SHORE + 9, 11, 150, 61)}
        glow={CARD_LAVA_RIPPLES} glowBox={[PEAK.x - 24, SHORE + 24, 48, 52]} />
      <LiveBird id={id} u={u} clock={clock} {...CARD_BIRD} swing={3} />
      <LiveFin u={u} clock={clock} x={33} y={236} s={0.8} run={11} />
      <Piece u={u} box={[161, 224, 20, 17]} origin={[171, 236]} style={{ transform: [{ translateY: sway(clock, 0.8, u) }, { rotate: swayDeg(clock, 4) }] }}>
        <Boat x={171} y={236} s={0.8} />
      </Piece>
    </>
  ),
};

const C_SHORE = 104;
const C_PEAK = { x: 244, h: 38 };
const C_STARS = [[20, 28, 1.5], [70, 20, 1.2], [118, 34, 1.6], [300, 66, 1.3], [146, 22, 1.1]];
const C_BIRD = { x: 176, y: 53.6, s: 0.86, tail: 42 };
const C_LAVA_RIPPLES = ripples(C_PEAK.x, C_SHORE + 22, 7, 14, 5);

export const nicaraguaCover = {
  defs: (id) => [...sharedDefs(id),
    <LinearGradient key="title" id={`${id}-title`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ffffff" /><Stop offset="1" stopColor="#a9d4ff" /></LinearGradient>],
  draw: (id, clock, live) => (
    <G>
      <Rect width={320} height={C_SHORE} fill={`url(#${id}-sky)`} />
      {live ? null : C_STARS.map(([x, y, r]) => <Path key={x} d={star4(x, y, r * 1.6, 0.2)} fill="#fff" opacity={0.7} />)}
      <Circle cx={C_PEAK.x} cy={C_SHORE - C_PEAK.h} r={42} fill={`url(#${id}-glow)`} />
      {live ? null : <Plume id={id} x={C_PEAK.x} y={C_SHORE - C_PEAK.h} s={0.95} />}
      <G transform={`translate(306 ${C_SHORE})`}><Maderas id={id} h={26} w={48} /></G>
      <G transform={`translate(${C_PEAK.x} ${C_SHORE})`}><Concepcion id={id} h={C_PEAK.h} w={86} /></G>
      <Cloud x={280} y={90} s={0.8} o={0.45} />
      {live ? null : EMBERS.map(([x, y, r]) => <Circle key={`${x}${y}`} cx={C_PEAK.x + x} cy={C_SHORE - C_PEAK.h + y} r={r} fill="#ffc46b" />)}
      <Rect y={C_SHORE} width={320} height={80} fill={`url(#${id}-lake)`} />
      <G transform={`translate(0 ${C_SHORE}) scale(1 -1)`} opacity={0.4}>
        <G transform="translate(306 0)"><Maderas id={id} h={26} w={48} /></G>
        <G transform={`translate(${C_PEAK.x} 0)`}><Concepcion id={id} h={C_PEAK.h} w={86} /></G>
      </G>
      <Path d={`M0 ${C_SHORE} L320 ${C_SHORE}`} stroke="#e4f1ff" strokeWidth={0.8} opacity={0.8} />
      <Path d={`${ripples(70, C_SHORE + 7, 9, 130, 13)} ${ripples(240, C_SHORE + 5, 9, 150, 37)}`} stroke="#cfe5ff" strokeWidth={0.7} fill="none" opacity={live ? 0.16 : 0.4} />
      {live ? null : <G><Path d={C_LAVA_RIPPLES} stroke="#ffb36b" strokeWidth={0.8} fill="none" opacity={0.55} /><Fin x={40} y={119} s={1} /></G>}
      {/* Rama y guardabarranco, entre el nombre y el volcán */}
      <Path d="M226 -4 C 218 20 204 46 184 54 C 177 56.4 170 57 163 56" stroke="#4a3226" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Leaf x={212} y={30} s={0.75} rot={-160} /><Leaf x={204} y={41} s={0.7} rot={14} />
      <Flower id={id} x={207} y={35} s={0.68} rot={12} />
      <Flower id={id} x={220} y={14} s={0.6} rot={40} />
      {live ? null : <Guardabarranco id={id} {...C_BIRD} />}
      <SvgText x={17} y={66} fontFamily={GALA_FONT} fontWeight="700" fontSize={29} letterSpacing={0.3} fill={`url(#${id}-title)`}>Nicaragua</SvgText>
      <SvgText x={18} y={84} fontSize={6.6} fontWeight="800" fill="#dcebff" letterSpacing={0.85}>TIERRA DE LAGOS Y VOLCANES</SvgText>
    </G>
  ),
  live: ({ id, u, clock }) => (
    <>
      <LiveStars u={u} clock={clock} stars={C_STARS} />
      <LiveVolcano id={id} u={u} clock={clock} x={C_PEAK.x} y={C_SHORE - C_PEAK.h} />
      <LiveWater id={id} u={u} clock={clock} box={[-6, C_SHORE + 2, 332, 74]} a={`${ripples(70, C_SHORE + 7, 9, 130, 13)} ${ripples(240, C_SHORE + 5, 9, 150, 37)}`} b={`${ripples(110, C_SHORE + 10, 9, 190, 71)} ${ripples(270, C_SHORE + 9, 8, 100, 22)}`}
        glow={C_LAVA_RIPPLES} glowBox={[C_PEAK.x - 24, C_SHORE + 14, 48, 56]} />
      <LiveBird id={id} u={u} clock={clock} {...C_BIRD} />
      <LiveFin u={u} clock={clock} x={92} y={119} s={1} run={56} />
    </>
  ),
};
