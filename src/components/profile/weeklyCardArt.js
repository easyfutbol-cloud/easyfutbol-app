// Ilustraciones propias de cada carta semanal, dibujadas en el viewBox del
// escudo (200x290). Cada entrada puede tener:
//   back(id)  dentro del escudo, detrás del texto (ya recortado a INNER)
//   over(id)  dentro del escudo, encima de la sombra (sigue detrás del texto)
//   rim(id)   encima del borde (fuera del recorte), p. ej. algo que asome por la punta
//   defs(id)  gradientes que usan back/rim
//   hideEmblem  no pintar el icono grande genérico
//   footerTop   altura del pie (por defecto 232) si la ilustración necesita la punta
//   footerRibbon  pintar el pie sobre una cinta (para separarlo de los datos)
//   ownFrame    el dibujo ya rodea la foto: no se pone encima el marco del vestuario Plus
//   yearInArt   la ilustración ya muestra el año: el pie no lo repite
// En las legendarias, back y rim reciben `clock` (Animated 0→1 en bucle, o null
// si la carta va quieta) para mover sus piezas: ver legendMotion.
//
// Huecos libres del escudo, para no tapar datos:
//   arriba centro  x 80–120, y 12–36 (entre la media y la foto)
//   franja del pie y 218–262 a los lados del texto del pie (x < 58 y x > 142)
//   fondo general  todo, siempre con poca opacidad
import React from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Image as SvgImage, LinearGradient, Mask, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { AnimatedCircle, AnimatedLine, AnimatedPath, AnimatedRect, pulse, twinkle } from './legendMotion';
import { INNER, SHIELD } from './PlayerCard';
import { perPaint } from '../../utils/plusTint';
import { plusSigned } from '../../utils/plusLook';
import { nicaraguaCard } from './nicaraguaArt';

// Pieza de una capa nativa: un SVG pequeño (en coordenadas de la carta, recortado
// a `box` = [x, y, ancho, alto]) dentro de una vista que mueve el reloj nativo
// (opacidad, escala, giro, desplazamiento). `origin` es el punto de giro/escala.
export function Piece({ u, box, defs, style, origin, children }) {
  const [x, y, w, h] = box;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x * u, top: y * u, width: w * u, height: h * u }, origin ? { transformOrigin: [(origin[0] - x) * u, (origin[1] - y) * u, 0] } : null, style]}>
      <Svg width={w * u} height={h * u} viewBox={`${x} ${y} ${w} ${h}`}>
        {defs ? <Defs>{defs}</Defs> : null}
        {children}
      </Svg>
    </Animated.View>
  );
}
/**
 * Brillo que cruza la carta por el driver nativo, sin redibujar SVG.
 * Una "ventana" rotada (A) se desplaza con overflow hidden; dentro, la forma
 * a iluminar (B) hace el movimiento contrario y queda quieta sobre la carta,
 * así el brillo sigue recortado por el escudo, el logo o el marco.
 * El degradado del original se aproxima con capas de distinto ancho.
 * `center`: posición del centro de la franja (eje x girado, respecto a
 * `origin`), ya interpolada del reloj nativo.
 */
export function NativeSweep({ u, center, angle, origin, width, height, peak, content, steps = [1, 0.62, 0.3] }) {
  const [ox, oy] = origin;
  return steps.map((k) => {
    const w = width * k;
    return (
      <Animated.View
        key={k}
        pointerEvents="none"
        style={{
          position: 'absolute', overflow: 'hidden', width: w * u, height: height * u,
          left: (ox - w / 2) * u, top: (oy - height / 2) * u,
          transform: [{ rotate: `${angle}deg` }, { translateX: Animated.multiply(center, u) }],
        }}
      >
        <Animated.View
          style={{
            position: 'absolute', width: 200 * u, height: 290 * u,
            left: -(ox - w / 2) * u, top: -(oy - height / 2) * u,
            transformOrigin: [ox * u, oy * u, 0],
            transform: [{ translateX: Animated.multiply(center, -u) }, { rotate: `${-angle}deg` }],
            opacity: peak / steps.length,
          }}
        >
          <Svg width={200 * u} height={290 * u} viewBox="0 0 200 290">{content}</Svg>
        </Animated.View>
      </Animated.View>
    );
  });
}
export const LiveRoot = ({ children }) => <View pointerEvents="none" style={StyleSheet.absoluteFill}>{children}</View>;
// Halo que late: círculo de radio rMax con la escala entre rMin/rMax y 1.
export const LiveHalo = ({ u, defs, clock, cx, cy, rMin, rMax, fill, cycles = 3, opacity }) => (
  <Piece u={u} box={[cx - rMax, cy - rMax, rMax * 2, rMax * 2]} defs={defs} style={{ opacity: opacity || 1, transform: [{ scale: pulse(clock, rMin / rMax, 1, cycles) }] }}>
    <Circle cx={cx} cy={cy} r={rMax} fill={fill} />
  </Piece>
);
// Destello que parpadea
export const LiveSpark = ({ u, clock, x, y, r, k, fill, phase, min, max, length }) => (
  <Piece u={u} box={[x - r - 0.5, y - r - 0.5, r * 2 + 1, r * 2 + 1]} style={{ opacity: twinkle(clock, phase, min, max, length) }}>
    <Path d={star4(x, y, r, k)} fill={fill} />
  </Piece>
);

/**
 * Destellos sueltos en capa nativa: cada estrella se enciende a su hora, crece,
 * gira y flota un poco. items: [[x, y, radio], ...]. Deja margen alrededor de
 * lo que no deben tapar: crecen hasta 1,35 veces y flotan `drift` unidades.
 */
export function LiveGlints({ u, clock, items, fill, drift = 2.5 }) {
  return items.map(([x, y, r], i) => {
    const phase = 0.02 + ((i * 0.381) % 1) * 0.68;
    const half = r * 1.4 + 0.5;
    return (
      <Piece key={i} u={u} box={[x - half, y - half, half * 2, half * 2]} style={{
        opacity: twinkle(clock, phase, 0.18, 1, 0.28),
        transform: [
          { translateY: clock.interpolate({ inputRange: [0, 0.5, 1], outputRange: i % 2 ? [0, -drift * u, 0] : [-drift * u, 0, -drift * u] }) },
          { scale: twinkle(clock, phase, 0.6, 1.35, 0.28) },
          { rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) },
        ],
      }}>
        <Path d={star4(x, y, r, 0.22)} fill={fill} />
      </Piece>
    );
  });
}

export const star4 = (x, y, r, k = 0.28) => `M${x} ${y - r} L${x + r * k} ${y - r * k} L${x + r} ${y} L${x + r * k} ${y + r * k} L${x} ${y + r} L${x - r * k} ${y + r * k} L${x - r} ${y} L${x - r * k} ${y - r * k} Z`;

// Rey Mago visto de espaldas, mirando a la estrella. Pies en (0,0), mide unas
// 80 unidades hacia arriba. kind: 'crown' (corona de picos y melena), 'turban'
// (turbante con joya y pluma) o 'cap' (gorro con corona). Silueta oscura con el
// tocado en oro y el ribete de la capa en el color de cada rey.
export function King({ x, y, s, kind, fill, gold, trim }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      {/* Túnica y capa larga por la espalda, con ribete de color */}
      <Path d="M-20 0 C -17 -14 -14 -28 -12 -40 L 12 -40 C 14 -28 17 -14 20 0 Z" fill={fill} />
      <Path d="M-14.5 -38 L -18 -4 C -6 -1 6 -1 18 -4 L 14.5 -38 Z" fill={fill} />
      <Path d="M-14.5 -38 L -18 -4 C -6 -1 6 -1 18 -4 L 14.5 -38" stroke={trim} strokeWidth={1.1} fill="none" opacity={0.9} />
      {/* Esclavina sobre los hombros */}
      <Path d="M-14 -40 C -15.5 -46 -13 -52 -7.5 -54.5 L 7.5 -54.5 C 13 -52 15.5 -46 14 -40 C 8 -38 -8 -38 -14 -40 Z" fill={fill} />
      <Path d="M-14 -40 C -8 -38 8 -38 14 -40" stroke={gold} strokeWidth={0.7} fill="none" opacity={0.7} />
      <Path d="M-4 -54 L 4 -54 L 4.5 -58 L -4.5 -58 Z" fill={fill} />
      <Circle cx={0} cy={-63} r={7} fill={fill} />
      {kind === 'crown' ? (
        <G>
          <Path d="M-7.5 -66 L 7.5 -66 L 7.5 -69 L -7.5 -69 Z" fill={gold} />
          <Path d="M-7.5 -69 L -8.5 -77 L -4.5 -72.5 L -2 -79 L 0 -73 L 2 -79 L 4.5 -72.5 L 8.5 -77 L 7.5 -69 Z" fill={gold} />
          <Circle cx={0} cy={-67.5} r={0.9} fill={trim} />
        </G>
      ) : null}
      {kind === 'turban' ? (
        <G>
          <Path d="M-9 -64 C -10.5 -73 -5 -78 0 -78 C 5 -78 10.5 -73 9 -64 C 4 -62 -4 -62 -9 -64 Z" fill={fill} />
          <Path d="M-9 -65.5 Q 0 -63 9 -65.5 L 8.8 -67.5 Q 0 -65 -8.8 -67.5 Z" fill={gold} />
          <Path d="M0 -77 C -1.5 -80.5 0 -84 2.5 -86 C 3 -83 2.5 -80 0.8 -77 Z" fill={gold} />
          <Circle cx={0} cy={-76} r={1.6} fill={gold} />
        </G>
      ) : null}
      {kind === 'cap' ? (
        <G>
          <Path d="M-8 -66 C -9 -76 9 -76 8 -66 Z" fill={fill} />
          <Path d="M-8.2 -65.5 L 8.2 -65.5 L 8.2 -68 L 5.5 -70.5 L 2.7 -68 L 0 -71 L -2.7 -68 L -5.5 -70.5 L -8.2 -68 Z" fill={gold} />
          <Circle cx={0} cy={-75.5} r={1.5} fill={gold} />
        </G>
      ) : null}
    </G>
  );
}

// Los tres Reyes en fila, de espaldas: [x, y de los pies, escala, tocado, color de la capa]
const KINGS = [[77, 301, 0.6, 'crown', '#c21d45'], [123, 301, 0.6, 'cap', '#1fa36b'], [100, 304, 0.64, 'turban', '#2f6dff']];

const REYES_SPARKS = [[100, 304 - 76 * 0.64, 0.15], [77 - 1.2, 301 - 75 * 0.6, 0.5], [123, 301 - 72 * 0.6, 0.8]];

const reyes = {
  hideEmblem: true,
  footerTop: 226, // el pie sube: los Reyes ocupan la punta del escudo
  footerRibbon: true, // y va sobre una cinta para separarlo de los datos
  defs: (id) => [
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fff6d0" stopOpacity="0.95" />
      <Stop offset="0.25" stopColor="#ffd56b" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="tail" id={`${id}-tail`} x1="1" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff2c2" stopOpacity="0.8" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="horizon" id={`${id}-horizon`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffcf7a" stopOpacity="0.6" />
      <Stop offset="0.5" stopColor="#b07ae8" stopOpacity="0.35" />
      <Stop offset="1" stopColor="#9a6fe0" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="dune" id={`${id}-dune`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#3b2370" />
      <Stop offset="1" stopColor="#150a2e" />
    </LinearGradient>,
  ],
  back: (id, clock, card, live) => (
    <G>
      {/* Vía láctea: banda suave en diagonal */}
      <Path d="M-20 120 Q 90 40 220 10 L220 50 Q 100 80 -20 160 Z" fill="#b9a2ff" opacity={0.07} />

      {/* Estrella de Oriente: cola hacia abajo-izquierda, halo y destello */}
      <Path d="M100 34 L18 103 L28 111 Z" fill={`url(#${id}-tail)`} opacity={0.55} />
      <Path d="M100 34 L40 119 L46 121 Z" fill={`url(#${id}-tail)`} opacity={0.35} />
      {live ? null : <G>{clock
        ? <AnimatedCircle cx={100} cy={34} r={pulse(clock, 19, 27, 3)} opacity={pulse(clock, 0.75, 1, 3)} fill={`url(#${id}-halo)`} />
        : <Circle cx={100} cy={34} r={22} fill={`url(#${id}-halo)`} />}
      <Path d={star4(100, 34, 13, 0.16)} fill="#fff6d0" />
      {clock
        ? <AnimatedPath d={star4(100, 34, 9, 0.2)} fill="#ffffff" rotation={45} originX={100} originY={34} opacity={pulse(clock, 0.25, 1, 3)} />
        : <Path d={star4(100, 34, 7, 0.2)} fill="#ffffff" rotation={45} originX={100} originY={34} opacity={0.9} />}</G>}

    </G>
  ),
  // Encima de la sombra del escudo, para que los Reyes destaquen a contraluz
  over: (id, clock, card, live) => (
    <G>
      {/* Resplandor en el horizonte detrás de los Reyes */}
      <Ellipse cx={100} cy={268} rx={80} ry={30} fill={`url(#${id}-horizon)`} />

      {/* Los tres Reyes Magos de espaldas, mirando a la estrella */}
      {KINGS.map(([x, y, sc, kind, trim]) => (
        <King key={kind} x={x} y={y} s={sc} kind={kind} fill="#07031a" gold="#e8b84f" trim={trim} />
      ))}
      {/* Destellos en los tocados */}
      {clock && !live ? REYES_SPARKS.map(([x, y, phase], i) => (
        <AnimatedPath key={i} d={star4(x, y, 3.2, 0.16)} fill="#ffffff" opacity={twinkle(clock, phase, 0, 1, 0.14)} />
      )) : null}

      {/* Suelo */}
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = reyes.defs(pid);
    return (
      <LiveRoot>
        <LiveHalo u={u} defs={defs} clock={clock} cx={100} cy={34} rMin={19} rMax={27} fill={`url(#${pid}-halo)`} opacity={pulse(clock, 0.75, 1, 3)} />
        <Piece u={u} box={[86, 20, 28, 28]}><Path d={star4(100, 34, 13, 0.16)} fill="#fff6d0" /></Piece>
        <Piece u={u} box={[89, 23, 22, 22]} style={{ opacity: pulse(clock, 0.25, 1, 3) }}>
          <Path d={star4(100, 34, 9, 0.2)} fill="#ffffff" rotation={45} originX={100} originY={34} />
        </Piece>
        {REYES_SPARKS.map(([x, y, phase], i) => <LiveSpark key={i} u={u} clock={clock} x={x} y={y} r={3.2} k={0.16} fill="#ffffff" phase={phase} min={0} max={1} length={0.14} />)}
      </LiveRoot>
    );
  },
};

// Cuesta de enero: una cuesta nevada que sube por la punta del escudo y un
// jugador subiéndola con el balón, con sus huellas detrás.
const slopeY = (x) => 293 - x * 0.23; // la cuesta: sube hacia la derecha

function Runner({ x, y, shirt, shorts, skin, socks, boots, hair }) {
  // Jugador en carrera, de perfil hacia la derecha, inclinado hacia delante,
  // con equipación: camiseta, pantalón largo hasta medio muslo, piernas al aire,
  // medias hasta la rodilla y botas. Pies en (x, y).
  return (
    <G transform={`translate(${x} ${y}) scale(0.88)`}>
      {/* Brazo de atrás */}
      <Path d="M0.4 -17.6 L -2.6 -14.6 L -1.4 -12.2" stroke={skin} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* Pierna de atrás: muslo, media y bota */}
      <Path d="M-3.2 -8.2 L -0.8 -7.2 L -3.8 -3.4 L -5.8 -4.8 Z" fill={skin} />
      <Path d="M-5.6 -4.9 L -3.9 -3.5 L -9 -5.2 L -9.6 -7 Z" fill={socks} />
      <Path d="M-9.6 -7 L -9 -5.2 L -11.4 -5.5 C -11.9 -6.4 -11.2 -7.2 -9.6 -7 Z" fill={boots} />
      {/* Pierna de delante */}
      <Path d="M0.6 -8 L 3 -8.6 L 6.2 -5.2 L 4.2 -4 Z" fill={skin} />
      <Path d="M4.1 -4.4 L 6.2 -5.1 L 5 -0.8 L 3.2 -0.8 Z" fill={socks} />
      <Path d="M3 -1.2 L 5.2 -1.4 C 6.4 -1.3 7 -0.9 6.9 0 L 3 0 Z" fill={boots} />
      {/* Pantalón: largo y con una pernera por pierna */}
      <Path d="M-3.1 -11 L 3.3 -10.2 L 4.8 -6.4 L 1.6 -5.6 L 0.3 -7.6 L -2.4 -5 L -4.6 -6.6 Z" fill={shorts} />
      {/* Camiseta */}
      <Path d="M-1 -18.6 C 1 -19.4 3.6 -19 4.8 -17.6 L 3.3 -10 L -3 -10.8 Z" fill={shirt} />
      {/* Brazo de delante, con la manga */}
      <Path d="M3.6 -17.4 L 5.8 -14 L 8.2 -15.4" stroke={skin} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M2.6 -18.4 L 5 -17.8 L 5.6 -15.6 L 3.6 -15 Z" fill={shirt} />
      {/* Cabeza con pelo */}
      <Circle cx={3.3} cy={-21.1} r={2.3} fill={skin} />
      <Path d="M1 -21.4 C 1 -23.6 3 -24.2 4.6 -23.6 C 5.4 -23.2 5.7 -22.6 5.6 -22 C 4.2 -22.6 2.6 -22 2 -20.4 Z" fill={hair} />
    </G>
  );
}

const cuesta = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="snow" id={`${id}-snow`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#f4f9ff" />
      <Stop offset="1" stopColor="#8fb3d6" />
    </LinearGradient>,
    <RadialGradient key="moonlight" id={`${id}-moonlight`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#cfe3f5" stopOpacity="0.35" />
      <Stop offset="1" stopColor="#cfe3f5" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const runnerX = 108;
    const ballX = 120;
    return (
      <G>
        <Ellipse cx={110} cy={268} rx={70} ry={24} fill={`url(#${id}-moonlight)`} />
        {/* Cuesta nevada con su borde iluminado */}
        <Path d={`M0 ${slopeY(0)} L200 ${slopeY(200)} L200 290 L0 290 Z`} fill={`url(#${id}-snow)`} />
        <Path d={`M0 ${slopeY(0)} L200 ${slopeY(200)}`} stroke="#ffffff" strokeWidth={0.8} opacity={0.9} />
        {/* Huellas cuesta abajo */}
        {[62, 71, 80, 89, 98].map((x, i) => (
          <Ellipse key={x} cx={x} cy={slopeY(x) + (i % 2 ? 2.6 : 4.2)} rx={1.6} ry={0.8} fill="#6f93b8" opacity={0.55 + i * 0.06} rotation={-15} originX={x} originY={slopeY(x) + 3} />
        ))}
        {/* El jugador subiendo con el balón */}
        {/* Monigote todo naranja (silueta lisa, sin ropa marcada) */}
        <Runner x={runnerX} y={slopeY(runnerX) + 0.4} shirt="#ff5a00" shorts="#ff5a00" skin="#ff5a00" socks="#ff5a00" boots="#ff5a00" hair="#ff5a00" />
        <Circle cx={ballX} cy={slopeY(ballX) - 2.4} r={2.6} fill="#ffffff" stroke="#0a1a2c" strokeWidth={0.6} />
        <Path d={`M${ballX - 0.9} ${slopeY(ballX) - 3.2} L${ballX + 0.9} ${slopeY(ballX) - 3.2} L${ballX + 1.3} ${slopeY(ballX) - 1.9} L${ballX} ${slopeY(ballX) - 1.1} L${ballX - 1.3} ${slopeY(ballX) - 1.9} Z`} fill="#0a1a2c" />
        {/* Banderín de la cima, arriba a la derecha */}
        <Path d={`M152 ${slopeY(152)} L152 ${slopeY(152) - 10}`} stroke="#0a1a2c" strokeWidth={0.9} />
        <Path d={`M152 ${slopeY(152) - 10} L145 ${slopeY(152) - 8} L152 ${slopeY(152) - 6} Z`} fill="#ff5a00" />
      </G>
    );
  },
};

// Fin de año: reloj dando las doce arriba, fuegos artificiales que estallan
// (animados en la legendaria) y, en la punta, el año en dorado con letra de gala.
const FIREWORKS = [
  // [x, y, radio, fase, color]
  [40, 60, 22, 0.05, '#ffd56b'],
  [166, 126, 20, 0.38, '#ff8a3d'],
  [34, 150, 17, 0.62, '#ffffff'],
  [170, 44, 15, 0.8, '#ff9ee0'],
];

export function Firework({ x, y, r, phase, color, clock }) {
  const rays = 12;
  if (!clock) {
    return (
      <G opacity={0.55}>
        {Array.from({ length: rays }, (_, k) => {
          const a = (k / rays) * Math.PI * 2;
          return <Path key={k} d={`M${x + r * 0.35 * Math.cos(a)} ${y + r * 0.35 * Math.sin(a)} L${x + r * Math.cos(a)} ${y + r * Math.sin(a)}`} stroke={color} strokeWidth={1.3} strokeLinecap="round" />;
        })}
      </G>
    );
  }
  // Estalla: los rayos crecen desde el centro y se apagan
  const p = Math.min(phase, 0.7);
  const grow = clock.interpolate({ inputRange: [0, p, p + 0.12, p + 0.3, 1], outputRange: [0.15, 0.15, 0.85, 1.1, 1.1] });
  const fade = clock.interpolate({ inputRange: [0, p, p + 0.04, p + 0.2, p + 0.3, 1], outputRange: [0, 0, 1, 0.8, 0, 0] });
  return Array.from({ length: rays }, (_, k) => {
    const a = (k / rays) * Math.PI * 2;
    const c = Math.cos(a); const s2 = Math.sin(a);
    return (
      <AnimatedLine
        key={k}
        x1={grow.interpolate({ inputRange: [0, 2], outputRange: [x, x + 2 * r * 0.55 * c] })}
        y1={grow.interpolate({ inputRange: [0, 2], outputRange: [y, y + 2 * r * 0.55 * s2] })}
        x2={grow.interpolate({ inputRange: [0, 2], outputRange: [x, x + 2 * r * c] })}
        y2={grow.interpolate({ inputRange: [0, 2], outputRange: [y, y + 2 * r * s2] })}
        stroke={color}
        strokeWidth={1.3}
        strokeLinecap="round"
        opacity={fade}
      />
    );
  });
}

// Fuego artificial en capa nativa: los rayos (de 0,55·r a r) crecen desde el
// centro con la escala y se apagan con la opacidad, como en Firework.
export function LiveFirework({ u, clock, x, y, r, phase, color }) {
  const p = Math.min(phase, 0.7);
  const grow = clock.interpolate({ inputRange: [0, p, p + 0.12, p + 0.3, 1], outputRange: [0.15, 0.15, 0.85, 1.1, 1.1] });
  const fade = clock.interpolate({ inputRange: [0, p, p + 0.04, p + 0.2, p + 0.3, 1], outputRange: [0, 0, 1, 0.8, 0, 0] });
  const R = r + 1;
  return (
    <Piece u={u} box={[x - R, y - R, R * 2, R * 2]} style={{ opacity: fade, transform: [{ scale: grow }] }}>
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2;
        return <Path key={k} d={`M${x + r * 0.55 * Math.cos(a)} ${y + r * 0.55 * Math.sin(a)} L${x + r * Math.cos(a)} ${y + r * Math.sin(a)}`} stroke={color} strokeWidth={1.3 / 1.1} strokeLinecap="round" />;
      })}
    </Piece>
  );
}

// Esfera del reloj de Fin de año dando las doce
function MidnightClock() {
  return (
    <G>
      <Circle cx={100} cy={34} r={12} fill="#120e24" stroke="#ffd56b" strokeWidth={1.6} />
      <Circle cx={100} cy={34} r={10.2} fill="none" stroke="#ffd56b" strokeWidth={0.3} opacity={0.6} />
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2 - Math.PI / 2;
        const r1 = k % 3 === 0 ? 7.4 : 8.4;
        return <Path key={k} d={`M${100 + r1 * Math.cos(a)} ${34 + r1 * Math.sin(a)} L${100 + 9.6 * Math.cos(a)} ${34 + 9.6 * Math.sin(a)}`} stroke="#ffd56b" strokeWidth={k % 3 === 0 ? 1 : 0.5} strokeLinecap="round" />;
      })}
      {/* Las dos agujas en las 12 */}
      <Path d="M100 34 L100 25.4" stroke="#fff4bf" strokeWidth={1.3} strokeLinecap="round" />
      <Path d="M100 34 L100 28.6" stroke="#ffd56b" strokeWidth={2} strokeLinecap="round" />
      <Circle cx={100} cy={34} r={1.1} fill="#ffd56b" />
    </G>
  );
}

// Tipografía de gala para el año: Didot en iOS (serif de alto contraste), serif en Android
export const GALA_FONT = Platform.select({ ios: 'Didot', default: 'serif' });

const finDeAno = {
  hideEmblem: true,
  yearInArt: true, // el año ya va grande en la punta: no repetirlo en el pie
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="clockglow" id={`${id}-clockglow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd56b" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-goldtext`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f3c94e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    <RadialGradient key="toast" id={`${id}-toast`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffcf7a" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id, clock, card, live) => (live ? null : (
    <G>
      {FIREWORKS.map(([x, y, r, phase, color], i) => <Firework key={i} x={x} y={y} r={r} phase={phase} color={color} clock={clock} />)}

      {/* Reloj dando las doce, arriba en el centro */}
      {clock
        ? <AnimatedCircle cx={100} cy={34} r={pulse(clock, 18, 23, 2)} fill={`url(#${id}-clockglow)`} />
        : <Circle cx={100} cy={34} r={20} fill={`url(#${id}-clockglow)`} />}
      <MidnightClock />
    </G>
  )),
  over: (id, clock, card, live) => (
    <G>
      <Ellipse cx={100} cy={258} rx={58} ry={20} fill={`url(#${id}-toast)`} />
      {/* El año en dorado, con letra de gala */}
      <SvgText x={100} y={267} textAnchor="middle" fontFamily={GALA_FONT} fontWeight="700" fontSize={21} letterSpacing={1.5} fill={`url(#${id}-goldtext)`} stroke="#6b4b0f" strokeWidth={0.35}>2026</SvgText>
      {/* Destellos a los lados */}
      {live ? null : [[66, 259, 0.2], [134, 259, 0.6]].map(([x, y, phase], i) => (
        clock
          ? <AnimatedPath key={i} d={star4(x, y, 3.6, 0.18)} fill="#fff4bf" opacity={twinkle(clock, phase, 0.25, 1, 0.3)} />
          : <Path key={i} d={star4(x, y, 3, 0.18)} fill="#fff4bf" opacity={0.8} />
      ))}
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = finDeAno.defs(pid);
    return (
      <LiveRoot>
        {FIREWORKS.map(([x, y, r, phase, color], i) => <LiveFirework key={i} u={u} clock={clock} x={x} y={y} r={r} phase={phase} color={color} />)}
        <LiveHalo u={u} defs={defs} clock={clock} cx={100} cy={34} rMin={18} rMax={23} cycles={2} fill={`url(#${pid}-clockglow)`} />
        <Piece u={u} box={[86, 20, 28, 28]}><MidnightClock /></Piece>
        {[[66, 259, 0.2], [134, 259, 0.6]].map(([x, y, phase], i) => <LiveSpark key={i} u={u} clock={clock} x={x} y={y} r={3.6} k={0.18} fill="#fff4bf" phase={phase} min={0.25} max={1} length={0.3} />)}
      </LiveRoot>
    );
  },
};

// Blue Monday: llueve en toda la carta, menos debajo del paraguas. En la punta,
// el monigote naranja se tapa con un paraguas que es medio balón.
const UMB = { x: 99, g: 275.5 }; // pies del monigote
const CANOPY = { cx: UMB.x + 2, cy: UMB.g - 20, r: 9.5 };
const RAIN = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 37.7) % 200;
  const y = (i * 61.3) % 290;
  return [x, y, 5 + ((i * 7) % 5)];
});
const underUmbrella = (x, y) => Math.abs(x - CANOPY.cx) < CANOPY.r + 1.5 && y > CANOPY.cy - CANOPY.r - 1;

const blueMonday = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <ClipPath key="canopy" id={`${id}-canopy`}>
      <Path d={`M${CANOPY.cx - CANOPY.r} ${CANOPY.cy} A ${CANOPY.r} ${CANOPY.r} 0 0 1 ${CANOPY.cx + CANOPY.r} ${CANOPY.cy} Z`} />
    </ClipPath>,
    <RadialGradient key="lamp" id={`${id}-lamp`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffb36b" stopOpacity="0.35" />
      <Stop offset="1" stopColor="#ffb36b" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: () => (
    <G>
      {RAIN.filter(([x, y]) => y < 244).map(([x, y, l]) => (
        <Path key={`${x}-${y}`} d={`M${x} ${y} L${x - l * 0.3} ${y + l}`} stroke="#b9c6ff" strokeWidth={0.7} strokeLinecap="round" opacity={0.35} />
      ))}
    </G>
  ),
  over: (id) => {
    const { x, g } = UMB;
    const { cx, cy, r } = CANOPY;
    return (
      <G>
        {/* Un poco de luz cálida bajo el paraguas */}
        <Ellipse cx={cx - 1} cy={g - 8} rx={16} ry={14} fill={`url(#${id}-lamp)`} />
        {/* Lluvia en la punta, que no cae bajo el paraguas */}
        {RAIN.map(([rx, ry, l], i) => [rx, 248 + (ry % 34), l * 0.8, i]).filter(([rx, ry]) => !underUmbrella(rx, ry) && !underUmbrella(rx - 2, ry + 5)).map(([rx, ry, l, i]) => (
          <Path key={i} d={`M${rx} ${ry} L${rx - l * 0.3} ${ry + l}`} stroke="#d6e0ff" strokeWidth={0.6} strokeLinecap="round" opacity={0.6} />
        ))}
        {/* Ondas de las gotas en el suelo, fuera del paraguas */}
        {[[82, g + 0.5], [121, g - 0.5], [90, g + 2.5]].map(([ox, oy]) => (
          <Ellipse key={ox} cx={ox} cy={oy} rx={2.4} ry={0.7} stroke="#d6e0ff" strokeWidth={0.4} fill="none" opacity={0.55} />
        ))}
        {/* El monigote naranja */}
        <G fill="#ff5a00" stroke="#ff5a00" strokeLinecap="round" strokeLinejoin="round">
          <Path d={`M${x - 1.1} ${g - 6.5} L${x - 1.5} ${g}`} strokeWidth={1.8} fill="none" />
          <Path d={`M${x + 1.1} ${g - 6.5} L${x + 1.7} ${g}`} strokeWidth={1.8} fill="none" />
          <Path d={`M${x - 2.4} ${g - 13} L${x + 2.4} ${g - 13} L${x + 2} ${g - 6} L${x - 2} ${g - 6} Z`} strokeWidth={0.6} />
          <Path d={`M${x - 2.1} ${g - 12.2} L${x - 3.1} ${g - 7.2}`} strokeWidth={1.3} fill="none" />
          <Path d={`M${x + 2.1} ${g - 12.2} L${cx} ${g - 15.4}`} strokeWidth={1.3} fill="none" />
          <Circle cx={x} cy={g - 15.8} r={2.2} stroke="none" />
        </G>
        {/* Paraguas: mango, varilla y medio balón */}
        <Path d={`M${cx} ${cy} L${cx} ${g - 14} Q ${cx} ${g - 12.4} ${cx - 1.4} ${g - 12.8}`} stroke="#e8ecff" strokeWidth={0.6} fill="none" strokeLinecap="round" />
        <G clipPath={`url(#${id}-canopy)`}>
          <Circle cx={cx} cy={cy} r={r} fill="#ffffff" />
          <Path d={`M${cx - 2.4} ${cy - 6.4} L${cx + 2.4} ${cy - 6.4} L${cx + 3.6} ${cy - 2.6} L${cx} ${cy - 0.2} L${cx - 3.6} ${cy - 2.6} Z`} fill="#141a33" />
          <Path d={`M${cx - 9.5} ${cy - 3.6} L${cx - 6.2} ${cy - 4.4} L${cx - 5} ${cy - 0.6} L${cx - 9.5} ${cy + 1} Z`} fill="#141a33" />
          <Path d={`M${cx + 9.5} ${cy - 3.6} L${cx + 6.2} ${cy - 4.4} L${cx + 5} ${cy - 0.6} L${cx + 9.5} ${cy + 1} Z`} fill="#141a33" />
          <Path d={`M${cx - 2.4} ${cy - 6.4} L${cx - 4.6} ${cy - 8.6} M${cx + 2.4} ${cy - 6.4} L${cx + 4.6} ${cy - 8.6} M${cx - 3.6} ${cy - 2.6} L${cx - 6.2} ${cy - 4.4} M${cx + 3.6} ${cy - 2.6} L${cx + 6.2} ${cy - 4.4}`} stroke="#141a33" strokeWidth={0.5} />
        </G>
        {/* Borde de abajo en ondas, como las varillas de un paraguas */}
        <Path d={`M${cx - r} ${cy} Q ${cx - r * 0.75} ${cy - 1.6} ${cx - r * 0.5} ${cy} Q ${cx - r * 0.25} ${cy - 1.6} ${cx} ${cy} Q ${cx + r * 0.25} ${cy - 1.6} ${cx + r * 0.5} ${cy} Q ${cx + r * 0.75} ${cy - 1.6} ${cx + r} ${cy}`} fill="#1d2a6b" stroke="#ffffff" strokeWidth={0.5} />
        <Circle cx={cx} cy={cy - r} r={0.7} fill="#e8ecff" />
      </G>
    );
  },
};

// Semana del portero: la carta es una portería (larguero y postes con la red
// detrás) y en la punta dos guantes naranjas atrapan el balón.
// Mano izquierda con guante, vista de frente, centrada en el balón (0, 0):
// palma a la izquierda del balón, cuatro dedos abiertos hacia arriba y el
// pulgar hacia el centro, tocando el del otro guante.
const FINGERS = [
  [-6.2, -4.6, -5.4, -14.2], // índice
  [-9.4, -4.4, -10.4, -15], // corazón
  [-12.4, -3.4, -14.8, -12.6], // anular
  [-14.2, -0.8, -18.4, -7.8], // meñique
  [-3.6, -2.6, -1.1, -9.2], // pulgar
];

function Glove({ flip }) {
  const fingers = FINGERS.map(([x1, y1, x2, y2]) => `M${x1} ${y1} L${x2} ${y2}`).join(' ');
  return (
    <G transform={flip ? 'scale(-1 1)' : undefined}>
      {/* Contorno oscuro y luego el guante naranja */}
      <Path d={fingers} stroke="#3d1200" strokeWidth={4.4} strokeLinecap="round" fill="none" />
      <Ellipse cx={-9} cy={1.5} rx={6.4} ry={7.4} fill="#3d1200" />
      <Path d="M-15.6 6 L -3 6.6 L -3.6 14.2 L -14.6 13.6 Z" fill="#3d1200" />
      <Path d={fingers} stroke="#ff5a00" strokeWidth={3.2} strokeLinecap="round" fill="none" />
      <Ellipse cx={-9} cy={1.5} rx={5.8} ry={6.8} fill="#ff5a00" />
      {/* Muñequera blanca con su banda */}
      <Path d="M-15 6.6 L -3.6 7.2 L -4.1 13.6 L -14.2 13 Z" fill="#ff5a00" />
      <Path d="M-14.8 8.6 L -3.8 9.2 L -3.9 11.2 L -14.6 10.6 Z" fill="#ffffff" />
      {/* Brillo en los dedos */}
      <Path d="M-5.9 -7 L -5.5 -12 M-9.7 -7 L -10.1 -12.6 M-12.9 -5.6 L -14.2 -10.4" stroke="#ffb07a" strokeWidth={0.7} strokeLinecap="round" />
    </G>
  );
}

const portero = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  back: () => (
    <G>
      {/* Fondo de la portería: la red se va hacia atrás */}
      <Path d="M30 44 L170 44 L170 214 L30 214 Z" fill="#000000" opacity={0.18} />
      <Path d="M17 30 L30 44 M183 30 L170 44 M17 240 L30 214 M183 240 L170 214 M30 44 L170 44 M30 44 L30 214 M170 44 L170 214" stroke="#d9ffe6" strokeWidth={0.6} opacity={0.35} />
      {/* Larguero y postes */}
      <Path d="M17 248 L17 30 L183 30 L183 248" stroke="#000000" strokeWidth={5} opacity={0.25} fill="none" transform="translate(1.2 1.6)" />
      <Path d="M17 248 L17 30 L183 30 L183 248" stroke="#ffffff" strokeWidth={4} fill="none" strokeLinejoin="round" />
      <Path d="M15.6 248 L15.6 28.6 L184.4 28.6 L184.4 248" stroke="#d9ffe6" strokeWidth={0.6} fill="none" opacity={0.8} />
    </G>
  ),
  over: () => {
    const cx = 100; const cy = 265;
    return (
      <G>
        {/* Líneas de velocidad del balón que llega */}
        <Path d="M58 250 L72 256 M56 260 L70 263 M142 250 L128 256 M144 260 L130 263" stroke="#d9ffe6" strokeWidth={0.7} strokeLinecap="round" opacity={0.55} />
        <G transform={`translate(${cx} ${cy}) scale(1.08)`}>
          <Glove />
          <Glove flip />
          <Circle r={7} fill="#ffffff" stroke="#04140a" strokeWidth={0.7} />
          <Path d="M-2.1 -2.3 L2.1 -2.3 L3.3 1.4 L0 3.7 L-3.3 1.4 Z" fill="#04140a" />
          <Path d="M-2.1 -2.3 L-3.1 -5.8 M2.1 -2.3 L3.1 -5.8 M3.3 1.4 L6.6 2.1 M0 3.7 L0 6.8 M-3.3 1.4 L-6.6 2.1" stroke="#04140a" strokeWidth={0.55} />
        </G>
      </G>
    );
  },
};

// Carnaval (legendaria): serpentinas que ondean por los bordes, confeti que cae
// revoloteando y, en la punta, el balón disfrazado con antifaz y pluma.
const STREAMERS = [
  // [x, y inicial, tramos, amplitud, color]
  [17, 34, 6, 9, '#ffd23f'],
  [183, 40, 6, 9, '#3ee0c8'],
  [18, 152, 4, 8, '#ff5ab4'],
  [182, 168, 4, 8, '#ffd23f'],
];
// sw: -1..1, cuánto se abre cada curva (para que ondeen)
const streamerPath = ([x, y, n, amp], sw) => {
  let d = `M${x} ${y}`;
  for (let i = 0; i < n; i += 1) {
    const side = i % 2 ? 1 : -1;
    const a = amp * side * (1 + sw * side * 0.45);
    const y0 = y + i * 18;
    d += ` C ${(x + a).toFixed(2)} ${y0 + 5} ${(x + a).toFixed(2)} ${y0 + 13} ${x} ${y0 + 18}`;
  }
  return d;
};

const CONFETTI_COLORS = ['#ffd23f', '#3ee0c8', '#ff5ab4', '#7c5cff', '#ffffff'];
const CONFETTI = Array.from({ length: 34 }, (_, i) => ({
  x: 8 + ((i * 47.3) % 184),
  phase: (i * 0.383) % 1,
  w: 3.6 + (i % 3) * 1.1,
  h: 6.5 + (i % 4) * 1.4,
  sway: 3 + (i % 5),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  rot: (i * 37) % 180,
}));

function Confetti({ clock, colors }) {
  return CONFETTI.map((c0, i) => {
    const c = colors ? { ...c0, color: colors[i % colors.length] } : c0;
    const y0 = c.phase * 310 - 12;
    if (!clock) {
      return <Rect key={i} x={c.x} y={y0} width={c.w} height={c.h} fill={c.color} opacity={0.8} rotation={c.rot} originX={c.x} originY={y0} />;
    }
    // Cae de arriba abajo una vez por ciclo (empezando en su fase), meciéndose
    // a los lados y "girando" (la altura se encoge y crece como si diera vueltas).
    const cut = 1 - c.phase;
    const y = clock.interpolate({ inputRange: [0, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [y0, 298, -12, y0] });
    const x = clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [c.x, c.x + c.sway, c.x, c.x - c.sway, c.x] });
    const h = clock.interpolate({ inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], outputRange: [c.h, c.h * 0.25, c.h, c.h * 0.25, c.h, c.h * 0.25, c.h, c.h * 0.25, c.h] });
    return <AnimatedRect key={i} x={x} y={y} width={c.w} height={h} fill={c.color} opacity={0.85} />;
  });
}

// Confeti en capa nativa: cae, se mece y "gira" (escala vertical). Como las
// vistas no se recortan con la forma del escudo, se enciende al entrar por
// arriba y se apaga antes de llegar a la punta.
function LiveConfetti({ u, clock, colors }) {
  return CONFETTI.map((c0, i) => {
    // Sin recorte: se queda dentro del borde interior aun meciéndose
    const x = Math.min(Math.max(c0.x, 11 + c0.sway), 189 - c0.sway - c0.w);
    const c = { ...c0, x, color: colors ? colors[i % colors.length] : c0.color };
    return (
      <Piece key={i} u={u} box={[c.x, -12, c.w, c.h]} origin={[c.x + c.w / 2, -12]} style={{
        opacity: cycled(clock, c.phase, [[0, 0], [0.13, 0], [0.18, 0.85], [0.73, 0.85], [0.81, 0], [1, 0]]),
        transform: [
          { translateX: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, c.sway * u, 0, -c.sway * u, 0] }) },
          { translateY: cycled(clock, c.phase, [[0, 0], [1, 310 * u]]) },
          { scaleY: clock.interpolate({ inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], outputRange: [1, 0.25, 1, 0.25, 1, 0.25, 1, 0.25, 1] }) },
        ],
      }}>
        <Rect x={c.x} y={-12} width={c.w} height={c.h} fill={c.color} />
      </Piece>
    );
  });
}
const CARNAVAL_SPARKS = (cx, cy) => [[cx - 10, cy - 9, 2.2, 0.1], [cx + 13.5, cy - 6, 1.6, 0.45], [cx - 15, cy + 1, 1.4, 0.7]];

const carnaval = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="mask" id={`${id}-mask`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f0b72f" />
      <Stop offset="1" stopColor="#a8700f" />
    </LinearGradient>,
    <RadialGradient key="spot" id={`${id}-spot`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff9ee0" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ff9ee0" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id, clock, card, live) => (live ? null : (
    <G>
      <Confetti clock={clock} />
      {STREAMERS.map((st) => {
        const d = clock ? clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 1, 0, -1, 0].map((sw) => streamerPath(st, sw)) }) : streamerPath(st, 0);
        const P = clock ? AnimatedPath : Path;
        return (
          <G key={`${st[0]}-${st[1]}`}>
            <P d={d} stroke="#000000" strokeWidth={2.4} fill="none" opacity={0.25} transform="translate(0.8 1)" />
            <P d={d} stroke={st[4]} strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.95} />
          </G>
        );
      })}
    </G>
  )),
  over: (id, clock, card, live) => {
    const cx = 100; const cy = 262; const r = 10;
    return (
      <G>
        <Ellipse cx={cx} cy={cy} rx={26} ry={16} fill={`url(#${id}-spot)`} />
        {/* El balón */}
        <Circle cx={cx} cy={cy} r={r} fill="#ffffff" stroke="#12041a" strokeWidth={0.7} />
        <Path d={`M${cx - 2.6} ${cy + 3.6} L${cx + 2.6} ${cy + 3.6} L${cx + 3.6} ${cy + 7} L${cx} ${cy + 9.4} L${cx - 3.6} ${cy + 7} Z`} fill="#12041a" />
        <Path d={`M${cx - 2.6} ${cy + 3.6} L${cx - 5} ${cy + 2} M${cx + 2.6} ${cy + 3.6} L${cx + 5} ${cy + 2} M${cx - 3.6} ${cy + 7} L${cx - 7.4} ${cy + 6.4} M${cx + 3.6} ${cy + 7} L${cx + 7.4} ${cy + 6.4}`} stroke="#12041a" strokeWidth={0.55} />
        <Path d={`M${cx - 9.6} ${cy - 3} L${cx - 7.2} ${cy - 6.6} M${cx + 9.6} ${cy - 3} L${cx + 7.2} ${cy - 6.6} M${cx - 2.6} ${cy - 9.6} L${cx + 2.6} ${cy - 9.6}`} stroke="#12041a" strokeWidth={0.55} />
        {/* Pluma, saliendo por detrás del antifaz */}
        <Path d={`M${cx + 9} ${cy - 3} C ${cx + 12} ${cy - 10} ${cx + 16} ${cy - 15} ${cx + 22} ${cy - 17} C ${cx + 20} ${cy - 12} ${cx + 16} ${cy - 6} ${cx + 11} ${cy - 1.5} Z`} fill="#3ee0c8" stroke="#0f7d70" strokeWidth={0.4} />
        <Path d={`M${cx + 10} ${cy - 2.4} C ${cx + 13} ${cy - 8} ${cx + 17} ${cy - 13} ${cx + 21.4} ${cy - 16.4}`} stroke="#0f7d70" strokeWidth={0.4} fill="none" />
        <Path d={`M${cx + 9.4} ${cy - 2.6} C ${cx + 14} ${cy - 7} ${cx + 19} ${cy - 9} ${cx + 24} ${cy - 8.6} C ${cx + 20} ${cy - 5.6} ${cx + 15} ${cy - 3} ${cx + 10.6} ${cy - 1.4} Z`} fill="#ff5ab4" stroke="#a3216c" strokeWidth={0.4} />
        {/* Antifaz dorado */}
        <Path d={`M${cx - 14} ${cy - 3.4} C ${cx - 10} ${cy - 8.6} ${cx - 3} ${cy - 7.6} ${cx} ${cy - 4.4} C ${cx + 3} ${cy - 7.6} ${cx + 10} ${cy - 8.6} ${cx + 14} ${cy - 3.4} C ${cx + 13} ${cy + 2.6} ${cx + 6} ${cy + 3.6} ${cx + 2} ${cy} L${cx} ${cy - 1} L${cx - 2} ${cy} C ${cx - 6} ${cy + 3.6} ${cx - 13} ${cy + 2.6} ${cx - 14} ${cy - 3.4} Z`} fill={`url(#${id}-mask)`} stroke="#6b4508" strokeWidth={0.5} />
        <Ellipse cx={cx - 6.4} cy={cy - 2.4} rx={3.4} ry={1.9} fill="#12041a" rotation={8} originX={cx - 6.4} originY={cy - 2.4} />
        <Ellipse cx={cx + 6.4} cy={cy - 2.4} rx={3.4} ry={1.9} fill="#12041a" rotation={-8} originX={cx + 6.4} originY={cy - 2.4} />
        {/* Brillitos del antifaz */}
        {[[cx - 11, cy - 4.4], [cx, cy - 2.6], [cx + 11, cy - 4.4]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={0.7} fill="#ff5ab4" />)}
        {/* Destellos del antifaz: parpadean en la legendaria */}
        {live ? null : CARNAVAL_SPARKS(cx, cy).map(([x, y, r, ph]) => (
          clock
            ? <AnimatedPath key={x} d={star4(x, y, r)} fill="#ffffff" opacity={twinkle(clock, ph, 0.1, 1, 0.24)} />
            : <Path key={x} d={star4(x, y, r)} fill="#ffffff" opacity={x === cx - 10 ? 1 : 0} />
        ))}
      </G>
    );
  },
  live: ({ u, clock }) => (
    <LiveRoot>
      <LiveConfetti u={u} clock={clock} />
      {/* Serpentinas: se mecen colgadas de su punto de arriba (recortadas al borde interior) */}
      {STREAMERS.map((st, i) => {
        const [x, y, n, amp] = st;
        const left = x < 100;
        const x0 = left ? 9 : x - amp * 1.6 - 2;
        const x1 = left ? x + amp * 1.6 + 2 : 191;
        const d = streamerPath(st, 0);
        return (
          <Piece key={i} u={u} box={[x0, y - 2, x1 - x0, n * 18 + 4]} origin={[x, y]} style={{
            transform: [{ rotate: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (left ? [0, 3, 0, -3, 0] : [0, -3, 0, 3, 0]).map((v) => `${v}deg`) }) }],
          }}>
            <Path d={d} stroke="#000000" strokeWidth={2.4} fill="none" opacity={0.25} transform="translate(0.8 1)" />
            <Path d={d} stroke={st[4]} strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.95} />
          </Piece>
        );
      })}
      {CARNAVAL_SPARKS(100, 262).map(([x, y, r, ph]) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={r} fill="#ffffff" phase={ph} min={0.1} max={1} length={0.24} />)}
    </LiveRoot>
  ),
};

// San Valentín: en la punta, un corazón que es un balón (blanco con sus
// pentágonos) atravesado por la flecha dorada de Cupido.
const HEART = { cx: 100, cy: 261, s: 13 };
const heartPath = ({ cx, cy, s: k }) => `M${cx} ${cy + k * 0.9} C ${cx - k * 1.35} ${cy + k * 0.05} ${cx - k * 0.95} ${cy - k * 0.95} ${cx} ${cy - k * 0.38} C ${cx + k * 0.95} ${cy - k * 0.95} ${cx + k * 1.35} ${cy + k * 0.05} ${cx} ${cy + k * 0.9} Z`;

const sanValentin = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <ClipPath key="heart" id={`${id}-heart`}>
      <Path d={heartPath(HEART)} />
    </ClipPath>,
    <LinearGradient key="arrow" id={`${id}-arrow`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#a8700f" />
      <Stop offset="0.5" stopColor="#ffe08a" />
      <Stop offset="1" stopColor="#d4a52c" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff9fb5" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#ff9fb5" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const { cx, cy } = HEART;
    // La flecha va de abajo a la izquierda a arriba a la derecha
    const a = [cx - 26, cy + 8]; const b2 = [cx + 26, cy - 8];
    const ang = Math.atan2(b2[1] - a[1], b2[0] - a[0]);
    const deg = (ang * 180) / Math.PI;
    return (
      <G>
        <Ellipse cx={cx} cy={cy} rx={30} ry={18} fill={`url(#${id}-glow)`} />
        {/* Flecha: varilla y plumas (por detrás del corazón) */}
        <Path d={`M${a[0]} ${a[1]} L${b2[0]} ${b2[1]}`} stroke={`url(#${id}-arrow)`} strokeWidth={1.4} strokeLinecap="round" />
        <G transform={`translate(${a[0]} ${a[1]}) rotate(${deg})`}>
          <Path d="M0 0 L 7 0 L 4.6 -3.4 L -2.4 -3.4 Z M0 0 L 7 0 L 4.6 3.4 L -2.4 3.4 Z" fill="#ff5a7a" stroke="#7a1530" strokeWidth={0.4} />
        </G>
        {/* El corazón-balón */}
        <Path d={heartPath(HEART)} fill="#ffffff" />
        <G clipPath={`url(#${id}-heart)`}>
          <Path d={`M${cx - 2.6} ${cy - 1.6} L${cx + 2.6} ${cy - 1.6} L${cx + 4} ${cy + 2.6} L${cx} ${cy + 5.4} L${cx - 4} ${cy + 2.6} Z`} fill="#1a0309" />
          <Path d={`M${cx - 2.6} ${cy - 1.6} L${cx - 4} ${cy - 5.4} M${cx + 2.6} ${cy - 1.6} L${cx + 4} ${cy - 5.4} M${cx + 4} ${cy + 2.6} L${cx + 8.4} ${cy + 3.4} M${cx - 4} ${cy + 2.6} L${cx - 8.4} ${cy + 3.4} M${cx} ${cy + 5.4} L${cx} ${cy + 10}`} stroke="#1a0309" strokeWidth={0.6} />
          <Path d={`M${cx - 12} ${cy - 6} L${cx - 8} ${cy - 8} L${cx - 5.6} ${cy - 5} L${cx - 8.2} ${cy - 1.2} L${cx - 12.6} ${cy - 2} Z`} fill="#1a0309" />
          <Path d={`M${cx + 12} ${cy - 6} L${cx + 8} ${cy - 8} L${cx + 5.6} ${cy - 5} L${cx + 8.2} ${cy - 1.2} L${cx + 12.6} ${cy - 2} Z`} fill="#1a0309" />
          {/* Brillo */}
          <Ellipse cx={cx - 6} cy={cy - 6.4} rx={3} ry={1.6} fill="#ffffff" opacity={0.9} rotation={-30} originX={cx - 6} originY={cy - 6.4} />
        </G>
        <Path d={heartPath(HEART)} fill="none" stroke="#5a0820" strokeWidth={0.8} />
        {/* Punta de la flecha, saliendo por delante */}
        <Path d={`M${cx + 12} ${cy - 3.7} L${b2[0]} ${b2[1]}`} stroke={`url(#${id}-arrow)`} strokeWidth={1.4} strokeLinecap="round" />
        <G transform={`translate(${b2[0]} ${b2[1]}) rotate(${deg})`}>
          <Path d="M3.6 0 L -2.4 -2.8 L -1.2 0 L -2.4 2.8 Z" fill="#ffe08a" stroke="#8a6414" strokeWidth={0.4} />
        </G>
        {[[cx - 20, cy - 9, 1.8], [cx + 21, cy + 5, 1.4]].map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#ffd1dc" />)}
      </G>
    );
  },
};

// Semana del gol: golazo por la escuadra. En la punta, una portería de frente
// con el balón entrando por la esquina de arriba y la red que se abomba.
const GOAL = { l: 79, r: 121, top: 252, g: 272 };

const semanaGol = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="trail" id={`${id}-trail`} x1="0" y1="1" x2="1" y2="0">
      <Stop offset="0" stopColor="#ffd2b0" stopOpacity="0" />
      <Stop offset="0.6" stopColor="#ffd2b0" stopOpacity="0.55" />
      <Stop offset="1" stopColor="#ffffff" stopOpacity="0.95" />
    </LinearGradient>,
    <RadialGradient key="bulge" id={`${id}-bulge`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const { l, r, top, g } = GOAL;
    const bx = r - 6; const by = top + 6; // el balón, en la escuadra
    // Red: rejilla que se curva alrededor del balón (abombada)
    const push = (x, y) => {
      const dx = x - bx; const dy = y - by; const d = Math.hypot(dx, dy) || 1;
      const k = Math.max(0, 1 - d / 16) * 3.2;
      return [x + (dx / d) * k, y + (dy / d) * k];
    };
    const lines = [];
    for (let x = l + 4; x < r; x += 4) {
      const pts = Array.from({ length: 8 }, (_, i) => push(x, top + 1 + (i * (g - top - 1)) / 7));
      lines.push(`M${pts.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join(' L')}`);
    }
    for (let y = top + 3.5; y < g; y += 3.5) {
      const pts = Array.from({ length: 10 }, (_, i) => push(l + 2 + (i * (r - l - 4)) / 9, y));
      lines.push(`M${pts.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join(' L')}`);
    }
    return (
      <G>
        {/* Fondo de la portería y red */}
        <Path d={`M${l} ${top} L${r} ${top} L${r} ${g} L${l} ${g} Z`} fill="#000000" opacity={0.3} />
        <Path d={lines.join(' ')} stroke="#ffd2b0" strokeWidth={0.4} opacity={0.6} fill="none" />
        <Circle cx={bx} cy={by} r={10} fill={`url(#${id}-bulge)`} />
        {/* Estela del disparo, desde fuera abajo a la izquierda */}
        <Path d={`M${l - 26} ${g - 4} L${bx - 1} ${by - 4.4} L${bx + 1} ${by + 4} Z`} fill={`url(#${id}-trail)`} />
        {/* Postes y larguero */}
        <Path d={`M${l} ${g + 1} L${l} ${top} L${r} ${top} L${r} ${g + 2}`} stroke="#ffffff" strokeWidth={2.2} fill="none" strokeLinejoin="round" />
        {/* El balón */}
        <Circle cx={bx} cy={by} r={5} fill="#ffffff" stroke="#160702" strokeWidth={0.6} />
        <Path d={`M${bx - 1.5} ${by - 1.3} L${bx + 1.5} ${by - 1.3} L${bx + 2.3} ${by + 0.9} L${bx} ${by + 2.4} L${bx - 2.3} ${by + 0.9} Z`} fill="#160702" />
        <Path d={`M${bx - 1.5} ${by - 1.3} L${bx - 2.3} ${by - 4} M${bx + 1.5} ${by - 1.3} L${bx + 2.3} ${by - 4} M${bx + 2.3} ${by + 0.9} L${bx + 4.8} ${by + 1.6} M${bx - 2.3} ${by + 0.9} L${bx - 4.8} ${by + 1.6} M${bx} ${by + 2.4} L${bx} ${by + 4.9}`} stroke="#160702" strokeWidth={0.45} />
        {/* Líneas de impacto */}
        <Path d={`M${bx + 7.6} ${by - 2} L${bx + 11.4} ${by - 3.6} M${bx + 7.8} ${by + 2.4} L${bx + 11.6} ${by + 3.4}`} stroke="#ffffff" strokeWidth={0.8} strokeLinecap="round" />
        {/* Césped */}
        <Path d={`M${l - 22} ${g + 1.5} L${r + 22} ${g + 1.5}`} stroke="#ffb07a" strokeWidth={0.6} opacity={0.6} />
      </G>
    );
  },
};

// Semana de la asistencia: pizarra táctica en tiza (jugadores en círculos y
// cruces, flechas de pase) y, en la punta, una bota dando el pase con su
// trayectoria punteada.
const CHALK = '#e6fffa';
const chalkO = (x, y) => <Circle key={`o${x}`} cx={x} cy={y} r={5} stroke={CHALK} strokeWidth={1.1} fill="none" />;
const chalkX = (x, y) => <Path key={`x${x}`} d={`M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}`} stroke={CHALK} strokeWidth={1.1} strokeLinecap="round" />;
const arrowHead = (x, y, deg, k = 1) => (
  <Path key={`h${x}-${y}`} d="M0 0 L -4 -2.6 M0 0 L -4 2.6" stroke={CHALK} strokeWidth={1.1} strokeLinecap="round" transform={`translate(${x} ${y}) rotate(${deg}) scale(${k})`} />
);

const asistencia = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="sock" id={`${id}-sock`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="1" />
      <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
    </LinearGradient>,
  ],
  back: () => (
    <G opacity={0.26}>
      {/* Jugada: círculo pasa a círculo, que la pone al hueco donde llega el otro */}
      {chalkO(30, 132)}
      {chalkO(168, 112)}
      {chalkX(52, 206)}
      {chalkX(150, 200)}
      <Path d="M36 128 C 70 100 120 96 161 110" stroke={CHALK} strokeWidth={1.1} strokeDasharray="3 2.4" fill="none" />
      {arrowHead(161, 110, 18)}
      <Path d="M166 119 C 160 150 136 166 104 176" stroke={CHALK} strokeWidth={1.1} strokeDasharray="3 2.4" fill="none" />
      {arrowHead(104, 176, 162)}
      {/* El desmarque: línea continua ondulada */}
      <Path d="M30 140 C 34 156 24 168 34 182 C 42 192 70 186 96 178" stroke={CHALK} strokeWidth={1} fill="none" />
    </G>
  ),
  over: (id) => {
    const x = 88; const g = 272; // punta de la bota sobre el suelo
    const bx = 106; const by = 267.5; // el balón
    return (
      <G>
        {/* Trayectoria del pase */}
        <Path d={`M${bx + 5.6} ${by - 2} Q ${bx + 20} ${by - 12} ${bx + 33} ${by - 11}`} stroke={CHALK} strokeWidth={1.1} strokeDasharray="2.4 2" fill="none" strokeLinecap="round" />
        {arrowHead(bx + 33, by - 11, 4, 0.9)}
        {/* Media que se desvanece hacia arriba */}
        <Path d={`M${x - 10} ${g - 10} L${x - 3.4} ${g - 10} L${x - 2.6} ${g - 22} L${x - 9.6} ${g - 22} Z`} fill={`url(#${id}-sock)`} />
        <Path d={`M${x - 10} ${g - 13.4} L${x - 3.2} ${g - 13.4}`} stroke="#ff5a00" strokeWidth={1.4} />
        {/* Bota: naranja, con suela, tacos y cordones */}
        <G transform={`translate(${x} ${g})`}>
          <Path d="M-11 0 L 10.4 0 C 13 0 13.4 -2.4 11.2 -3.4 C 7.2 -4.8 3 -5.2 0 -6.4 L -3 -10.2 L -10.4 -10.2 C -11.8 -6.4 -11.8 -3 -11 0 Z" fill="#ff5a00" stroke="#4a1500" strokeWidth={0.6} />
          <Path d="M-11 0 L 10.4 0 C 12 0 12.8 -0.8 12.4 -1.6 L -11.2 -1.6 Z" fill="#ffffff" />
          <Path d="M-8.4 -4.4 C -3 -3.6 3 -2.6 9 -2.4" stroke="#ffffff" strokeWidth={0.9} fill="none" />
          <Path d="M-2.4 -8.6 L -0.6 -7.4 M-1 -7.6 L 1 -6.6 M0.6 -6.6 L 2.8 -5.6" stroke="#ffffff" strokeWidth={0.6} strokeLinecap="round" />
          {[-8, -4, 3, 7.6].map((sx) => <Path key={sx} d={`M${sx - 0.8} 0 L${sx + 0.8} 0 L${sx + 0.6} 1.4 L${sx - 0.6} 1.4 Z`} fill="#e6fffa" />)}
        </G>
        {/* El balón saliendo del pie */}
        <Circle cx={bx} cy={by} r={5} fill="#ffffff" stroke="#021614" strokeWidth={0.6} />
        <Path d={`M${bx - 1.5} ${by - 1.3} L${bx + 1.5} ${by - 1.3} L${bx + 2.3} ${by + 0.9} L${bx} ${by + 2.4} L${bx - 2.3} ${by + 0.9} Z`} fill="#021614" />
        <Path d={`M${bx - 1.5} ${by - 1.3} L${bx - 2.3} ${by - 4} M${bx + 1.5} ${by - 1.3} L${bx + 2.3} ${by - 4} M${bx + 2.3} ${by + 0.9} L${bx + 4.8} ${by + 1.6} M${bx - 2.3} ${by + 0.9} L${bx - 4.8} ${by + 1.6} M${bx} ${by + 2.4} L${bx} ${by + 4.9}`} stroke="#021614" strokeWidth={0.45} />
      </G>
    );
  },
};

// Semana del regate: negro y amarillo neón. Detrás, la traza de un regate en
// zigzag entre conos; en la punta, un caño: el balón pasa entre las piernas
// de un rival.
const NEON = '#facc15';
const CONES = [[24, 150], [178, 196]];

const regate = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="trail" id={`${id}-trail`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor={NEON} stopOpacity="0" />
      <Stop offset="1" stopColor={NEON} stopOpacity="0.95" />
    </LinearGradient>,
    <LinearGradient key="leg" id={`${id}-leg`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#3a3a3a" stopOpacity="0" />
      <Stop offset="0.35" stopColor="#3a3a3a" />
      <Stop offset="1" stopColor="#2a2a2a" />
    </LinearGradient>,
  ],
  back: () => (
    <G>
      {/* Traza del regate: brillo y línea */}
      <Path d="M100 92 C 20 110 10 140 40 156 C 80 170 196 170 166 200 C 150 214 120 220 100 226" stroke={NEON} strokeWidth={4} fill="none" opacity={0.08} />
      <Path d="M100 92 C 20 110 10 140 40 156 C 80 170 196 170 166 200 C 150 214 120 220 100 226" stroke={NEON} strokeWidth={1} fill="none" strokeDasharray="5 3" opacity={0.35} />
      {CONES.map(([x, y]) => (
        <G key={x} opacity={0.75}>
          <Path d={`M${x - 4} ${y + 3} L${x} ${y - 7} L${x + 4} ${y + 3} Z`} fill={NEON} />
          <Path d={`M${x - 2.6} ${y - 1.2} L${x + 2.6} ${y - 1.2}`} stroke="#141414" strokeWidth={1} />
          <Path d={`M${x - 6} ${y + 3} L${x + 6} ${y + 3}`} stroke={NEON} strokeWidth={1.2} strokeLinecap="round" />
        </G>
      ))}
    </G>
  ),
  over: (id) => {
    const g = 272;
    const bx = 100; const by = g - 4.2;
    return (
      <G>
        {/* El rival: pantalón y piernas abiertas */}
        <Path d={`M91 249 L 109 249 L 111 256 L 102.4 256 L 100 253 L 97.6 256 L 89 256 Z`} fill="#4a4a4a" />
        <Path d={`M90 255.4 L 96.8 255.4 L 92.6 ${g - 7} L 86.6 ${g - 7} Z M110 255.4 L 103.2 255.4 L 107.4 ${g - 7} L 113.4 ${g - 7} Z`} fill="#6b6b6b" />
        {/* Medias y botas */}
        <Path d={`M86.6 ${g - 7.4} L 92.6 ${g - 7.4} L 92.2 ${g - 2.4} L 86.8 ${g - 2.4} Z M113.4 ${g - 7.4} L 107.4 ${g - 7.4} L 107.8 ${g - 2.4} L 113.2 ${g - 2.4} Z`} fill="#8a8a8a" />
        <Path d={`M92.4 ${g - 2.6} L 84 ${g - 2.6} C 82.2 ${g - 2.4} 82 ${g} 83.6 ${g} L 92.6 ${g} Z M107.6 ${g - 2.6} L 116 ${g - 2.6} C 117.8 ${g - 2.4} 118 ${g} 116.4 ${g} L 107.4 ${g} Z`} fill="#1f1f1f" stroke="#9a9a9a" strokeWidth={0.35} />
        {/* Luz de borde neón por dentro de las piernas */}
        <Path d={`M96.8 255.6 L 92.6 ${g - 7.2} M103.2 255.6 L 107.4 ${g - 7.2}`} stroke={NEON} strokeWidth={0.6} opacity={0.85} />
        {/* Estela del caño, de izquierda a derecha por debajo */}
        <Path d={`M62 ${by - 2.4} L ${bx} ${by - 3.6} L ${bx} ${by + 3.6} L 62 ${by + 2.4} Z`} fill={`url(#${id}-trail)`} />
        <Path d={`M54 ${by - 5} L 70 ${by - 5} M50 ${by + 5.2} L 66 ${by + 5.2}`} stroke={NEON} strokeWidth={0.7} strokeLinecap="round" opacity={0.6} />
        {/* El balón */}
        <Circle cx={bx} cy={by} r={4} fill="#ffffff" stroke="#050505" strokeWidth={0.5} />
        <Path d={`M${bx - 1.2} ${by - 1} L${bx + 1.2} ${by - 1} L${bx + 1.8} ${by + 0.7} L${bx} ${by + 1.9} L${bx - 1.8} ${by + 0.7} Z`} fill="#050505" />
        <Path d={`M${bx - 1.2} ${by - 1} L${bx - 1.8} ${by - 3.2} M${bx + 1.2} ${by - 1} L${bx + 1.8} ${by - 3.2} M${bx + 1.8} ${by + 0.7} L${bx + 3.8} ${by + 1.3} M${bx - 1.8} ${by + 0.7} L${bx - 3.8} ${by + 1.3}`} stroke="#050505" strokeWidth={0.4} />
        {/* Destello del caño */}
        <Path d={star4(bx + 9, by - 6, 2.2)} fill={NEON} />
      </G>
    );
  },
};

// 8M · Fútbol para todas: arriba, el lazo violeta del 8M; en la punta, la
// jugadora (el monigote naranja con coleta) conduciendo el balón.
const ochoM = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#c4a1ff" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#c4a1ff" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id) => (
    <G>
      <Circle cx={100} cy={33} r={15} fill={`url(#${id}-glow)`} />
      {/* Lazo: dos colas que se cruzan bajo el bucle */}
      <Path d="M94.6 47 L 103.2 33.4 C 106.4 28.4 104.6 21.6 100 21.6 C 95.4 21.6 93.6 28.4 96.8 33.4 L 105.4 47" stroke="#2a0d55" strokeWidth={4.4} fill="none" strokeLinejoin="round" />
      <Path d="M94.6 47 L 103.2 33.4 C 106.4 28.4 104.6 21.6 100 21.6 C 95.4 21.6 93.6 28.4 96.8 33.4 L 105.4 47" stroke="#b98aff" strokeWidth={3.2} fill="none" strokeLinejoin="round" />
      <Path d="M97.6 23.8 C 96.4 26 96.6 29 98 31.4" stroke="#ead9ff" strokeWidth={0.8} fill="none" strokeLinecap="round" />
    </G>
  ),
  over: (id) => {
    const x = 95; const g = 271;
    const bx = 108; const by = g - 2.4;
    return (
      <G>
        <Ellipse cx={100} cy={g - 6} rx={24} ry={14} fill={`url(#${id}-glow)`} />
        {/* Coleta, por detrás de la cabeza (misma escala que el monigote) */}
        <G transform={`translate(${x} ${g}) scale(0.88)`}>
          <Path d="M2 -23 C -1.4 -24.2 -3.6 -22 -4.6 -19.4 C -3.6 -20.4 -2.2 -20.6 -1.2 -20.2 C -0.6 -21.6 0.6 -22.4 2 -22.2 Z" fill="#ff5a00" />
          <Circle cx={1.4} cy={-22.6} r={0.9} fill="#ead9ff" />
        </G>
        <Runner x={x} y={g} shirt="#ff5a00" shorts="#ff5a00" skin="#ff5a00" socks="#ff5a00" boots="#ff5a00" hair="#ff5a00" />
        <Circle cx={bx} cy={by} r={2.6} fill="#ffffff" stroke="#0f0420" strokeWidth={0.6} />
        <Path d={`M${bx - 0.9} ${by - 0.8} L${bx + 0.9} ${by - 0.8} L${bx + 1.3} ${by + 0.5} L${bx} ${by + 1.3} L${bx - 1.3} ${by + 0.5} Z`} fill="#0f0420" />
        <Path d={`M${x - 16} ${g + 0.4} L${x + 26} ${g + 0.4}`} stroke="#c4a1ff" strokeWidth={0.6} opacity={0.6} />
        {[[x - 12, g - 14, 1.6], [x + 22, g - 12, 1.3]].map(([sx, sy, r]) => <Path key={sx} d={star4(sx, sy, r)} fill="#ead9ff" />)}
      </G>
    );
  },
};

// Día del Padre: tono cuero antiguo. En la punta, padre e hijo de la mano
// (monigotes naranjas), con el balón a los pies del pequeño.
function Standing({ x, g, h, color, arm = 'left' }) {
  // Figura de pie, de frente. h = altura total; pies en (x, g). `arm` es el
  // brazo que cuelga; el otro lo dibuja quien lo use (el de dar la mano).
  const k = h / 22;
  return (
    <G transform={`translate(${x} ${g}) scale(${k})`} fill={color} stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M-1.4 -9.4 L -1.8 0 M1.4 -9.4 L 1.8 0" strokeWidth={2.1} fill="none" />
      <Path d="M-3 -18 L 3 -18 L 2.5 -9 L -2.5 -9 Z" strokeWidth={0.8} />
      <Path d={arm === 'left' ? 'M-2.8 -17 L -4.2 -10.4' : 'M2.8 -17 L 4.2 -10.4'} strokeWidth={1.6} fill="none" />
      <Circle cx={0} cy={-20.6} r={2.6} stroke="none" />
    </G>
  );
}

const diaPadre = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#f5d3a1" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#f5d3a1" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 272;
    const dad = 93; const kid = 106;
    const dk = 23 / 22; const kk = 14 / 22; // escalas
    return (
      <G>
        <Ellipse cx={100} cy={g - 8} rx={26} ry={15} fill={`url(#${id}-glow)`} />
        <Standing x={dad} g={g} h={23} color="#ff5a00" />
        <Standing x={kid} g={g} h={14} color="#ff5a00" arm="right" />
        {/* Las manos: el brazo del padre baja y el del niño sube hasta juntarse */}
        <Path d={`M${dad + 2.8 * dk} ${g - 17 * dk} L ${dad + 6.6} ${g - 9.6}`} stroke="#ff5a00" strokeWidth={1.6 * dk} strokeLinecap="round" />
        <Path d={`M${kid - 2.8 * kk} ${g - 17 * kk} L ${dad + 6.8} ${g - 9.4}`} stroke="#ff5a00" strokeWidth={1.6 * kk + 0.2} strokeLinecap="round" />
        {/* El balón, a los pies del pequeño */}
        <Circle cx={kid + 6} cy={g - 2.2} r={2.2} fill="#ffffff" stroke="#160b04" strokeWidth={0.5} />
        <Path d={`M${kid + 5.2} ${g - 2.9} L${kid + 6.8} ${g - 2.9} L${kid + 7.2} ${g - 1.8} L${kid + 6} ${g - 1.1} L${kid + 4.8} ${g - 1.8} Z`} fill="#160b04" />
        <Path d={`M${dad - 16} ${g + 0.4} L${kid + 18} ${g + 0.4}`} stroke="#f5d3a1" strokeWidth={0.6} opacity={0.6} />
        {/* Un corazoncito entre los dos */}
        <Path d={`M100 ${g - 24} C 98.6 ${g - 25.6} 96.8 ${g - 24.4} 98 ${g - 22.6} L 100 ${g - 20.6} L 102 ${g - 22.6} C 103.2 ${g - 24.4} 101.4 ${g - 25.6} 100 ${g - 24} Z`} fill="#f5d3a1" />
      </G>
    );
  },
};

// Semana Santa (legendaria): granate y oro. Un arco ojival dorado enmarca la
// carta y en la punta arde una fila de cirios; en la legendaria las llamas
// titilan, el resplandor late y suben chispas de luz.
const CANDLES = [
  // [x, altura, fase]
  [86, 10, 0.1],
  [93, 14, 0.55],
  [100, 18, 0.3],
  [107, 14, 0.8],
  [114, 10, 0.45],
];
const CANDLE_G = 274;
// Llama con la punta en (x, y); lean: -1..1 hacia donde se inclina
export const flamePath = (x, y, lean, tall = 1) => {
  const h = 6.2 * tall;
  const tx = x + lean * 1.1;
  return `M${tx.toFixed(2)} ${(y - h).toFixed(2)} C ${(x + 2.4).toFixed(2)} ${(y - h * 0.45).toFixed(2)} ${(x + 2.2).toFixed(2)} ${y.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} C ${(x - 2.2).toFixed(2)} ${y.toFixed(2)} ${(x - 2.4).toFixed(2)} ${(y - h * 0.45).toFixed(2)} ${tx.toFixed(2)} ${(y - h).toFixed(2)} Z`;
};
const EMBERS = Array.from({ length: 9 }, (_, i) => ({ x: 80 + ((i * 13.7) % 40), phase: (i * 0.29) % 1, drift: (i % 2 ? 1 : -1) * (2 + (i % 3)) }));

function CandleBody({ id, x, h }) {
  const top = CANDLE_G - h;
  return (
    <G>
      {/* Cirio: cera con un goterón y la mecha */}
      <Path d={`M${x - 2.2} ${CANDLE_G} L${x - 2.2} ${top + 1} Q ${x - 2.2} ${top} ${x - 1.2} ${top} L ${x + 1.2} ${top} Q ${x + 2.2} ${top} ${x + 2.2} ${top + 1} L${x + 2.2} ${CANDLE_G} Z`} fill={`url(#${id}-wax)`} />
      <Path d={`M${x + 0.6} ${top} L${x + 0.6} ${top + 3.4} Q ${x + 1.3} ${top + 4.6} ${x + 2} ${top + 3.4} L${x + 2} ${top + 0.6}`} fill="#fbf3df" />
      <Path d={`M${x} ${top} L${x} ${top - 1.2}`} stroke="#2a1a10" strokeWidth={0.5} />
    </G>
  );
}

// Llama en capa nativa: dibujo fijo con la base en (x, y) que se inclina
// (skewX), se estira (scaleY) y titila (opacidad) desde la base.
const LEANS = [0, 1, -0.6, 0.8, -1, 0.4, 0];
const FLAME_T = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1];
export function LiveFlame({ u, defs, clock, x, y, ph, tall, tallStep, leanScale = 1, fill }) {
  const h = 6.2 * tall * 1.2 + 1;
  return (
    <Piece u={u} box={[x - 4, y - h, 8, h + 0.5]} defs={defs} origin={[x, y]} style={{
      opacity: twinkle(clock, ph * 0.7, 0.85, 1, 0.3),
      transform: [
        { skewX: clock.interpolate({ inputRange: FLAME_T, outputRange: LEANS.map((l, k) => `${(((k + ph * 6) % 2 ? 1 : -1) * Math.abs(l) * leanScale * -10).toFixed(2)}deg`) }) },
        { scaleY: clock.interpolate({ inputRange: FLAME_T, outputRange: LEANS.map((_, k) => 1 + (((k + ph * 10) % 3) * tallStep) / tall) }) },
      ],
    }}>
      <Path d={flamePath(x, y, 0, tall)} fill={fill} />
    </Piece>
  );
}

const semanaSanta = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="wax" id={`${id}-wax`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#d9c49a" />
      <Stop offset="0.45" stopColor="#fbf3df" />
      <Stop offset="1" stopColor="#bfa877" />
    </LinearGradient>,
    <LinearGradient key="flame" id={`${id}-flame`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ff7a1a" />
      <Stop offset="0.45" stopColor="#ffd56b" />
      <Stop offset="1" stopColor="#fff8e0" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffc861" stopOpacity="0.55" />
      <Stop offset="0.5" stopColor="#ff9a3d" stopOpacity="0.18" />
      <Stop offset="1" stopColor="#ff9a3d" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: () => (
    <G>
      {/* Arco ojival, como la nave de una iglesia */}
      <Path d="M15 246 L15 74 Q 15 30 100 10 Q 185 30 185 74 L185 246" stroke="#f0cf8a" strokeWidth={0.9} fill="none" opacity={0.45} />
      <Path d="M20 246 L20 76 Q 20 36 100 17 Q 180 36 180 76 L180 246" stroke="#f0cf8a" strokeWidth={0.4} fill="none" opacity={0.35} />
      <Path d={star4(100, 30, 3.2)} fill="#f0cf8a" opacity={0.7} />
    </G>
  ),
  over: (id, clock, card, live) => (live ? null : (
    <G>
      {/* Resplandor de las velas */}
      {clock
        ? <AnimatedCircle cx={100} cy={256} r={pulse(clock, 24, 28, 3)} fill={`url(#${id}-halo)`} />
        : <Circle cx={100} cy={256} r={26} fill={`url(#${id}-halo)`} />}
      {/* Chispas que suben */}
      {clock && EMBERS.map((e, i) => {
        const cut = 1 - e.phase;
        const y = clock.interpolate({ inputRange: [0, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [262 - e.phase * 14, 248, 262, 262 - e.phase * 14] });
        const op = clock.interpolate({ inputRange: [0, cut * 0.5, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [0.9 - e.phase * 0.8, 0.6, 0, 0.9, 0.9 - e.phase * 0.8] });
        return <AnimatedCircle key={i} cx={e.x} cy={y} r={0.7} fill="#ffe08a" opacity={op} />;
      })}
      {CANDLES.map(([x, h, ph]) => {
        const top = CANDLE_G - h;
        return (
          <G key={x}>
            <CandleBody id={id} x={x} h={h} />
            {/* Llama */}
            {clock
              ? <AnimatedPath d={clock.interpolate({ inputRange: [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map((t) => t), outputRange: [0, 1, -0.6, 0.8, -1, 0.4, 0].map((l, k) => flamePath(x, top - 1, ((k + ph * 6) % 2 ? 1 : -1) * Math.abs(l), 0.9 + ((k + ph * 10) % 3) * 0.08)) })} fill={`url(#${id}-flame)`} opacity={twinkle(clock, ph * 0.7, 0.85, 1, 0.3)} />
              : <Path d={flamePath(x, top - 1, 0.3)} fill={`url(#${id}-flame)`} />}
          </G>
        );
      })}
    </G>
  )),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = semanaSanta.defs(pid);
    return (
      <LiveRoot>
        <LiveHalo u={u} defs={defs} clock={clock} cx={100} cy={256} rMin={24} rMax={28} fill={`url(#${pid}-halo)`} />
        <Piece u={u} box={[82, 250, 36, 25]} defs={defs}>
          {CANDLES.map(([x, h]) => <CandleBody key={x} id={pid} x={x} h={h} />)}
        </Piece>
        {EMBERS.map((e, i) => {
          const cut = 1 - e.phase;
          return (
            <Piece key={`e${i}`} u={u} box={[e.x - 0.8, 261.2, 1.6, 1.6]} style={{
              opacity: clock.interpolate({ inputRange: [0, cut * 0.5, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [0.9 - e.phase * 0.8, 0.6, 0, 0.9, 0.9 - e.phase * 0.8] }),
              transform: [{ translateY: clock.interpolate({ inputRange: [0, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [-e.phase * 14 * u, -14 * u, 0, -e.phase * 14 * u] }) }],
            }}>
              <Circle cx={e.x} cy={262} r={0.7} fill="#ffe08a" />
            </Piece>
          );
        })}
        {CANDLES.map(([x, h, ph]) => <LiveFlame key={`f${x}`} u={u} defs={defs} clock={clock} x={x} y={CANDLE_G - h - 1} ph={ph} tall={0.9} tallStep={0.08} fill={`url(#${pid}-flame)`} />)}
      </LiveRoot>
    );
  },
};

// Llega la primavera: en la punta, el balón sobre la hierba con margaritas y
// un tulipán creciendo alrededor y una mariposa rosa.
function Daisy({ x, y, r = 1.9 }) {
  return (
    <G>
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        return <Ellipse key={k} cx={x + Math.cos(a) * r} cy={y + Math.sin(a) * r} rx={r * 0.62} ry={r * 0.36} fill="#ffffff" rotation={(a * 180) / Math.PI} originX={x + Math.cos(a) * r} originY={y + Math.sin(a) * r} />;
      })}
      <Circle cx={x} cy={y} r={r * 0.55} fill="#fde047" />
    </G>
  );
}

const primavera = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="grass" id={`${id}-grass`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#9be86f" />
      <Stop offset="1" stopColor="#3f8f3a" />
    </LinearGradient>,
    <RadialGradient key="sun" id={`${id}-sun`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fff4a3" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#fff4a3" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 272;
    const bx = 100; const by = g - 7.4;
    // Hierba: briznas en punta a lo largo del suelo
    let grass = `M66 ${g + 6}`;
    for (let x = 66, i = 0; x <= 134; x += 2.6, i += 1) {
      const h = 4 + ((i * 7) % 5);
      grass += ` L${(x + 1.3).toFixed(1)} ${g - h} L${(x + 2.6).toFixed(1)} ${g}`;
    }
    grass += ` L134 ${g + 6} Z`;
    return (
      <G>
        <Ellipse cx={100} cy={g - 10} rx={34} ry={18} fill={`url(#${id}-sun)`} />
        {/* Tallos */}
        <Path d={`M84 ${g} L84 ${g - 12} M90 ${g} L90.6 ${g - 8} M113 ${g} L112.4 ${g - 10} M119 ${g} L119 ${g - 14}`} stroke="#4fae3c" strokeWidth={0.7} />
        <Path d={`M119 ${g - 6} C 121.6 ${g - 8} 122.4 ${g - 10} 122 ${g - 11.6} C 120.6 ${g - 10} 119.6 ${g - 8.6} 119 ${g - 6} Z`} fill="#4fae3c" />
        {/* Tulipán */}
        <Path d={`M116.6 ${g - 14} C 116.4 ${g - 18.6} 117.6 ${g - 19} 117.8 ${g - 19.2} L 119 ${g - 17} L 120.2 ${g - 19.2} C 120.4 ${g - 19} 121.6 ${g - 18.6} 121.4 ${g - 14} C 120.6 ${g - 12.8} 117.4 ${g - 12.8} 116.6 ${g - 14} Z`} fill="#ff6fae" stroke="#b8336f" strokeWidth={0.3} />
        <Daisy x={84} y={g - 13.4} r={2.2} />
        <Daisy x={90.6} y={g - 9} r={1.6} />
        <Daisy x={112.4} y={g - 11} r={1.8} />
        {/* El balón */}
        <Circle cx={bx} cy={by} r={5.2} fill="#ffffff" stroke="#081707" strokeWidth={0.6} />
        <Path d={`M${bx - 1.6} ${by - 1.4} L${bx + 1.6} ${by - 1.4} L${bx + 2.4} ${by + 0.9} L${bx} ${by + 2.5} L${bx - 2.4} ${by + 0.9} Z`} fill="#081707" />
        <Path d={`M${bx - 1.6} ${by - 1.4} L${bx - 2.4} ${by - 4.2} M${bx + 1.6} ${by - 1.4} L${bx + 2.4} ${by - 4.2} M${bx + 2.4} ${by + 0.9} L${bx + 5} ${by + 1.6} M${bx - 2.4} ${by + 0.9} L${bx - 5} ${by + 1.6}`} stroke="#081707" strokeWidth={0.45} />
        {/* Hierba por delante */}
        <Path d={grass} fill={`url(#${id}-grass)`} />
        {/* Mariposa */}
        <G transform="translate(76 254) rotate(-14)">
          <Ellipse cx={-2} cy={-1.4} rx={2.2} ry={1.8} fill="#ff9fd0" />
          <Ellipse cx={2} cy={-1.4} rx={2.2} ry={1.8} fill="#ff9fd0" />
          <Ellipse cx={-1.6} cy={1.3} rx={1.5} ry={1.2} fill="#ffc6e4" />
          <Ellipse cx={1.6} cy={1.3} rx={1.5} ry={1.2} fill="#ffc6e4" />
          <Path d="M0 -2.4 L0 2.4 M0 -2.4 L -1 -4 M0 -2.4 L 1 -4" stroke="#3a1028" strokeWidth={0.5} strokeLinecap="round" />
        </G>
      </G>
    );
  },
};

// Día del Deporte: grafito con franjas de colores; en la punta, una medalla de
// oro con un balón en relieve, colgada de una cinta tricolor.
export const RIBBON_COLORS = ['#22b8cf', '#ffd23f', '#ff5ab4'];

const diaDeporte = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="medal" id={`${id}-medal`} cx="38%" cy="32%" r="75%">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.45" stopColor="#f0c040" />
      <Stop offset="1" stopColor="#9a6a10" />
    </RadialGradient>,
    <RadialGradient key="shine" id={`${id}-shine`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffe08a" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ffe08a" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const cx = 100; const cy = 265; const r = 8.6;
    // Cada lado de la cinta: tres franjas paralelas que bajan hasta la medalla
    const strap = (x0, x1, side) => RIBBON_COLORS.map((c, k) => {
      const o = (k - 1) * 1.7 * side;
      return <Path key={`${side}${k}`} d={`M${x0 + o - 0.9} 249.5 L${x0 + o + 0.9} 249.5 L${x1 + o * 0.6 + 0.9} ${cy - r + 1.4} L${x1 + o * 0.6 - 0.9} ${cy - r + 1.4} Z`} fill={c} />;
    });
    return (
      <G>
        <Circle cx={cx} cy={cy} r={22} fill={`url(#${id}-shine)`} />
        {strap(91, 97.4, 1)}
        {strap(109, 102.6, -1)}
        {/* Anilla */}
        <Circle cx={cx} cy={cy - r - 0.6} r={1.6} fill="none" stroke="#d4a52c" strokeWidth={0.9} />
        {/* Medalla */}
        <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}-medal)`} stroke="#7a5410" strokeWidth={0.6} />
        <Circle cx={cx} cy={cy} r={r - 1.6} fill="none" stroke="#fff4bf" strokeWidth={0.4} opacity={0.8} />
        {/* Balón en relieve */}
        <Circle cx={cx} cy={cy} r={4.2} fill="none" stroke="#8a6414" strokeWidth={0.6} />
        <Path d={`M${cx - 1.3} ${cy - 1.1} L${cx + 1.3} ${cy - 1.1} L${cx + 1.9} ${cy + 0.8} L${cx} ${cy + 2} L${cx - 1.9} ${cy + 0.8} Z`} fill="#8a6414" />
        <Path d={`M${cx - 1.3} ${cy - 1.1} L${cx - 2} ${cy - 3.6} M${cx + 1.3} ${cy - 1.1} L${cx + 2} ${cy - 3.6} M${cx + 1.9} ${cy + 0.8} L${cx + 4} ${cy + 1.4} M${cx - 1.9} ${cy + 0.8} L${cx - 4} ${cy + 1.4} M${cx} ${cy + 2} L${cx} ${cy + 4.2}`} stroke="#8a6414" strokeWidth={0.45} />
        <Path d={star4(cx - 4.4, cy - 5, 1.8)} fill="#ffffff" />
        <Path d={star4(cx + 12, cy + 3, 1.4)} fill="#ffe08a" />
      </G>
    );
  },
};

// Semana de la remontada: una gráfica que cae en rojo y sube en verde cruzando
// la carta; en la punta, el marcador final 3–2.
const LED_FONT = Platform.select({ ios: 'Menlo', default: 'monospace' });
const COMEBACK = 'M10 196 L 28 214 L 44 232 L 62 212 L 82 222 L 104 176 L 122 186 L 146 124 L 162 132 L 186 64';
// Punta de flecha alineada con el último tramo (162,132)→(186,64)
const COMEBACK_HEAD = (() => {
  const [ax, ay, bx, by] = [162, 132, 186, 64];
  const ang = Math.atan2(ay - by, ax - bx); // hacia atrás
  const wing = (d) => `${(bx + Math.cos(ang + d) * 8).toFixed(2)} ${(by + Math.sin(ang + d) * 8).toFixed(2)}`;
  return `M${wing(0.5)} L${bx} ${by} L${wing(-0.5)}`;
})();

const remontada = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="line" id={`${id}-line`} x1="0" y1="1" x2="1" y2="0">
      <Stop offset="0" stopColor="#ef4444" />
      <Stop offset="0.35" stopColor="#f59e0b" />
      <Stop offset="0.6" stopColor="#4ade80" />
      <Stop offset="1" stopColor="#86efac" />
    </LinearGradient>,
    <RadialGradient key="red" id={`${id}-red`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ef4444" stopOpacity="0.35" />
      <Stop offset="1" stopColor="#ef4444" stopOpacity="0" />
    </RadialGradient>,
    <RadialGradient key="green" id={`${id}-green`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#4ade80" stopOpacity="0.35" />
      <Stop offset="1" stopColor="#4ade80" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id) => (
    <G>
      <Circle cx={30} cy={236} r={60} fill={`url(#${id}-red)`} />
      <Circle cx={178} cy={60} r={70} fill={`url(#${id}-green)`} />
      {/* Rejilla de gráfica */}
      <Path d="M0 90 L200 90 M0 140 L200 140 M0 190 L200 190 M50 0 L50 290 M100 0 L100 290 M150 0 L150 290" stroke="#ffffff" strokeWidth={0.4} opacity={0.08} />
      {/* La gráfica: brillo y línea */}
      <Path d={COMEBACK} stroke={`url(#${id}-line)`} strokeWidth={5} fill="none" strokeLinejoin="round" opacity={0.12} />
      <Path d={COMEBACK} stroke={`url(#${id}-line)`} strokeWidth={1.5} fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={0.55} />
      <Path d={COMEBACK_HEAD} stroke="#86efac" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.85} />
      <Circle cx={44} cy={232} r={2} fill="#ef4444" />
    </G>
  ),
  over: () => {
    const x0 = 78; const x1 = 122; const y0 = 250.5; const y1 = 270;
    return (
      <G>
        {/* Marcador */}
        <Path d={`M${x0 + 3} ${y0} L${x1 - 3} ${y0} Q ${x1} ${y0} ${x1} ${y0 + 3} L${x1} ${y1 - 3} Q ${x1} ${y1} ${x1 - 3} ${y1} L${x0 + 3} ${y1} Q ${x0} ${y1} ${x0} ${y1 - 3} L${x0} ${y0 + 3} Q ${x0} ${y0} ${x0 + 3} ${y0} Z`} fill="#030604" stroke="#86efac" strokeWidth={0.7} />
        <SvgText x={100} y={y0 + 5.6} textAnchor="middle" fontFamily={LED_FONT} fontWeight="700" fontSize={3.6} letterSpacing={1.2} fill="#9ca3af">FINAL</SvgText>
        <SvgText x={89.5} y={y1 - 3} textAnchor="middle" fontFamily={LED_FONT} fontWeight="700" fontSize={11} fill="#4ade80">3</SvgText>
        <SvgText x={100} y={y1 - 4.2} textAnchor="middle" fontFamily={LED_FONT} fontWeight="700" fontSize={7} fill="#6b7280">-</SvgText>
        <SvgText x={110.5} y={y1 - 3} textAnchor="middle" fontFamily={LED_FONT} fontWeight="700" fontSize={11} fill="#ef4444">2</SvgText>
        {/* Flechita de subida junto al 3 */}
        <Path d={`M${x0 - 5} ${y1 - 4} L${x0 - 5} ${y0 + 4} M${x0 - 7.4} ${y0 + 6.4} L${x0 - 5} ${y0 + 4} L${x0 - 2.6} ${y0 + 6.4}`} stroke="#4ade80" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </G>
    );
  },
};

// Villalar · Día de Castilla y León (Valladolid): morado del pendón y, en la
// punta, un castillo dorado de tres torres con almenas, puerta y ventanas.
const crenels = (x0, x1, y, h = 1.6) => {
  // Almenas: dientes a lo largo de [x0, x1] con base en y
  const n = Math.max(2, Math.round((x1 - x0) / 2.6));
  const w = (x1 - x0) / (n * 2 - 1);
  let d = `M${x0} ${y}`;
  for (let i = 0; i < n; i += 1) {
    const a = x0 + i * 2 * w;
    d += ` L${a.toFixed(2)} ${y - h} L${(a + w).toFixed(2)} ${y - h} L${(a + w).toFixed(2)} ${y}`;
  }
  return `${d} L${x1} ${y}`;
};

const villalar = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ffe8a3" />
      <Stop offset="0.5" stopColor="#f2c14e" />
      <Stop offset="1" stopColor="#b8861b" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#e3a6f5" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#e3a6f5" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 273;
    const body = `M86 ${g} L86 262 L114 262 L114 ${g} Z`;
    const left = `M84 262 L84 254 L92 254 L92 262 Z`;
    const mid = `M95 254 L95 249.5 L105 249.5 L105 254 Z`;
    const right = `M108 262 L108 254 L116 254 L116 262 Z`;
    const midBody = `M94 262 L94 254 L106 254 L106 262 Z`;
    return (
      <G>
        <Ellipse cx={100} cy={262} rx={30} ry={16} fill={`url(#${id}-glow)`} />
        <G fill={`url(#${id}-gold)`} stroke="#6b3d08" strokeWidth={0.4} strokeLinejoin="round">
          <Path d={body} />
          <Path d={left} />
          <Path d={right} />
          <Path d={midBody} />
          <Path d={mid} />
          <Path d={`${crenels(84, 92, 254)} Z`} />
          <Path d={`${crenels(108, 116, 254)} Z`} />
          <Path d={`${crenels(95, 105, 249.5)} Z`} />
          <Path d={`${crenels(86, 114, 262, 1.4)} Z`} />
        </G>
        {/* Puerta y ventanas en morado */}
        <Path d={`M97.4 ${g} L97.4 268 Q 100 264.4 102.6 268 L102.6 ${g} Z`} fill="#330d3a" />
        <Path d="M87.4 257 L87.4 259.6 L88.6 259.6 L88.6 257 Q 88 256.2 87.4 257 Z M111.4 257 L111.4 259.6 L112.6 259.6 L112.6 257 Q 112 256.2 111.4 257 Z M99.2 255.6 L99.2 258.4 L100.8 258.4 L100.8 255.6 Q 100 254.6 99.2 255.6 Z" fill="#330d3a" />
        <Path d={`M74 ${g + 0.4} L126 ${g + 0.4}`} stroke="#e3a6f5" strokeWidth={0.6} opacity={0.6} />
        {[[76, 256, 1.6], [124, 258, 1.3]].map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#ffe8a3" />)}
      </G>
    );
  },
};

// Día del Libro (Asturias): azul tinta con oro de encuadernación y, en la
// punta, un libro abierto cuyas páginas son un campo de fútbol.
const diaLibro = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="pageL" id={`${id}-pageL`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#2f8f46" />
      <Stop offset="1" stopColor="#1f6b33" />
    </LinearGradient>,
    <LinearGradient key="pageR" id={`${id}-pageR`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#1f6b33" />
      <Stop offset="1" stopColor="#2f8f46" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#f0d9a8" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#f0d9a8" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    // Páginas: arco suave hacia el lomo (100)
    const pageL = 'M100 258.6 C 94 256 86 255.4 78.4 256.6 L 79.4 270.6 C 86.6 269.6 94 270.2 100 272.6 Z';
    const pageR = 'M100 258.6 C 106 256 114 255.4 121.6 256.6 L 120.6 270.6 C 113.4 269.6 106 270.2 100 272.6 Z';
    return (
      <G>
        <Ellipse cx={100} cy={263} rx={32} ry={16} fill={`url(#${id}-glow)`} />
        {/* Tapas y canto de las hojas */}
        <Path d="M100 260 C 93 257.2 84 256.8 76.6 258 L 77.6 273 C 85.6 272 93.6 272.6 100 275 C 106.4 272.6 114.4 272 122.4 273 L 123.4 258 C 116 256.8 107 257.2 100 260 Z" fill="#7a5410" />
        <Path d="M79.4 271.6 C 86.6 270.6 94 271.2 100 273.6 C 106 271.2 113.4 270.6 120.6 271.6" stroke="#f5ecd6" strokeWidth={0.9} fill="none" />
        {/* Páginas de césped */}
        <Path d={pageL} fill={`url(#${id}-pageL)`} />
        <Path d={pageR} fill={`url(#${id}-pageR)`} />
        {/* Líneas del campo: banda, áreas, medio campo y círculo en el lomo */}
        <G stroke="#ffffff" strokeWidth={0.45} fill="none" opacity={0.9}>
          <Path d="M81 258.4 C 88 257.6 95 258.4 100 260.4 C 105 258.4 112 257.6 119 258.4 L 118.2 269 C 111.6 268.4 105 269 100 271 C 95 269 88.4 268.4 81.8 269 Z" />
          <Path d="M81.4 261.2 L 86 261 L 86.4 266.4 L 81.8 266.6 M118.6 261.2 L 114 261 L 113.6 266.4 L 118.2 266.6" />
          <Circle cx={100} cy={265.6} r={3.6} />
        </G>
        {/* El balón en el centro, sobre el lomo */}
        <Circle cx={100} cy={265.6} r={2.2} fill="#ffffff" stroke="#050914" strokeWidth={0.4} />
        <Path d="M99.2 265 L100.8 265 L101.2 266.1 L100 266.9 L98.8 266.1 Z" fill="#050914" />
        {/* Cinta de marcapáginas */}
        <Path d="M104 272 L 104 277 L 105.4 275.8 L 106.8 277 L 106.8 271.4" fill="#c0392b" />
        {[[74, 254, 1.5], [126, 255, 1.3]].map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#f0d9a8" />)}
      </G>
    );
  },
};

// Día de la Madre: en la punta, la madre (con coleta) y su hijo, que le
// regala un tulipán; corazón encima y el balón a los pies del pequeño.
const diaMadre = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffb3d6" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ffb3d6" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 272;
    const mom = 93; const kid = 107;
    const mk = 22 / 22; const kk = 13.5 / 22;
    const hand = [101.4, g - 12.2]; // donde se juntan las manos con el tulipán
    return (
      <G>
        <Ellipse cx={100} cy={g - 8} rx={26} ry={15} fill={`url(#${id}-glow)`} />
        {/* Coleta de la madre, por detrás de la cabeza */}
        <Path d={`M${mom - 1.6} ${g - 22.6} C ${mom - 4.4} ${g - 23} ${mom - 5.4} ${g - 20.4} ${mom - 4.8} ${g - 17.6} C ${mom - 4.2} ${g - 19.2} ${mom - 3.2} ${g - 20} ${mom - 2} ${g - 20} Z`} fill="#ff5a00" />
        <Circle cx={mom - 2} cy={g - 22.2} r={0.8} fill="#ffe0ef" />
        <Standing x={mom} g={g} h={22} color="#ff5a00" arm="left" />
        <Standing x={kid} g={g} h={13.5} color="#ff5a00" arm="right" />
        {/* Brazos hacia el tulipán */}
        <Path d={`M${mom + 2.8 * mk} ${g - 17 * mk} L ${hand[0] - 0.4} ${hand[1] - 0.2}`} stroke="#ff5a00" strokeWidth={1.6 * mk} strokeLinecap="round" />
        <Path d={`M${kid - 2.8 * kk} ${g - 17 * kk} L ${hand[0] + 0.6} ${hand[1] + 0.4}`} stroke="#ff5a00" strokeWidth={1.2} strokeLinecap="round" />
        {/* El tulipán */}
        <Path d={`M${hand[0]} ${hand[1]} L ${hand[0] + 0.2} ${hand[1] - 5.2}`} stroke="#4fae3c" strokeWidth={0.6} />
        <Path d={`M${hand[0] + 0.1} ${hand[1] - 2.4} C ${hand[0] + 1.8} ${hand[1] - 3} ${hand[0] + 2.4} ${hand[1] - 4.6} ${hand[0] + 2} ${hand[1] - 5.6} C ${hand[0] + 1} ${hand[1] - 4.6} ${hand[0] + 0.4} ${hand[1] - 3.6} ${hand[0] + 0.1} ${hand[1] - 2.4} Z`} fill="#4fae3c" />
        <Path d={`M${hand[0] - 1.8} ${hand[1] - 5.4} C ${hand[0] - 2} ${hand[1] - 8.6} ${hand[0] - 1.2} ${hand[1] - 9} ${hand[0] - 1} ${hand[1] - 9.2} L ${hand[0] + 0.2} ${hand[1] - 7.6} L ${hand[0] + 1.4} ${hand[1] - 9.2} C ${hand[0] + 1.6} ${hand[1] - 9} ${hand[0] + 2.4} ${hand[1] - 8.6} ${hand[0] + 2.2} ${hand[1] - 5.4} C ${hand[0] + 1.4} ${hand[1] - 4.4} ${hand[0] - 1} ${hand[1] - 4.4} ${hand[0] - 1.8} ${hand[1] - 5.4} Z`} fill="#ffffff" stroke="#c2185b" strokeWidth={0.3} />
        {/* El balón, a los pies del pequeño */}
        <Circle cx={kid + 6} cy={g - 2.2} r={2.2} fill="#ffffff" stroke="#1c0611" strokeWidth={0.5} />
        <Path d={`M${kid + 5.2} ${g - 2.9} L${kid + 6.8} ${g - 2.9} L${kid + 7.2} ${g - 1.8} L${kid + 6} ${g - 1.1} L${kid + 4.8} ${g - 1.8} Z`} fill="#1c0611" />
        <Path d={`M${mom - 16} ${g + 0.4} L${kid + 18} ${g + 0.4}`} stroke="#ffb3d6" strokeWidth={0.6} opacity={0.6} />
        {/* Corazón encima */}
        <Path d={`M${hand[0] + 6} ${g - 21.2} C ${hand[0] + 4.6} ${g - 22.8} ${hand[0] + 2.8} ${g - 21.6} ${hand[0] + 4} ${g - 19.8} L ${hand[0] + 6} ${g - 17.8} L ${hand[0] + 8} ${g - 19.8} C ${hand[0] + 9.2} ${g - 21.6} ${hand[0] + 7.4} ${g - 22.8} ${hand[0] + 6} ${g - 21.2} Z`} fill="#ffe0ef" />
      </G>
    );
  },
};

// Semana del MVP: en la punta, una copa dorada con una estrella grabada,
// entre dos ramas de laurel, con destellos.
const laurel = (side) => {
  // Rama curva desde abajo hacia arriba, hojas alternas
  const leaves = [];
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5;
        const x = 100 + side * (16.5 + t * 3);
    const y = 274 - t * 20;
    const rot = (side > 0 ? -25 - t * 30 : 205 + t * 30);
    leaves.push(<Ellipse key={i} cx={x + side * 1.2} cy={y} rx={2.6} ry={1.05} fill="#d9a520" transform={`rotate(${rot} ${x + side * 1.2} ${y})`} />);
    leaves.push(<Ellipse key={`i${i}`} cx={x - side * 1.4} cy={y - 0.8} rx={2.3} ry={0.95} fill="#b8861b" transform={`rotate(${-rot} ${x - side * 1.4} ${y - 0.8})`} />);
  }
  return leaves;
};

const semanaMvp = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="cup" id={`${id}-cup`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#b8861b" />
      <Stop offset="0.35" stopColor="#fff1b8" />
      <Stop offset="0.6" stopColor="#f2c14e" />
      <Stop offset="1" stopColor="#9a6a10" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fde68a" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#fde68a" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => (
    <G>
      <Ellipse cx={100} cy={263} rx={28} ry={17} fill={`url(#${id}-glow)`} />
      {laurel(-1)}
      {laurel(1)}
      <G fill={`url(#${id}-cup)`} stroke="#6b4208" strokeWidth={0.4} strokeLinejoin="round">
        {/* Asas */}
        <Path d="M91.4 253.4 C 86 253.4 86.2 260.4 92.6 261.4" fill="none" stroke="#d9a520" strokeWidth={1.3} />
        <Path d="M108.6 253.4 C 114 253.4 113.8 260.4 107.4 261.4" fill="none" stroke="#d9a520" strokeWidth={1.3} />
        {/* Copa */}
        <Path d="M90.6 251.6 L 109.4 251.6 C 109.4 259 106 263.6 100 264 C 94 263.6 90.6 259 90.6 251.6 Z" />
        {/* Tallo y peana */}
        <Path d="M98.6 264 L 101.4 264 L 101 268.2 L 99 268.2 Z" />
        <Path d="M96.2 268.2 L 103.8 268.2 L 104.4 270 L 95.6 270 Z" />
        <Path d="M94 270 L 106 270 L 106 273.4 L 94 273.4 Z" />
      </G>
      <Path d="M90.6 251.6 L 109.4 251.6" stroke="#fff1b8" strokeWidth={0.6} />
      {/* Estrella grabada */}
      <Path d="M100 254 L101.06 256.54 L103.8 256.76 L101.72 258.56 L102.35 261.24 L100 259.8 L97.65 261.24 L98.28 258.56 L96.2 256.76 L98.94 256.54 Z" fill="#7a4d08" />
      <Path d="M96.4 271.7 L 103.6 271.7" stroke="#7a4d08" strokeWidth={0.5} />
      {[[84, 252, 1.5], [117, 251.5, 1.3], [123, 266, 1.1]].map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#fffbe6" />)}
    </G>
  ),
};

// San Pedro Regalado (Valladolid): granate de fiestas; en la punta, una torre
// de campanario dorada bajo dos palmeras de fuegos artificiales.
const firework = (cx, cy, r, color, n = 12) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  const x1 = cx + Math.cos(a) * r * 0.35; const y1 = cy + Math.sin(a) * r * 0.35;
  const x2 = cx + Math.cos(a) * r; const y2 = cy + Math.sin(a) * r;
  return (
    <G key={i}>
      <Path d={`M${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)}`} stroke={color} strokeWidth={0.55} strokeLinecap="round" />
      <Circle cx={x2 + Math.cos(a) * 0.9} cy={y2 + Math.sin(a) * 0.9} r={0.45} fill={color} />
    </G>
  );
});

const sanPedroRegalado = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ffe8a3" />
      <Stop offset="0.5" stopColor="#f2c14e" />
      <Stop offset="1" stopColor="#b8861b" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff9a3d" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#ff9a3d" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 274;
    return (
      <G>
        <Ellipse cx={100} cy={260} rx={30} ry={16} fill={`url(#${id}-glow)`} />
        {firework(84, 257, 6, '#f7d58a')}
        {firework(116.5, 255.5, 5.2, '#ff9a3d', 10)}
        {/* Torre: cuerpo, cuerpo de campanas, chapitel y cruz-veleta */}
        <G fill={`url(#${id}-gold)`} stroke="#6b3d08" strokeWidth={0.4} strokeLinejoin="round">
          <Path d={`M95.4 ${g} L95.4 262 L104.6 262 L104.6 ${g} Z`} />
          <Path d="M94.6 262 L105.4 262 L105.4 260.6 L94.6 260.6 Z" />
          <Path d="M96.4 260.6 L96.4 254.4 L103.6 254.4 L103.6 260.6 Z" />
          <Path d="M95.8 254.4 L104.2 254.4 L104.2 253.2 L95.8 253.2 Z" />
          <Path d="M96.8 253.2 L100 247.6 L103.2 253.2 Z" />
        </G>
        <Path d="M100 247.6 L100 245.4 M99 246.4 L101 246.4" stroke="#f2c14e" strokeWidth={0.5} strokeLinecap="round" />
        {/* Vano de campana, ventana y puerta */}
        <Path d="M98.6 260 L98.6 257 Q 100 255.2 101.4 257 L101.4 260 Z" fill="#3a0712" />
        <Circle cx={100} cy={258.6} r={0.7} fill="#f2c14e" />
        <Path d="M99.3 267 L99.3 265.2 Q 100 264.2 100.7 265.2 L100.7 267 Z" fill="#3a0712" />
        <Path d={`M98.2 ${g} L98.2 270.6 Q 100 268.6 101.8 270.6 L101.8 ${g} Z`} fill="#3a0712" />
        <Path d={`M76 ${g + 0.4} L124 ${g + 0.4}`} stroke="#f7d58a" strokeWidth={0.6} opacity={0.6} />
      </G>
    );
  },
};

// Semana de la sidra (Asturias): verde manzana; en la punta, el escanciado:
// la botella en alto, el chorro cayendo y el vaso inclinado, con la sidra
// rompiendo contra la pared de abajo del vaso; balón al lado.
const SIDRA_TILT = (-22 * Math.PI) / 180; // la boca del vaso mira arriba a la derecha
const SIDRA_PIVOT = [105.2, 273];
const sidraRot = ([x, y]) => {
  const dx = x - SIDRA_PIVOT[0]; const dy = y - SIDRA_PIVOT[1];
  return [SIDRA_PIVOT[0] + dx * Math.cos(SIDRA_TILT) - dy * Math.sin(SIDRA_TILT), SIDRA_PIVOT[1] + dx * Math.sin(SIDRA_TILT) + dy * Math.cos(SIDRA_TILT)];
};
// Esquinas: arriba izq., arriba der., abajo der., abajo izq. (levantado: va en la mano)
const GLASS = [[96, 262], [106, 262], [105.2, 273], [96.8, 273]].map(sidraRot).map(([x, y]) => [x, y - 2.6]);
const GLASS_D = `M${GLASS.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} Z`;
// La pared izquierda queda por debajo y mira hacia arriba: ahí rompe el chorro
const SIDRA_HIT = (() => {
  const [a, b] = [GLASS[0], GLASS[3]]; const k = 0.6;
  return [a[0] + (b[0] - a[0]) * k + 0.6, a[1] + (b[1] - a[1]) * k - 0.2];
})();
const SIDRA_MOUTH = [104, 254]; // boca de la botella
const SIDRA_LEVEL = 268.4; // la superficie de la sidra queda horizontal

const sidra = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="bottle" id={`${id}-bottle`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#0f3d1c" />
      <Stop offset="0.4" stopColor="#3f8a4a" />
      <Stop offset="1" stopColor="#0a2a13" />
    </LinearGradient>,
    <LinearGradient key="cider" id={`${id}-cider`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffd970" />
      <Stop offset="1" stopColor="#d99a1e" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#e1f59a" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#e1f59a" stopOpacity="0" />
    </RadialGradient>,
    <ClipPath key="glass" id={`${id}-glass`}><Path d={GLASS_D} /></ClipPath>,
  ],
  over: (id) => {
    const g = 274;
    // Botella en alto a la derecha, con la boca hacia abajo a la izquierda
    const bottle = 'M-2.4 0 L 2.4 0 L 2.4 -9 Q 2.4 -11.4 1 -12.6 L 0.8 -15.6 L -0.8 -15.6 L -1 -12.6 Q -2.4 -11.4 -2.4 -9 Z';
    const [mx, my] = SIDRA_MOUTH;
    const [hx, hy] = SIDRA_HIT;
    return (
      <G>
        <Ellipse cx={102} cy={262} rx={30} ry={16} fill={`url(#${id}-glow)`} />
        <G transform={`translate(${mx} ${my}) rotate(-106) translate(0 12.48) scale(0.8)`}>
          <Path d={bottle} fill={`url(#${id}-bottle)`} stroke="#04140a" strokeWidth={0.4} />
          <Path d="M-2.4 -2.6 L 2.4 -2.6 L 2.4 -6.6 L -2.4 -6.6 Z" fill="#f5ecd6" opacity={0.9} />
          <Path d="M-0.8 -15.6 L 0.8 -15.6 L 0.8 -14.6 L -0.8 -14.6 Z" fill="#c9b27a" />
        </G>
        {/* Vaso inclinado: cristal, sidra con la superficie horizontal y espuma */}
        <Path d={GLASS_D} fill="#ffffff" opacity={0.16} />
        <G clipPath={`url(#${id}-glass)`}>
          <Rect x={88} y={SIDRA_LEVEL} width={24} height={10} fill={`url(#${id}-cider)`} />
          <Path d={`M88 ${SIDRA_LEVEL + 0.2} Q 93 ${SIDRA_LEVEL - 2} 98 ${SIDRA_LEVEL - 0.6} Q 103 ${SIDRA_LEVEL - 1.6} 112 ${SIDRA_LEVEL + 0.2} L112 ${SIDRA_LEVEL + 1} L88 ${SIDRA_LEVEL + 1} Z`} fill="#fff8e1" />
          {/* Tras romper, la sidra resbala por la pared hasta el líquido */}
          <Path d={`M${hx} ${hy} L ${hx + 1} ${SIDRA_LEVEL}`} stroke="#ffe7a0" strokeWidth={0.8} strokeLinecap="round" />
        </G>
        <Path d={GLASS_D} fill="none" stroke="#f5ecd6" strokeWidth={0.45} strokeLinejoin="round" />
        {/* Chorro: sale de la botella y cae dentro del vaso */}
        <Path d={`M${mx} ${my} C ${mx - 3.4} ${my + 0.9} ${hx + 2.4} ${hy - 9} ${hx} ${hy}`} stroke={`url(#${id}-cider)`} strokeWidth={0.9} fill="none" strokeLinecap="round" />
        {/* Rompe: salpicaduras alrededor del impacto */}
        {[[1.4, -1.4, 0.45], [2.4, -0.2, 0.35], [0.6, -2.4, 0.3], [2, -2.6, 0.28]].map(([dx, dy, r]) => <Circle key={`${dx}${dy}`} cx={hx + dx} cy={hy + dy} r={r} fill="#ffd970" />)}
        {/* Balón */}
        <Circle cx={116} cy={g - 2.4} r={2.4} fill="#ffffff" stroke="#0c1102" strokeWidth={0.5} />
        <Path d={`M115.1 ${g - 3.2} L116.9 ${g - 3.2} L117.3 ${g - 2} L116 ${g - 1.2} L114.7 ${g - 2} Z`} fill="#0c1102" />
        <Path d={`M78 ${g + 0.4} L122 ${g + 0.4}`} stroke="#e1f59a" strokeWidth={0.6} opacity={0.6} />
      </G>
    );
  },
};

// Última jornada: negro y plata; en la punta, la bandera a cuadros de meta
// ondeando en su mástil, con el balón al pie.
const FLAG = { x: 91, top: 249.6, w: 22, h: 12, cols: 6, rows: 4 };
const flagWave = (x) => Math.sin(((x - FLAG.x) / FLAG.w) * Math.PI * 1.6) * 1.6 * ((x - FLAG.x) / FLAG.w + 0.15);

const ultimaJornada = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="pole" id={`${id}-pole`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#71717a" />
      <Stop offset="0.5" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#52525b" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#e4e4e7" stopOpacity="0.32" />
      <Stop offset="1" stopColor="#e4e4e7" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 274;
    const cw = FLAG.w / FLAG.cols; const ch = FLAG.h / FLAG.rows;
    const end = FLAG.x + FLAG.w;
    const cells = [];
    for (let i = 0; i < FLAG.cols; i += 1) {
      for (let j = 0; j < FLAG.rows; j += 1) {
        const x0 = FLAG.x + i * cw; const x1 = x0 + cw;
        const y = (x, k) => FLAG.top + k * ch + flagWave(x);
        if ((i + j) % 2) continue; // las negras las pone la tela de fondo
        cells.push(
          <Path
            key={`${i}-${j}`}
            d={`M${x0.toFixed(2)} ${y(x0, j).toFixed(2)} L${x1.toFixed(2)} ${y(x1, j).toFixed(2)} L${x1.toFixed(2)} ${y(x1, j + 1).toFixed(2)} L${x0.toFixed(2)} ${y(x0, j + 1).toFixed(2)} Z`}
            fill="#f4f4f5"
          />,
        );
      }
    }
    // Sombra suave de los pliegues
    const shade = Array.from({ length: 3 }, (_, k) => {
      const x = FLAG.x + FLAG.w * (0.3 + k * 0.3);
      return <Path key={k} d={`M${x} ${FLAG.top + flagWave(x)} L${x} ${FLAG.top + FLAG.h + flagWave(x)}`} stroke="#000000" strokeWidth={2.4} opacity={0.12} />;
    });
    return (
      <G>
        <Ellipse cx={100} cy={262} rx={28} ry={16} fill={`url(#${id}-glow)`} />
        {/* Tela negra entera (mismo contorno ondulado) y encima las casillas blancas */}
        <Path d={`M${FLAG.x} ${FLAG.top + flagWave(FLAG.x)} ${Array.from({ length: 12 }, (_, k) => { const x = FLAG.x + ((k + 1) / 12) * FLAG.w; return `L${x.toFixed(2)} ${(FLAG.top + flagWave(x)).toFixed(2)}`; }).join(' ')} ${Array.from({ length: 13 }, (_, k) => { const x = end - (k / 12) * FLAG.w; return `L${x.toFixed(2)} ${(FLAG.top + FLAG.h + flagWave(x)).toFixed(2)}`; }).join(' ')} Z`} fill="#111113" />
        {cells}
        {shade}
        {/* Mástil */}
        <Path d={`M${FLAG.x - 0.8} ${FLAG.top - 1} L${FLAG.x + 0.1} ${FLAG.top - 1} L${FLAG.x + 0.1} ${g} L${FLAG.x - 0.8} ${g} Z`} fill={`url(#${id}-pole)`} />
        <Circle cx={FLAG.x - 0.35} cy={FLAG.top - 1.6} r={1.1} fill="#f4f4f5" />
        {/* Balón al pie */}
        <Circle cx={97} cy={g - 2.4} r={2.4} fill="#ffffff" stroke="#08080a" strokeWidth={0.5} />
        <Path d={`M96.1 ${g - 3.2} L97.9 ${g - 3.2} L98.3 ${g - 2} L97 ${g - 1.2} L95.7 ${g - 2} Z`} fill="#08080a" />
        <Path d={`M78 ${g + 0.4} L122 ${g + 0.4}`} stroke="#e4e4e7" strokeWidth={0.6} opacity={0.5} />
      </G>
    );
  },
};

// Semana del fútbol (legendaria): noche de estadio. Dos torres de focos en las
// esquinas barren la carta con su luz; en la punta, el balón brilla entre los
// flashes de la grada.
const FLOODS = [
  { x: 27, y: 32, side: -1, phase: 0 },
  { x: 173, y: 32, side: 1, phase: 0.5 },
];
const beamPath = (f, tx) => `M${f.x - 3} ${f.y + 3} L${(tx - 26).toFixed(2)} 236 L${(tx + 26).toFixed(2)} 236 L${f.x + 3} ${f.y + 3} Z`;
const CROWD_FLASHES = [[72, 252, 0.05], [81, 262, 0.38], [126, 255, 0.2], [118, 266, 0.62], [66, 244, 0.78], [134, 246, 0.9], [88, 272, 0.52], [112, 273, 0.3]];

export function FootballBall({ cx, cy, r, id }) {
  const pent = (x, y, rad, rot) => `M${Array.from({ length: 5 }, (_, k) => {
    const a = rot + (k / 5) * Math.PI * 2 - Math.PI / 2;
    return `${(x + Math.cos(a) * rad).toFixed(2)} ${(y + Math.sin(a) * rad).toFixed(2)}`;
  }).join(' L')} Z`;
  const inner = r * 0.3;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}-ball)`} />
      <G clipPath={`url(#${id}-ballClip)`}>
        <Path d={pent(cx, cy, inner, 0)} fill="#0b1a45" />
        {Array.from({ length: 5 }, (_, k) => {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
          const vx = cx + Math.cos(a) * inner; const vy = cy + Math.sin(a) * inner;
          const ox = cx + Math.cos(a) * r * 0.98; const oy = cy + Math.sin(a) * r * 0.98;
          const px = cx + Math.cos(a + Math.PI / 5) * r * 0.9; const py = cy + Math.sin(a + Math.PI / 5) * r * 0.9;
          return (
            <G key={k}>
              <Path d={`M${vx.toFixed(2)} ${vy.toFixed(2)} L${(cx + Math.cos(a) * r * 0.66).toFixed(2)} ${(cy + Math.sin(a) * r * 0.66).toFixed(2)}`} stroke="#0b1a45" strokeWidth={0.45} />
              <Path d={pent(px, py, r * 0.27, a + Math.PI / 5 + Math.PI)} fill="#0b1a45" />
              <Path d={`M${(cx + Math.cos(a) * r * 0.62).toFixed(2)} ${(cy + Math.sin(a) * r * 0.62).toFixed(2)} L${ox.toFixed(2)} ${oy.toFixed(2)}`} stroke="#0b1a45" strokeWidth={0.35} opacity={0.5} />
            </G>
          );
        })}
      </G>
      <Circle cx={cx} cy={cy} r={r} fill="none" stroke="#0b1a45" strokeWidth={0.5} />
      <Ellipse cx={cx - r * 0.35} cy={cy - r * 0.42} rx={r * 0.32} ry={r * 0.18} fill="#ffffff" opacity={0.7} />
    </G>
  );
}

function FloodTower({ f }) {
  return (
    <G>
      <Rect x={f.x - 6} y={f.y - 3} width={12} height={6} rx={1} fill="#0b1a45" stroke="#bfdbfe" strokeWidth={0.5} />
      {[0, 1, 2].map((i) => [0, 1].map((j) => (
        <Circle key={`${i}${j}`} cx={f.x - 3.8 + i * 3.8} cy={f.y - 1.3 + j * 2.6} r={1} fill="#ffffff" />
      )))}
    </G>
  );
}

const semanaFutbol = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="beam" id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#bfdbfe" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="ball" id={`${id}-ball`} cx="40%" cy="35%" r="70%">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#c7d6ef" />
    </RadialGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fde68a" stopOpacity="0.55" />
      <Stop offset="0.5" stopColor="#bfdbfe" stopOpacity="0.18" />
      <Stop offset="1" stopColor="#bfdbfe" stopOpacity="0" />
    </RadialGradient>,
    <ClipPath key="ballClip" id={`${id}-ballClip`}><Circle cx={100} cy={263.5} r={8.4} /></ClipPath>,
  ],
  back: (id, clock, card, live) => (live ? null : (
    <G>
      {FLOODS.map((f) => {
        // Barre de un lado a otro y vuelve
        const a = 100 + f.side * 50; const z = 100 - f.side * 10;
        const beam = clock
          ? <AnimatedPath d={clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (f.phase ? [z, a, z, a, z] : [a, z, a, z, a]).map((tx) => beamPath(f, tx)) })} fill={`url(#${id}-beam)`} opacity={0.5} />
          : <Path d={beamPath(f, 100 + f.side * 20)} fill={`url(#${id}-beam)`} opacity={0.5} />;
        return (
          <G key={f.x}>
            {beam}
            {/* Torre de focos */}
            <FloodTower f={f} />
          </G>
        );
      })}
    </G>
  )),
  over: (id, clock, card, live) => (live ? null : (
    <G>
      {clock
        ? <AnimatedCircle cx={100} cy={263.5} r={pulse(clock, 18, 22, 3)} fill={`url(#${id}-halo)`} />
        : <Circle cx={100} cy={263.5} r={20} fill={`url(#${id}-halo)`} />}
      {/* Flashes de la grada */}
      {CROWD_FLASHES.map(([x, y, ph]) => (clock
        ? <AnimatedPath key={x} d={star4(x, y, 2)} fill="#ffffff" opacity={twinkle(clock, ph, 0, 1, 0.14)} />
        : <Path key={x} d={star4(x, y, 1.4)} fill="#ffffff" opacity={0.6} />))}
      <FootballBall cx={100} cy={263.5} r={8.4} id={id} />
    </G>
  )),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = semanaFutbol.defs(pid);
    return (
      <LiveRoot>
        {/* Focos: el haz gira desde la torre de un lado a otro */}
        {FLOODS.map((f) => {
          const a = 100 + f.side * 50; const z = 100 - f.side * 10; const m = (a + z) / 2;
          const L = 236 - (f.y + 3);
          const deg = (tx) => `${((-Math.asin((tx - m) / L) * 180) / Math.PI).toFixed(2)}deg`;
          const x0 = Math.min(f.x - 3, m - 26) - 1; const x1 = Math.max(f.x + 3, m + 26) + 1;
          return (
            <Piece key={`b${f.x}`} u={u} box={[x0, f.y, x1 - x0, 237 - f.y]} defs={defs} origin={[f.x, f.y + 3]} style={{
              transform: [{ rotate: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (f.phase ? [z, a, z, a, z] : [a, z, a, z, a]).map(deg) }) }],
            }}>
              <Path d={beamPath(f, m)} fill={`url(#${pid}-beam)`} opacity={0.5} />
            </Piece>
          );
        })}
        {FLOODS.map((f) => <Piece key={`t${f.x}`} u={u} box={[f.x - 7, f.y - 4, 14, 8]}><FloodTower f={f} /></Piece>)}
        <LiveHalo u={u} defs={defs} clock={clock} cx={100} cy={263.5} rMin={18} rMax={22} fill={`url(#${pid}-halo)`} />
        {CROWD_FLASHES.map(([x, y, ph]) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={2} fill="#ffffff" phase={ph} min={0} max={1} length={0.14} />)}
        <Piece u={u} box={[91, 254.6, 18, 18]} defs={defs}><FootballBall cx={100} cy={263.5} r={8.4} id={pid} /></Piece>
      </LiveRoot>
    );
  },
};

// Fin de curso: naranja de atardecer de verano con confeti; en la punta, el
// birrete lanzado al aire, el diploma con su lazo y el balón, que ya toca.
const finCurso = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="paper" id={`${id}-paper`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fffaf0" />
      <Stop offset="0.5" stopColor="#f5e6c8" />
      <Stop offset="1" stopColor="#d9c39a" />
    </LinearGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fde047" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#fde047" stopOpacity="0" />
    </RadialGradient>,
  ],
  over: (id) => {
    const g = 274;
    return (
      <G>
        <Ellipse cx={100} cy={262} rx={30} ry={16} fill={`url(#${id}-glow)`} />
        {/* Birrete volando, algo girado, con estelas */}
        <Path d="M86.6 259.8 L 83.4 261.4 M87.6 262.6 L 84.6 264.4" stroke="#fde047" strokeWidth={0.6} strokeLinecap="round" opacity={0.7} />
        <G transform="rotate(-12 100 256)">
          <Path d="M93.4 256.6 L 93.4 260.6 Q 100 263.4 106.6 260.6 L 106.6 256.6 Z" fill="#141414" />
          <Path d="M88 255 L 100 250 L 112 255 L 100 260 Z" fill="#1f1f1f" stroke="#3a3a3a" strokeWidth={0.4} strokeLinejoin="round" />
          <Circle cx={100} cy={255} r={0.7} fill="#fde047" />
          <Path d="M100 255 L 108.4 256.6 L 108.6 260.4" stroke="#fde047" strokeWidth={0.5} fill="none" strokeLinecap="round" />
          <Path d="M107.7 260.2 L 109.5 260.2 L 109.9 263.4 L 107.3 263.4 Z" fill="#fde047" />
        </G>
        {/* Diploma enrollado con lazo rojo */}
        <Path d={`M80.6 ${g - 5.6} L 94.4 ${g - 5.6} L 94.4 ${g - 1} L 80.6 ${g - 1} Z`} fill={`url(#${id}-paper)`} />
        <Ellipse cx={80.6} cy={g - 3.3} rx={1.1} ry={2.3} fill="#d9c39a" />
        <Ellipse cx={94.4} cy={g - 3.3} rx={1.1} ry={2.3} fill="#fffaf0" stroke="#d9c39a" strokeWidth={0.3} />
        <Ellipse cx={94.4} cy={g - 3.3} rx={0.4} ry={1} fill="#d9c39a" />
        <Path d={`M86.6 ${g - 5.6} L 88.4 ${g - 5.6} L 88.4 ${g - 1} L 86.6 ${g - 1} Z`} fill="#dc2626" />
        <Path d={`M87.5 ${g - 1} L 86 ${g + 1.4} M87.5 ${g - 1} L 89.2 ${g + 1.2}`} stroke="#dc2626" strokeWidth={0.8} strokeLinecap="round" />
        {/* Balón */}
        <Circle cx={112} cy={g - 2.6} r={2.6} fill="#ffffff" stroke="#1c0a03" strokeWidth={0.5} />
        <Path d={`M111.1 ${g - 3.4} L112.9 ${g - 3.4} L113.3 ${g - 2.2} L112 ${g - 1.3} L110.7 ${g - 2.2} Z`} fill="#1c0a03" />
        <Path d={`M76 ${g + 0.4} L124 ${g + 0.4}`} stroke="#fed7aa" strokeWidth={0.6} opacity={0.6} />
        {[[118, 252, 1.4], [82, 252, 1.2]].map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#fff7cc" />)}
      </G>
    );
  },
};

// Aniversario EasyFutbol (legendaria, 2 años): negro y oro con el naranja de
// la marca. Un gran "2" de fondo, confeti naranja, blanco y dorado cayendo y,
// en la punta, la tarta de dos pisos con un balón y dos velas encendidas.
const ANNIV_CONFETTI = ['#ff5a00', '#ffffff', '#ffd56b', '#ff9a3d'];
const ANNIV_CANDLES = [[96, 0.15], [104, 0.6]];

const aniversario = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="brand" id={`${id}-brand`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff5a00" stopOpacity="0.38" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="two" id={`${id}-two`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ffd56b" stopOpacity="0.2" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0.1" />
    </LinearGradient>,
    <LinearGradient key="sponge" id={`${id}-sponge`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff3e0" />
      <Stop offset="1" stopColor="#e8c9a0" />
    </LinearGradient>,
    <LinearGradient key="flame" id={`${id}-flame`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ff5a00" />
      <Stop offset="0.45" stopColor="#ffd56b" />
      <Stop offset="1" stopColor="#fff8e0" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffb36b" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id, clock, card, live) => (
    <G>
      <Circle cx={100} cy={150} r={120} fill={`url(#${id}-brand)`} />
      {/* El gran 2 de los dos años */}
      <SvgText x={100} y={232} textAnchor="middle" fontWeight="900" fontSize={230} fill={`url(#${id}-two)`}>2</SvgText>
      {live ? null : <Confetti clock={clock} colors={ANNIV_CONFETTI} />}
    </G>
  ),
  over: (id, clock, card, live) => {
    if (live) return null; // tarta, velas y halo van en aniversario.live
    return (
      <G>
        {clock
          ? <AnimatedCircle cx={100} cy={258} r={pulse(clock, 22, 26, 3)} fill={`url(#${id}-halo)`} />
          : <Circle cx={100} cy={258} r={24} fill={`url(#${id}-halo)`} />}
        <AnnivCake id={id} />
        {ANNIV_CANDLES.map(([x, ph]) => (
          <G key={x}>
            {clock
              ? <AnimatedPath d={clock.interpolate({ inputRange: [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1], outputRange: [0, 1, -0.6, 0.8, -1, 0.4, 0].map((l, k) => flamePath(x, 251.4, ((k + ph * 6) % 2 ? 1 : -1) * Math.abs(l) * 0.6, 0.62 + ((k + ph * 10) % 3) * 0.05)) })} fill={`url(#${id}-flame)`} opacity={twinkle(clock, ph * 0.7, 0.85, 1, 0.3)} />
              : <Path d={flamePath(x, 251.4, 0.2, 0.62)} fill={`url(#${id}-flame)`} />}
          </G>
        ))}
      </G>
    );
  },
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = aniversario.defs(pid);
    return (
      <LiveRoot>
        <LiveConfetti u={u} clock={clock} colors={ANNIV_CONFETTI} />
        <LiveHalo u={u} defs={defs} clock={clock} cx={100} cy={258} rMin={22} rMax={26} fill={`url(#${pid}-halo)`} />
        <Piece u={u} box={[83, 250, 34, 26]} defs={defs}><AnnivCake id={pid} /></Piece>
        {ANNIV_CANDLES.map(([x, ph]) => <LiveFlame key={x} u={u} defs={defs} clock={clock} x={x} y={251.4} ph={ph} tall={0.62} tallStep={0.05} leanScale={0.6} fill={`url(#${pid}-flame)`} />)}
      </LiveRoot>
    );
  },
};

function AnnivCake({ id }) {
  const g = 274;
  return (
      <G>
        {/* Tarta: piso de abajo y piso de arriba, con glaseado naranja que gotea */}
        <Path d={`M86 ${g} L86 266 L114 266 L114 ${g} Z`} fill={`url(#${id}-sponge)`} />
        <Path d="M85.4 266.6 L 114.6 266.6 L 114.6 265 Q 114.6 264 113.6 264 L 86.4 264 Q 85.4 264 85.4 265 Z M88 266.6 Q 89 269.4 90 266.6 M95 266.6 Q 96 270 97 266.6 M104 266.6 Q 105 269 106 266.6 M110 266.6 Q 111 269.8 112 266.6" fill="#ff5a00" />
        <Path d={`M91 264 L91 258.6 L109 258.6 L109 264 Z`} fill={`url(#${id}-sponge)`} />
        <Path d="M90.4 259.6 L 109.6 259.6 L 109.6 258.4 Q 109.6 257.4 108.6 257.4 L 91.4 257.4 Q 90.4 257.4 90.4 258.4 Z M93 259.6 Q 94 262 95 259.6 M101 259.6 Q 102 262.4 103 259.6" fill="#ff5a00" />
        <Path d={`M84 ${g} L116 ${g} L116 ${g + 1} L84 ${g + 1} Z`} fill="#d4a52c" />
        {/* Balón en el frente de la tarta */}
        <Circle cx={100} cy={270.2} r={2.4} fill="#ffffff" stroke="#0f0f0f" strokeWidth={0.45} />
        <Path d="M99.1 269.4 L100.9 269.4 L101.3 270.6 L100 271.4 L98.7 270.6 Z" fill="#0f0f0f" />
        {/* Dos velas */}
        {ANNIV_CANDLES.map(([x]) => (
          <G key={x}>
            <Path d={`M${x - 0.9} 257.4 L${x - 0.9} 252.2 L${x + 0.9} 252.2 L${x + 0.9} 257.4 Z`} fill="#ffffff" />
            <Path d={`M${x - 0.9} 253.6 L${x + 0.9} 252.8 M${x - 0.9} 255.4 L${x + 0.9} 254.6 M${x - 0.9} 257.2 L${x + 0.9} 256.4`} stroke="#ff5a00" strokeWidth={0.5} />
            <Path d={`M${x} 252.2 L${x} 251.4`} stroke="#2a1a10" strokeWidth={0.4} />
          </G>
        ))}
      </G>
  );
}

// Noches de fútbol: noche de verano en azul pizarra. En la punta, una luna
// creciente que es un balón, sobre una portería en silueta y estrellas.
const MOON = { cx: 104, cy: 258.6, r: 8.2 };

const nochesFutbol = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="moonGlow" id={`${id}-moonGlow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#e2e8f0" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#e2e8f0" stopOpacity="0" />
    </RadialGradient>,
    <RadialGradient key="moon" id={`${id}-moon`} cx="65%" cy="35%" r="75%">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#dbe3ee" />
    </RadialGradient>,
    <ClipPath key="moonClip" id={`${id}-moonClip`}><Circle cx={MOON.cx} cy={MOON.cy} r={MOON.r} /></ClipPath>,
  ],
  over: (id) => {
    const { cx, cy, r } = MOON;
    const g = 274;
    const patch = (x, y, rad, rot) => `M${Array.from({ length: 5 }, (_, k) => {
      const a = rot + (k / 5) * Math.PI * 2 - Math.PI / 2;
      return `${(x + Math.cos(a) * rad).toFixed(2)} ${(y + Math.sin(a) * rad).toFixed(2)}`;
    }).join(' L')} Z`;
    return (
      <G>
        <Circle cx={cx} cy={cy} r={r * 2.4} fill={`url(#${id}-moonGlow)`} />
        <G clipPath={`url(#${id}-moonClip)`}>
          <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}-moon)`} />
          {/* Paneles del balón, como cráteres suaves */}
          <Path d={patch(cx + 2.4, cy - 0.6, 2.4, 0.2)} fill="#94a3b8" />
          <Path d={patch(cx + 6.6, cy - 5.6, 2, 0.7)} fill="#94a3b8" />
          <Path d={patch(cx + 7.2, cy + 4.6, 2, -0.4)} fill="#94a3b8" />
          <Path d={patch(cx + 0.6, cy + 6.8, 2, 0.1)} fill="#94a3b8" />
          <Path d={patch(cx - 1.4, cy - 7, 2, 0.5)} fill="#94a3b8" />
          {/* La sombra que la convierte en creciente */}
          <Circle cx={cx - 5.2} cy={cy - 2.6} r={r * 0.94} fill="#0b1220" opacity={0.93} />
        </G>
        {/* Portería en silueta con su red */}
        <G stroke="#cbd5e1" strokeLinecap="round" fill="none">
          <Path d={`M80 ${g} L80 265 L95 265 L95 ${g}`} strokeWidth={0.9} />
          <Path d={`M80 265 L83 263 L98 263 L95 265 M98 263 L98 ${g - 2} L95 ${g}`} strokeWidth={0.5} opacity={0.7} />
          <Path d={`M83.75 265 L83.75 ${g} M87.5 265 L87.5 ${g} M91.25 265 L91.25 ${g} M80 268 L95 268 M80 271 L95 271`} strokeWidth={0.25} opacity={0.4} />
        </G>
        {/* Balón junto a la portería y el suelo */}
        <Circle cx={113} cy={g - 2.2} r={2.2} fill="#ffffff" stroke="#020409" strokeWidth={0.45} />
        <Path d={`M112.2 ${g - 2.9} L113.8 ${g - 2.9} L114.2 ${g - 1.8} L113 ${g - 1.1} L111.8 ${g - 1.8} Z`} fill="#020409" />
        <Path d={`M74 ${g + 0.4} L126 ${g + 0.4}`} stroke="#94a3b8" strokeWidth={0.6} opacity={0.6} />
        {[[86, 252, 1.4], [122, 254, 1.2], [92, 258.6, 0.8], [117, 264, 0.9], [78, 259, 0.9]].map(([x, y, rr]) => <Path key={x} d={star4(x, y, rr)} fill="#f8fafc" />)}
      </G>
    );
  },
};

// Semana del calor: amarillo de sol de mediodía; en la punta, el balón
// sudando bajo ondas de calor junto a un termómetro que marca 40 grados.
const semanaCalor = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="heat" id={`${id}-heat`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff7a1a" stopOpacity="0.55" />
      <Stop offset="1" stopColor="#ff7a1a" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="glass" id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#e5e7eb" />
      <Stop offset="0.5" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#cbd5e1" />
    </LinearGradient>,
  ],
  over: (id) => {
    const g = 274;
    const bx = 97; const by = g - 6.4; const r = 6.4;
    const tx = 115.5;
    return (
      <G>
        <Ellipse cx={100} cy={264} rx={28} ry={15} fill={`url(#${id}-heat)`} />
        {/* Ondas de calor subiendo */}
        {[-4.6, 0, 4.6].map((dx) => (
          <Path key={dx} d={`M${bx + dx} ${by - r - 1.6} c -1.4 -1.2 1.4 -2.4 0 -3.6 c -1.4 -1.2 1.4 -2.4 0 -3.6`} stroke="#fff3c4" strokeWidth={0.7} fill="none" strokeLinecap="round" opacity={0.85} />
        ))}
        {/* Balón */}
        <Circle cx={bx} cy={by} r={r} fill="#ffffff" stroke="#1a0d02" strokeWidth={0.6} />
        <Path d={`M${bx - 2} ${by - 1.8} L${bx + 2} ${by - 1.8} L${bx + 3} ${by + 1.2} L${bx} ${by + 3.2} L${bx - 3} ${by + 1.2} Z`} fill="#1a0d02" />
        <Path d={`M${bx - 2} ${by - 1.8} L${bx - 3.2} ${by - 5.2} M${bx + 2} ${by - 1.8} L${bx + 3.2} ${by - 5.2} M${bx + 3} ${by + 1.2} L${bx + 6.2} ${by + 1.8} M${bx - 3} ${by + 1.2} L${bx - 6.2} ${by + 1.8} M${bx} ${by + 3.2} L${bx} ${by + 6.3}`} stroke="#1a0d02" strokeWidth={0.5} />
        {/* Gotas de sudor */}
        {[[bx - r - 1.4, by - 2.6, 1], [bx + r + 0.8, by - 4.2, 0.85], [bx - r + 0.2, by + 3.4, 0.7]].map(([x, y, k]) => (
          <Path key={x} d={`M${x} ${y - 2 * k} Q ${x + 1.3 * k} ${y - 0.2 * k} ${x} ${y + 0.9 * k} Q ${x - 1.3 * k} ${y - 0.2 * k} ${x} ${y - 2 * k} Z`} fill="#7dd3fc" stroke="#e0f2fe" strokeWidth={0.25} />
        ))}
        {/* Termómetro a tope */}
        <Path d={`M${tx - 1.7} ${g - 4.4} L${tx - 1.7} 252.4 Q ${tx - 1.7} 250.6 ${tx} 250.6 Q ${tx + 1.7} 250.6 ${tx + 1.7} 252.4 L${tx + 1.7} ${g - 4.4} Z`} fill={`url(#${id}-glass)`} stroke="#7c2d12" strokeWidth={0.35} />
        <Circle cx={tx} cy={g - 3} r={3} fill="#dc2626" stroke="#7c2d12" strokeWidth={0.35} />
        <Path d={`M${tx - 0.75} ${g - 4} L${tx - 0.75} 252.2 L${tx + 0.75} 252.2 L${tx + 0.75} ${g - 4} Z`} fill="#dc2626" />
        {[255, 258.5, 262, 265.5].map((y) => <Path key={y} d={`M${tx + 1.7} ${y} L${tx + 3} ${y}`} stroke="#7c2d12" strokeWidth={0.35} />)}
        <SvgText x={tx + 3.4} y={254.2} fontWeight="900" fontSize={3.6} fill="#fff3c4">40°</SvgText>
        <Path d={`M76 ${g + 0.4} L124 ${g + 0.4}`} stroke="#fff3c4" strokeWidth={0.6} opacity={0.6} />
      </G>
    );
  },
};

// San Juan: la noche de las hogueras. Cielo oscuro con estrellas, brasas que
// flotan y el resplandor del fuego desde abajo; en la punta, la hoguera con el
// balón saltándola, como se salta la noche de San Juan.
const SJ_EMBERS = Array.from({ length: 16 }, (_, i) => ({ x: 22 + ((i * 53.7) % 156), y: 120 + ((i * 37.3) % 120), r: 0.6 + (i % 3) * 0.35 }));
const SJ_STARS = [[30, 36], [62, 22], [150, 30], [176, 52], [118, 18], [44, 70], [168, 92]];
const bonfireFlame = (x, base, w, h, lean = 0) => `M${x - w} ${base} C ${x - w * 1.1} ${base - h * 0.45} ${x - w * 0.2 + lean} ${base - h * 0.6} ${x + lean} ${base - h} C ${x + w * 0.35 + lean} ${base - h * 0.62} ${x + w * 1.1} ${base - h * 0.45} ${x + w} ${base} Z`;

const sanJuan = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff7a1a" stopOpacity="0.6" />
      <Stop offset="0.6" stopColor="#ff5a00" stopOpacity="0.15" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="fireOut" id={`${id}-fireOut`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#e3340b" />
      <Stop offset="1" stopColor="#ff8a1f" />
    </LinearGradient>,
    <LinearGradient key="fireIn" id={`${id}-fireIn`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ffb020" />
      <Stop offset="1" stopColor="#fff2b3" />
    </LinearGradient>,
  ],
  back: (id) => (
    <G>
      <Ellipse cx={100} cy={300} rx={150} ry={130} fill={`url(#${id}-glow)`} />
      {SJ_STARS.map(([x, y]) => <Path key={`${x}-${y}`} d={star4(x, y, 1.3)} fill="#ffe0b0" opacity={0.7} />)}
      {SJ_EMBERS.map((e) => <Circle key={`${e.x}-${e.y}`} cx={e.x} cy={e.y} r={e.r} fill="#ffb347" opacity={0.55} />)}
    </G>
  ),
  over: (id) => {
    const g = 274; const fx = 99;
    return (
      <G>
        <Ellipse cx={fx} cy={265} rx={22} ry={13} fill={`url(#${id}-glow)`} />
        {/* Trayectoria del balón saltando la hoguera */}
        <Path d={`M79 ${g - 3} Q 95 243.6 115 255.4`} stroke="#ffe0b0" strokeWidth={0.6} strokeDasharray="1.4 1.6" fill="none" opacity={0.75} />
        {/* Leños cruzados */}
        <G>
          <Path d={`M${fx - 11} ${g - 1.2} L${fx + 9} ${g - 5.4}`} stroke="#8a4a22" strokeWidth={3} strokeLinecap="round" />
          <Path d={`M${fx - 9} ${g - 5.4} L${fx + 11} ${g - 1.2}`} stroke="#a65a2c" strokeWidth={3} strokeLinecap="round" />
          <Circle cx={fx + 11} cy={g - 1.2} r={1.1} fill="#c98a52" />
          <Circle cx={fx - 11} cy={g - 1.2} r={1.1} fill="#c98a52" />
        </G>
        {/* Llamas: capa exterior, media e interior */}
        <Path d={bonfireFlame(fx - 5.4, g - 3.6, 4.4, 12, -1.2)} fill={`url(#${id}-fireOut)`} />
        <Path d={bonfireFlame(fx + 5.6, g - 3.6, 4.2, 11, 1.4)} fill={`url(#${id}-fireOut)`} />
        <Path d={bonfireFlame(fx, g - 3.4, 6.4, 17.4, 0.4)} fill={`url(#${id}-fireOut)`} />
        <Path d={bonfireFlame(fx, g - 3.4, 4.2, 12, 0.2)} fill={`url(#${id}-fireIn)`} />
        <Path d={bonfireFlame(fx + 0.2, g - 3.6, 2, 6.4)} fill="#fffbe6" />
        {[[fx - 6, 256, 0.6], [fx + 7, 254.6, 0.5], [fx + 2.4, 252, 0.45], [fx - 2.6, 250.6, 0.4]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#ffd27a" />)}
        {/* El balón, en pleno salto */}
        <Circle cx={116.2} cy={256.2} r={2.6} fill="#ffffff" stroke="#160202" strokeWidth={0.5} />
        <Path d="M115.3 255.4 L117.1 255.4 L117.5 256.6 L116.2 257.4 L114.9 256.6 Z" fill="#160202" />
        <Path d={`M74 ${g + 0.4} L126 ${g + 0.4}`} stroke="#fdba74" strokeWidth={0.6} opacity={0.6} />
      </G>
    );
  },
};

// Mundial femenino (Brasil 2027): verde y amarillo de la sede. En la punta, un
// balón-mundo con meridianos sobre una bufanda de aficionada a rayas.
const mundialFemenino = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="globe" id={`${id}-globe`} cx="38%" cy="32%" r="72%">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#cfe3f5" />
    </RadialGradient>,
    <RadialGradient key="glow" id={`${id}-glow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fde047" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#fde047" stopOpacity="0" />
    </RadialGradient>,
    <ClipPath key="gclip" id={`${id}-gclip`}><Circle cx={100} cy={258.6} r={8.2} /></ClipPath>,
  ],
  over: (id) => {
    const cx = 100; const cy = 258.6; const r = 8.2;
    // Bufanda: franja curva bajo el balón con rayas verdes y amarillas
    const top = (x) => 266.2 + ((x - 100) / 24) ** 2 * 3.4;
    const seg = 8;
    const stripes = Array.from({ length: seg }, (_, i) => {
      const x0 = 76 + i * 6; const x1 = x0 + 6;
      return <Path key={i} d={`M${x0} ${top(x0).toFixed(2)} L${x1} ${top(x1).toFixed(2)} L${x1} ${(top(x1) + 4).toFixed(2)} L${x0} ${(top(x0) + 4).toFixed(2)} Z`} fill={i % 2 ? '#facc15' : '#16a34a'} />;
    });
    const fringe = (x, y) => [0, 1.1, 2.2, 3.3].map((k) => <Path key={k} d={`M${x + k} ${y} L${x + k} ${y + 2.2}`} stroke="#facc15" strokeWidth={0.5} strokeLinecap="round" />);
    return (
      <G>
        <Ellipse cx={100} cy={262} rx={30} ry={16} fill={`url(#${id}-glow)`} />
        {/* Balón-mundo */}
        <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}-globe)`} />
        <G clipPath={`url(#${id}-gclip)`} stroke="#1d4ed8" strokeWidth={0.45} fill="none" opacity={0.75}>
          <Ellipse cx={cx} cy={cy} rx={r * 0.38} ry={r} />
          <Ellipse cx={cx} cy={cy} rx={r * 0.78} ry={r} />
          <Path d={`M${cx} ${cy - r} L${cx} ${cy + r}`} />
          <Path d={`M${cx - r} ${cy} L${cx + r} ${cy}`} />
          <Path d={`M${cx - r} ${cy - r * 0.5} Q ${cx} ${cy - r * 0.62} ${cx + r} ${cy - r * 0.5} M${cx - r} ${cy + r * 0.5} Q ${cx} ${cy + r * 0.38} ${cx + r} ${cy + r * 0.5}`} />
        </G>
        <Path d={`M${cx - 1.9} ${cy - 1.6} L${cx + 1.9} ${cy - 1.6} L${cx + 2.8} ${cy + 1.1} L${cx} ${cy + 3} L${cx - 2.8} ${cy + 1.1} Z`} fill="#15803d" />
        <Circle cx={cx} cy={cy} r={r} fill="none" stroke="#0a3d1d" strokeWidth={0.5} />
        <Ellipse cx={cx - 3} cy={cy - 4} rx={2.2} ry={1.2} fill="#ffffff" opacity={0.8} />
        {/* Bufanda con flecos */}
        {stripes}
        <Path d={`M76 ${top(76).toFixed(2)} ${Array.from({ length: 17 }, (_, k) => { const x = 76 + k * 3; return `L${x} ${top(x).toFixed(2)}`; }).join(' ')}`} stroke="#0a3d1d" strokeWidth={0.3} fill="none" opacity={0.5} />
        {fringe(76.2, top(76) + 4)}
        {fringe(120.4, top(124) + 4)}
        {[[82, 251, 1.5], [118, 250.5, 1.3], [124, 259, 1]].map(([x, y, rr]) => <Path key={x} d={star4(x, y, rr)} fill="#fef9c3" />)}
      </G>
    );
  },
};

// Verano · piscina: agua turquesa. En la punta, la piscina con su escalerilla,
// un flotador a rayas y el balón flotando medio hundido.
const piscina = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="water" id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#67e8f9" stopOpacity="0.95" />
      <Stop offset="1" stopColor="#0e7490" stopOpacity="0.9" />
    </LinearGradient>,
    <ClipPath key="ballTop" id={`${id}-ballTop`}><Rect x={90} y={250} width={20} height={11.2} /></ClipPath>,
    <ClipPath key="ringTop" id={`${id}-ringTop`}><Rect x={70} y={250} width={30} height={12.4} /></ClipPath>,
  ],
  over: (id) => {
    const w = 262; // nivel del agua
    const surf = `M78 ${w} Q 81 ${w - 1.2} 84 ${w} T 90 ${w} T 96 ${w} T 102 ${w} T 108 ${w} T 114 ${w} T 120 ${w} T 123 ${w - 0.6}`;
    const bx = 101; const by = 259.2; const r = 5;
    const rx = 87.4; const ry = 261.6;
    const ringSeg = Array.from({ length: 8 }, (_, i) => {
      const a0 = (i / 8) * Math.PI * 2; const a1 = ((i + 1) / 8) * Math.PI * 2;
      const pt = (a, R) => `${(rx + R * Math.cos(a)).toFixed(2)} ${(ry + R * 0.42 * Math.sin(a)).toFixed(2)}`;
      return <Path key={i} d={`M${pt(a0, 7)} L${pt(a1, 7)} L${pt(a1, 3.4)} L${pt(a0, 3.4)} Z`} fill={i % 2 ? '#ffffff' : '#ff5a00'} />;
    });
    return (
      <G>
        {/* Agua y reflejos bajo la superficie */}
        <Path d={`${surf} L119 272 Q 101 282 82 272 Z`} fill={`url(#${id}-water)`} />
        {[[86, 267, 6], [98, 272, 8], [108, 267.4, 5]].map(([x, y, l]) => (
          <Path key={x} d={`M${x} ${y} q ${l / 4} -1.2 ${l / 2} 0 t ${l / 2} 0`} stroke="#ecfeff" strokeWidth={0.5} fill="none" opacity={0.7} />
        ))}
        {/* Flotador */}
        <G clipPath={`url(#${id}-ringTop)`}>{ringSeg}</G>
        <Ellipse cx={rx} cy={ry} rx={7} ry={2.94} fill="none" stroke="#7c2d12" strokeWidth={0.35} />
        {/* Balón medio hundido */}
        <G clipPath={`url(#${id}-ballTop)`}>
          <Circle cx={bx} cy={by} r={r} fill="#ffffff" stroke="#021a21" strokeWidth={0.5} />
          <Path d={`M${bx - 1.7} ${by - 1.5} L${bx + 1.7} ${by - 1.5} L${bx + 2.6} ${by + 1} L${bx} ${by + 2.7} L${bx - 2.6} ${by + 1} Z`} fill="#021a21" />
          <Path d={`M${bx - 1.7} ${by - 1.5} L${bx - 2.7} ${by - 4.5} M${bx + 1.7} ${by - 1.5} L${bx + 2.7} ${by - 4.5} M${bx + 2.6} ${by + 1} L${bx + 5.4} ${by + 1.5} M${bx - 2.6} ${by + 1} L${bx - 5.4} ${by + 1.5}`} stroke="#021a21" strokeWidth={0.45} />
        </G>
        <Path d={`M${bx - r} ${w + 0.6} q 1.5 -0.9 3 0 M${bx + r - 3} ${w + 0.6} q 1.5 -0.9 3 0`} stroke="#ecfeff" strokeWidth={0.45} fill="none" />
        <Path d={surf} stroke="#ecfeff" strokeWidth={0.7} fill="none" />
        {/* Escalerilla */}
        {[113, 117.6].map((x) => (
          <Path key={x} d={`M${x} 271 L${x} ${w - 8.4} Q ${x} ${w - 13} ${x - 3.4} ${w - 13} Q ${x - 6.4} ${w - 13} ${x - 6.4} ${w - 9.6}`} stroke="#e2e8f0" strokeWidth={0.9} fill="none" strokeLinecap="round" />
        ))}
        {[265.4, 269].map((y) => <Path key={y} d={`M113 ${y} L117.6 ${y}`} stroke="#cbd5e1" strokeWidth={0.7} opacity={0.8} />)}
        {[[80, 253, 1.3], [124, 252, 1.1], [92, 250, 0.9]].map(([x, y, rr]) => <Path key={x} d={star4(x, y, rr)} fill="#ffffff" />)}
      </G>
    );
  },
};

// Verano · chiringuito (Valladolid): tarde de verano en ámbar. En la punta, el
// sol poniéndose detrás de un chiringuito con tejado de paja, una palmera que
// se inclina sobre él, un cóctel con sombrillita en la barra y el balón en la
// arena.
// Hoja de palmera: de (x, y) a (x+dx, y+dy), arqueada `bend` hacia arriba y
// con anchura según su largo.
const palmLeaf = (x, y, dx, dy, bend) => {
  const len = Math.hypot(dx, dy); const nx = (-dy / len) * len * 0.2; const ny = (dx / len) * len * 0.2;
  const s = Math.sign(dx) || 1; const mx = x + dx * 0.5; const my = y + dy * 0.5 - bend;
  return `M${x} ${y} Q ${mx - nx * s} ${my - ny * s} ${x + dx} ${y + dy} Q ${mx + nx * s * 0.3} ${my + ny * s * 0.3 + 1} ${x} ${y} Z`;
};
const chiringuito = {
  hideEmblem: true,
  footerTop: 226,
  footerRibbon: true,
  defs: (id) => [
    <RadialGradient key="sunGlow" id={`${id}-sunGlow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd27a" stopOpacity="0.7" />
      <Stop offset="1" stopColor="#ff8a1f" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="sun" id={`${id}-sun`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff1b8" />
      <Stop offset="1" stopColor="#ff9a2e" />
    </LinearGradient>,
    <LinearGradient key="sand" id={`${id}-sand`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#f6cf86" />
      <Stop offset="1" stopColor="#c98a3c" />
    </LinearGradient>,
    <LinearGradient key="thatch" id={`${id}-thatch`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#e9b562" />
      <Stop offset="1" stopColor="#a8682a" />
    </LinearGradient>,
    <ClipPath key="sunCut" id={`${id}-sunCut`}><Rect x={70} y={230} width={60} height={36.6} /></ClipPath>,
  ],
  over: (id) => {
    const g = 271.6; // arena
    const hx = 102; // centro del chiringuito
    const roofTop = 251.2; const eave = 257.6; const bar = 265.2;
    const fringe = Array.from({ length: 9 }, (_, i) => {
      const x = hx - 13 + i * 3.25;
      return <Path key={x} d={`M${x} ${eave} L${x + 1.6} ${eave + 2.2} L${x + 3.25} ${eave}`} fill="#a8682a" />;
    });
    const px = 84.6; const ptop = { x: 81.6, y: 254.4 }; // palmera
    return (
      <G>
        {/* Sol poniéndose detrás, con rayas de atardecer */}
        <Ellipse cx={101} cy={262} rx={30} ry={18} fill={`url(#${id}-sunGlow)`} />
        <G clipPath={`url(#${id}-sunCut)`}>
          <Circle cx={101} cy={264} r={14.4} fill={`url(#${id}-sun)`} />
          {[258.4, 261.6, 264.4].map((y, i) => { const hw = Math.sqrt(14.4 ** 2 - (y - 264) ** 2); return <Rect key={y} x={101 - hw} y={y} width={hw * 2} height={0.9 + i * 0.35} fill="#d97706" opacity={0.55} />; })}
        </G>
        {/* Arena */}
        <Path d={`M76 ${g} Q 100 ${g - 2.6} 125 ${g} L121 279 Q 100 285 80 279 Z`} fill={`url(#${id}-sand)`} />
        {/* Chiringuito: postes, barra y tejado de paja */}
        {[hx - 10.4, hx + 10.4].map((x) => <Rect key={x} x={x - 0.7} y={eave} width={1.4} height={bar - eave} fill="#6b3a03" />)}
        <Path d={`M${hx - 12} ${bar} L${hx + 12} ${bar} L${hx + 11} ${g - 0.4} L${hx - 11} ${g - 0.4} Z`} fill="#8a4f1c" stroke="#4a2608" strokeWidth={0.35} />
        {[0, 1, 2, 3].map((i) => <Path key={i} d={`M${hx - 11.6 + i * 0.2} ${bar + 1.6 + i * 1.6} L${hx + 11.6 - i * 0.2} ${bar + 1.6 + i * 1.6}`} stroke="#6b3a03" strokeWidth={0.35} />)}
        <Rect x={hx - 12.8} y={bar - 0.9} width={25.6} height={1.3} rx={0.4} fill="#c98a52" />
        <Path d={`M${hx - 15} ${eave} L${hx} ${roofTop} L${hx + 15} ${eave} Z`} fill={`url(#${id}-thatch)`} stroke="#7a4512" strokeWidth={0.35} />
        {[-8, -4, 0, 4, 8].map((dx) => <Path key={dx} d={`M${hx + dx * 0.25} ${roofTop + 1.4} L${hx + dx * 1.45} ${eave - 0.4}`} stroke="#8a5420" strokeWidth={0.3} opacity={0.8} />)}
        {fringe}
        {/* Cóctel con sombrillita y pajita */}
        <Path d={`M${hx + 3.4} ${bar - 5.4} L${hx + 7.6} ${bar - 5.4} L${hx + 5.5} ${bar - 2.6} Z`} fill="#ff7a59" stroke="#fff4cc" strokeWidth={0.25} />
        <Path d={`M${hx + 5.5} ${bar - 2.6} L${hx + 5.5} ${bar - 1} M${hx + 4.4} ${bar - 0.95} L${hx + 6.6} ${bar - 0.95}`} stroke="#fff4cc" strokeWidth={0.35} />
        <Path d={`M${hx + 6.6} ${bar - 5.2} L${hx + 8.2} ${bar - 8.2}`} stroke="#ffffff" strokeWidth={0.35} />
        <Path d={`M${hx + 3.2} ${bar - 7.4} Q ${hx + 4.6} ${bar - 9.6} ${hx + 6} ${bar - 7.4} Z`} fill="#22d3ee" />
        <Path d={`M${hx + 4.6} ${bar - 7.5} L${hx + 4.6} ${bar - 5.4}`} stroke="#fff4cc" strokeWidth={0.25} />
        {/* Palmera inclinada sobre el chiringuito */}
        <Path d={`M${px - 1.3} ${g} Q ${px + 1.4} 260 ${ptop.x - 0.4} ${ptop.y + 0.4} L${ptop.x + 0.9} ${ptop.y + 0.6} Q ${px + 2.8} 260 ${px + 1.3} ${g} Z`} fill="#7a4512" />
        {[257.4, 261, 264.6, 268.2].map((y) => <Path key={y} d={`M${px - 1 + (272 - y) * 0.03} ${y} l 2.2 -0.5`} stroke="#4a2608" strokeWidth={0.3} />)}
        {[[-10.4, 5.6, 3.2], [-9.6, -1.4, -2.6], [-3.6, -5.4, -1.6], [10.6, 5, 3.2], [9.4, -1.6, -2.6], [3.8, -5.6, -1.6], [0.4, 6.4, 1.6]].map(([dx, dy, b]) => (
          <Path key={`${dx}${dy}`} d={palmLeaf(ptop.x, ptop.y, dx, dy, b)} fill="#3f7d20" stroke="#22501a" strokeWidth={0.25} />
        ))}
        <Circle cx={ptop.x + 0.6} cy={ptop.y + 1.2} r={0.9} fill="#6b3a03" />
        <Circle cx={ptop.x - 0.7} cy={ptop.y + 1.4} r={0.8} fill="#5c3010" />
        {/* Balón en la arena */}
        <Circle cx={114.2} cy={g - 2.6} r={2.5} fill="#ffffff" stroke="#1c0f01" strokeWidth={0.45} />
        <Path d={`M113.4 ${g - 3.4} L115 ${g - 3.4} L115.5 ${g - 2.2} L114.2 ${g - 1.3} L112.9 ${g - 2.2} Z`} fill="#1c0f01" />
        {[[122.4, 254, 1.1], [117.6, 250.8, 0.8]].map(([x, y, rr]) => <Path key={x} d={star4(x, y, rr)} fill="#fff4cc" />)}
      </G>
    );
  },
};

// Founders (edición especial): negro mate con foil holográfico que brilla en
// diagonal, guilloché de billete detrás y, en la punta, un sello de lacre
// naranja con el número de fundador (orden de su primer partido).
const HOLO = ['#ff5a00', '#ff8fd0', '#8fe3ff', '#ffd56b'];
// Logo de EasyFutbol de fondo: la silueta blanca hace de máscara y por dentro
// pasa un brillo holográfico; detrás, un halo naranja que respira.
export const LOGO_WHITE = require('../../../assets/wrapped/logo-white.png');
const LOGO = { x: 12, y: 68, w: 176, h: 176 * (544 / 868) };
const LOGO_C = { x: LOGO.x + LOGO.w * 0.48, y: LOGO.y + LOGO.h * 0.55 };
const FOUNDER_TIERS = { bronze: 'BRONCE', silver: 'PLATA', gold: 'ORO', elite: 'ÉLITE' };
// Brasas que suben de la punta y se apagan: [x, fase, tamaño, deriva, color]
const FOUNDER_EMBERS = Array.from({ length: 16 }, (_, i) => {
  const r = (k) => ((Math.sin((i + 1) * 12.9898 * k) * 43758.5453) % 1 + 1) % 1;
  return [22 + r(1) * 156, r(2), 0.7 + r(3) * 1.3, (r(4) - 0.5) * 22, ['#ff8a3d', '#ffd56b', '#ff5a00', '#ffd9b8'][i % 4]];
});
/**
 * Valor que recorre un ciclo desfasado: keyframes [[progreso 0–1, valor]] y la
 * pieza empieza en `phase` del reloj (vuelve a empezar al llegar al final).
 */
export function cycled(clock, phase, keyframes) {
  const at = (p) => {
    for (let k = 1; k < keyframes.length; k += 1) {
      const [p0, v0] = keyframes[k - 1]; const [p1, v1] = keyframes[k];
      if (p <= p1) return v0 + ((p - p0) / (p1 - p0 || 1)) * (v1 - v0);
    }
    return keyframes[keyframes.length - 1][1];
  };
  const points = new Map([[0, at(phase)], [1, at(phase)]]);
  for (const [p, v] of keyframes) points.set(((p - phase) % 1 + 1) % 1, v);
  const cut = 1 - phase; // aquí la pieza vuelve al principio
  if (cut > 0 && cut < 1) { points.set(cut, at(1)); points.set(Math.min(cut + 0.0001, 1), at(0)); }
  const sorted = [...points.entries()].sort((x, y) => x[0] - y[0]);
  return clock.interpolate({ inputRange: sorted.map(([t]) => t), outputRange: sorted.map(([, v]) => v) });
}
const SEAL = { cx: 100, cy: 263, r: 13 };
const FOIL_BANDS = Array.from({ length: 9 }, (_, i) => [`M${i * 30 - 110} 300 L${i * 30 + 60} 0 L${i * 30 + 72} 0 L${i * 30 - 98} 300 Z`, HOLO[i % HOLO.length]]);
const EMBER_FROM = 240;
const EMBER_TO = 40;
const sealPath = (() => {
  const n = 22;
  return `${Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? SEAL.r * 0.9 : SEAL.r;
    return `${i ? 'L' : 'M'}${(SEAL.cx + r * Math.cos(a)).toFixed(2)} ${(SEAL.cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ')} Z`;
})();
function FounderSeal({ id, card }) {
  const no = card?.founder_no ? String(card.founder_no) : null;
  return (
    <G>
      <Path d={sealPath} fill={`url(#${id}-seal)`} stroke="#6b2200" strokeWidth={0.4} />
      <Circle cx={SEAL.cx} cy={SEAL.cy} r={SEAL.r * 0.72} fill="none" stroke="#ffd9b8" strokeWidth={0.45} opacity={0.75} />
      {no ? (
        <G>
          <SvgText x={SEAL.cx} y={SEAL.cy - 3.6} textAnchor="middle" fontSize={3.8} fontWeight="800" letterSpacing={0.4} fill="#ffe7d2">Nº</SvgText>
          <SvgText x={SEAL.cx} y={SEAL.cy + 5.2} textAnchor="middle" fontSize={no.length > 2 ? 8.4 : 10.5} fontWeight="900" fill="#ffffff" stroke="#7a2700" strokeWidth={0.25}>{no}</SvgText>
        </G>
      ) : (
        <SvgText x={SEAL.cx} y={SEAL.cy + 4.2} textAnchor="middle" fontSize={12} fontWeight="900" fill="#ffffff">F</SvgText>
      )}
    </G>
  );
}

// Capa de la carta entera (viewBox de la carta) que no se redibuja: la mueve
// el reloj nativo con opacidad/escala.
const Layer = ({ u, children }) => (
  <Svg width={200 * u} height={290 * u} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>{children}</Svg>
);

// Brillo circular que respira (escala nativa): radio r en unidades de carta.
function Glow({ u, clock, cx, cy, r, color, peak, min, gid }) {
  const size = r * 2 * u;
  return (
    <Animated.View style={{ position: 'absolute', left: (cx - r) * u, top: (cy - r) * u, width: size, height: size, transform: [{ scale: pulse(clock, min, 1, 2) }] }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={gid} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={peak} />
            <Stop offset="0.6" stopColor={color} stopOpacity={peak * 0.27} />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={50} fill={`url(#${gid})`} />
      </Svg>
    </Animated.View>
  );
}

const founders = {
  hideEmblem: true,
  yearInArt: true, // "EST · 2026" arriba
  footerTop: 229,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="seal" id={`${id}-seal`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ff9a4d" />
      <Stop offset="0.55" stopColor="#ff5a00" />
      <Stop offset="1" stopColor="#a33200" />
    </LinearGradient>,
    <RadialGradient key="sealglow" id={`${id}-sealglow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff5a00" stopOpacity="0.55" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="holo" id={`${id}-holo`} x1="0" y1="0" x2="1" y2="1">
      {HOLO.map((c, i) => <Stop key={c} offset={i / (HOLO.length - 1)} stopColor={c} />)}
    </LinearGradient>,
    <Mask key="logomask" id={`${id}-logomask`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="290">
      <SvgImage href={LOGO_WHITE} x={LOGO.x} y={LOGO.y} width={LOGO.w} height={LOGO.h} preserveAspectRatio="xMidYMid meet" />
    </Mask>,
    <LinearGradient key="logofill" id={`${id}-logofill`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ff8a3d" />
      <Stop offset="0.6" stopColor="#ff5a00" />
      <Stop offset="1" stopColor="#b33a00" />
    </LinearGradient>,
    <LinearGradient key="logoshine" id={`${id}-logoshine`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
      <Stop offset="0.35" stopColor="#ffd9b8" stopOpacity="0.7" />
      <Stop offset="0.5" stopColor="#ffffff" stopOpacity="1" />
      <Stop offset="0.65" stopColor="#8fe3ff" stopOpacity="0.7" />
      <Stop offset="1" stopColor="#ff8fd0" stopOpacity="0" />
    </LinearGradient>,
    <Mask key="rimmask" id={`${id}-rimmask`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="290">
      <Path d={SHIELD} fill="#ffffff" />
      <Path d={INNER} fill="#000000" />
    </Mask>,
    <LinearGradient key="rimshine" id={`${id}-rimshine`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
      <Stop offset="0.3" stopColor="#ff8fd0" stopOpacity="0.9" />
      <Stop offset="0.5" stopColor="#ffffff" stopOpacity="1" />
      <Stop offset="0.7" stopColor="#8fe3ff" stopOpacity="0.9" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="logohalo" id={`${id}-logohalo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff5a00" stopOpacity="0.38" />
      <Stop offset="0.6" stopColor="#ff5a00" stopOpacity="0.1" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id, clock, card, live) => (
    <G>
      {/* Guilloché: anillos finos como en un billete */}
      <G opacity={0.16} fill="none" stroke="#ff8a3d" strokeWidth={0.35}>
        {Array.from({ length: 26 }, (_, i) => <Circle key={i} cx={100} cy={128} r={8 + i * 6.5} />)}
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return <Ellipse key={`e${i}`} cx={100 + 22 * Math.cos(a)} cy={128 + 22 * Math.sin(a)} rx={44} ry={44} strokeOpacity={0.5} />;
        })}
      </G>
      {/* Logo de fondo: halo que respira, silueta naranja y un brillo que la cruza
          (en movimiento van en capas nativas: ver founders.live y founders.shine) */}
      {live ? null : clock
        ? <AnimatedCircle cx={LOGO_C.x} cy={LOGO_C.y} r={pulse(clock, 62, 80, 2)} fill={`url(#${id}-logohalo)`} />
        : <Circle cx={LOGO_C.x} cy={LOGO_C.y} r={70} fill={`url(#${id}-logohalo)`} />}
      {live ? null : <G mask={`url(#${id}-logomask)`}>
        {clock
          ? <AnimatedRect x={0} y={0} width={200} height={290} fill={`url(#${id}-logofill)`} opacity={pulse(clock, 0.3, 0.5, 2)} />
          : <Rect x={0} y={0} width={200} height={290} fill={`url(#${id}-logofill)`} opacity={0.4} />}
        <G rotation={18} origin={`${LOGO_C.x}, ${LOGO_C.y}`}>
          {clock
            ? <AnimatedRect x={clock.interpolate({ inputRange: [0, 0.55, 1], outputRange: [-90, 230, 230] })} y={-40} width={70} height={370} fill={`url(#${id}-logoshine)`} opacity={0.85} />
            : <Rect x={70} y={-40} width={70} height={370} fill={`url(#${id}-logoshine)`} opacity={0.6} />}
        </G>
      </G>}
      {/* Foil holográfico: bandas diagonales que se encienden por turnos */}
      {live ? null : FOIL_BANDS.map(([d, color], i) => {
        return clock
          ? <AnimatedPath key={i} d={d} fill={color} opacity={twinkle(clock, (i * 0.11) % 0.9, 0.03, 0.16, 0.3)} />
          : <Path key={i} d={d} fill={color} opacity={0.07} />;
      })}
      {/* EST · 2026 arriba en el centro */}
      <Path d="M76 24 L88 24 M112 24 L124 24" stroke="#ffb07a" strokeWidth={0.5} opacity={0.8} />
      <SvgText x={100} y={26} textAnchor="middle" fontSize={6.4} fontWeight="800" letterSpacing={1.4} fill="#ffb07a">EST · 2026</SvgText>
      <Path d={star4(100, 15.5, 2.6, 0.2)} fill="#ffd9b8" />
    </G>
  ),
  over: (id, clock, card, live) => {
    if (live) return null; // brasas, sello y estrellas van en founders.live
    return (
      <G>
        {/* Brasas que suben y se apagan */}
        {clock ? FOUNDER_EMBERS.map(([x, phase, r, drift, color], i) => (
          <AnimatedCircle key={`em${i}`} r={r} fill={color}
            cx={cycled(clock, phase, [[0, x], [1, x + drift]])}
            cy={cycled(clock, phase, [[0, EMBER_FROM], [1, EMBER_TO]])}
            opacity={cycled(clock, phase, [[0, 0], [0.15, 0.95], [0.7, 0.6], [1, 0]])} />
        )) : FOUNDER_EMBERS.slice(0, 8).map(([x, phase, r, , color], i) => (
          <Circle key={`em${i}`} cx={x} cy={250 - phase * 200} r={r} fill={color} opacity={0.5} />
        ))}
        {clock
          ? <AnimatedCircle cx={SEAL.cx} cy={SEAL.cy} r={pulse(clock, 18, 23, 2)} fill={`url(#${id}-sealglow)`} />
          : <Circle cx={SEAL.cx} cy={SEAL.cy} r={20} fill={`url(#${id}-sealglow)`} />}
        <FounderSeal id={id} card={card} />
        {[[78, 262, 0.15], [122, 262, 0.55]].map(([x, y, phase], i) => (
          clock
            ? <AnimatedPath key={i} d={star4(x, y, 3.2, 0.18)} fill={HOLO[i + 1]} opacity={twinkle(clock, phase, 0.2, 1, 0.3)} />
            : <Path key={i} d={star4(x, y, 2.8, 0.18)} fill={HOLO[i + 1]} opacity={0.8} />
        ))}
      </G>
    );
  },
  // Borde holográfico: una línea fina de foil por dentro del metal
  rim: (id, clock, card, live) => (
    <G>
      <Path d={INNER} fill="none" stroke={`url(#${id}-holo)`} strokeWidth={1.1} strokeOpacity={0.9} />
      {/* Destello holográfico que recorre el marco */}
      {clock && !live ? (
        <G mask={`url(#${id}-rimmask)`}>
          <G rotation={-30} origin="100, 145">
            <AnimatedRect x={cycled(clock, 0.35, [[0, -120], [0.45, 260], [1, 260]])} y={-80} width={60} height={450} fill={`url(#${id}-rimshine)`} />
          </G>
        </G>
      ) : null}
    </G>
  ),
  // En movimiento: todo lo que solo cambia de opacidad, escala o posición va en
  // vistas animadas por el reloj nativo, sin redibujar el SVG de la carta.
  live: ({ id, u, clock, card }) => {
    const lid = `${id}-live`;
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Glow u={u} clock={clock} cx={LOGO_C.x} cy={LOGO_C.y} r={80} color="#ff5a00" peak={0.38} min={0.775} gid={`${lid}-halo`} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: pulse(clock, 0.6, 1, 2) }]}>
          <Layer u={u}>
            <Defs>{founders.defs(lid)}<ClipPath id={`${lid}-clip`}><Path d={INNER} /></ClipPath></Defs>
            <G clipPath={`url(#${lid}-clip)`}>
              <G mask={`url(#${lid}-logomask)`}>
                <Rect x={0} y={0} width={200} height={290} fill={`url(#${lid}-logofill)`} opacity={0.5} />
              </G>
            </G>
          </Layer>
        </Animated.View>
        {[0, 1, 2].map((g) => (
          <Animated.View key={`foil${g}`} style={[StyleSheet.absoluteFill, { opacity: twinkle(clock, g * 0.3, 0.2, 1, 0.3) }]}>
            <Layer u={u}>
              <Defs><ClipPath id={`${lid}-fclip${g}`}><Path d={INNER} /></ClipPath></Defs>
              <G clipPath={`url(#${lid}-fclip${g})`}>
                {FOIL_BANDS.filter((_, i) => i % 3 === g).map(([d, color], i) => <Path key={i} d={d} fill={color} opacity={0.16} />)}
              </G>
            </Layer>
          </Animated.View>
        ))}
        {FOUNDER_EMBERS.map(([x, phase, r, drift, color], i) => (
          <Animated.View key={`em${i}`} style={{
            position: 'absolute', left: 0, top: 0, width: r * 2 * u, height: r * 2 * u, borderRadius: r * u, backgroundColor: color,
            opacity: cycled(clock, phase, [[0, 0], [0.15, 0.95], [0.7, 0.6], [1, 0]]),
            transform: [
              { translateX: cycled(clock, phase, [[0, (x - r) * u], [1, (x + drift - r) * u]]) },
              { translateY: cycled(clock, phase, [[0, (EMBER_FROM - r) * u], [1, (EMBER_TO - r) * u]]) },
            ],
          }} />
        ))}
        <Glow u={u} clock={clock} cx={SEAL.cx} cy={SEAL.cy} r={23} color="#ff5a00" peak={0.55} min={0.78} gid={`${lid}-sealglow2`} />
        <Layer u={u}>
          <Defs>{founders.defs(lid)}</Defs>
          <FounderSeal id={lid} card={card} />
        </Layer>
        {[[78, 262, 0.15], [122, 262, 0.55]].map(([x, y, phase], i) => (
          <Animated.View key={`st${i}`} style={{ position: 'absolute', left: (x - 4) * u, top: (y - 4) * u, opacity: twinkle(clock, phase, 0.2, 1, 0.3) }}>
            <Svg width={8 * u} height={8 * u} viewBox={`${x - 4} ${y - 4} 8 8`}><Path d={star4(x, y, 3.2, 0.18)} fill={HOLO[i + 1]} /></Svg>
          </Animated.View>
        ))}
      </View>
    );
  },
  // Lo único que sigue en SVG animado: los brillos que cruzan el logo y el marco
  // (van recortados por una máscara). Capa propia y ligera.
  // Brillos del logo y del marco, por el driver nativo (ver NativeSweep)
  shine: ({ u, clock }) => (
    <>
      <NativeSweep
        u={u} angle={18} origin={[LOGO_C.x, LOGO_C.y]} width={70} height={370} peak={0.85}
        center={clock.interpolate({ inputRange: [0, 0.55, 1], outputRange: [-90 + 35 - LOGO_C.x, 230 + 35 - LOGO_C.x, 230 + 35 - LOGO_C.x] })}
        content={<SvgImage href={LOGO_WHITE} x={LOGO.x} y={LOGO.y} width={LOGO.w} height={LOGO.h} preserveAspectRatio="xMidYMid meet" />}
      />
      <NativeSweep
        u={u} angle={-30} origin={[100, 145]} width={60} height={450} peak={0.95}
        center={cycled(clock, 0.35, [[0, -120 + 30 - 100], [0.45, 260 + 30 - 100], [1, 260 + 30 - 100]])}
        content={<Path d={`${SHIELD} ${INNER}`} fillRule="evenodd" fill="#ffffff" />}
      />
    </>
  ),
  subText: (card) => {
    const base = `${FOUNDER_TIERS[card.tier] || ''} · ${card.matches_played} PJ`;
    return card.founder_no && card.founders_total ? `${base} · Nº ${card.founder_no}/${card.founders_total}` : base;
  },
};

// --- Plus (edición especial: mientras seas Plus) ---------------------------------
// Mármol amatista y plata lila (antes negro y platino): mármol morado oscuro pulido con vetas blancas (nube tenue debajo y
// trazo nítido encima) y dos vetas de platino que se encienden por turnos, como si
// les corriera luz; las blancas respiran. Brillo satinado por franjas, ola de luz
// plateada por el monograma, bisel de oro que gira alrededor de la foto, marco con
// filete de platino que respira y medallón de mármol negro con "+" de platino. Media en
// blanco mármol, nombre/firma y estadísticas en platino (art.ink). Todo lo que se
// mueve va en capas nativas.
const plusAt = (x, y, a, t) => `M${x - t} ${y - a} L${x + t} ${y - a} L${x + t} ${y - t} L${x + a} ${y - t} L${x + a} ${y + t} L${x + t} ${y + t} L${x + t} ${y + a} L${x - t} ${y + a} L${x - t} ${y + t} L${x - a} ${y + t} L${x - a} ${y - t} L${x - t} ${y - t} Z`;
const PLUS_AVATAR = { cx: 133.5, cy: 78.5 };
// Monograma al tresbolillo: [x, y, "+"?, franja diagonal 0–5 para la ola de luz]
const PLUS_WAVES = 6;
const PLUS_CELLS = (() => {
  const out = [];
  for (let row = 0; row < 17; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      const x = col * 18 + (row % 2 ? 9 : 0) - 4; const y = row * 18 + 4;
      const band = Math.min(PLUS_WAVES - 1, Math.max(0, Math.floor(((x + y) / 490) * PLUS_WAVES)));
      out.push([x, y, (row + col) % 2 === 1, band]);
    }
  }
  return out;
})();
const plusCellsD = (cells, plus) => cells.filter(([, , p]) => p === plus).map(([x, y]) => (plus ? plusAt(x, y, 3, 0.9) : star4(x, y, 2.4, 0.2))).join(' ');
const PLUS_GRID = { plus: plusCellsD(PLUS_CELLS, true), stars: plusCellsD(PLUS_CELLS, false) };
const PLUS_WAVE_D = Array.from({ length: PLUS_WAVES }, (_, b) => {
  const cells = PLUS_CELLS.filter(([, , , band]) => band === b);
  return { plus: plusCellsD(cells, true), stars: plusCellsD(cells, false) };
});
// Brillo satinado: franjas diagonales en tres grupos que se encienden por turnos
const PLUS_FOIL = Array.from({ length: 10 }, (_, i) => [`M${i * 26 - 110} 300 L${i * 26 + 60} 0 L${i * 26 + 74} 0 L${i * 26 - 96} 300 Z`, null, i % 3]);
// Vetas del mármol: [trazo, grosor, opacidad]. Grises con ramas finas y dos de oro
const PLUS_VEINS = {
  gray: [
    ['M-10 34 C28 58 58 14 104 50 S168 104 214 82', 1.2, 0.5],
    ['M-10 132 C26 112 70 168 112 138 S176 104 214 150', 1, 0.45],
    ['M-10 236 C40 214 84 262 130 232 S182 206 214 248', 1.1, 0.48],
    ['M54 26 C66 64 34 96 70 136', 0.5, 0.4],
    ['M104 50 C116 70 108 96 126 112', 0.4, 0.35],
    ['M150 150 C134 182 166 214 140 256', 0.5, 0.4],
    ['M30 182 C52 196 46 214 72 226', 0.4, 0.35],
    ['M112 138 C120 150 112 166 124 178', 0.35, 0.3],
    ['M186 60 C176 84 196 100 184 124', 0.4, 0.32],
  ],
  gold: [
    // Por los bordes: no cruzan la media ni las estadísticas
    ['M44 0 C58 40 30 80 26 120 S10 200 18 236 S36 280 60 300', 0.9, 0.85],
    ['M168 0 C150 30 120 60 104 112 S150 150 182 176 S188 250 166 300', 0.7, 0.7],
  ],
};
// Bisel de reloj alrededor de la foto: anillo, 60 marcas (cada 5 más larga) y un "+" arriba
const PLUS_BEZEL = { r: 43.6, inner: 45.2, outer: 48 };
const PLUS_TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const r0 = major ? PLUS_BEZEL.inner - 0.4 : PLUS_BEZEL.inner + 0.8;
  const { cx, cy } = PLUS_AVATAR;
  return { i, major, d: `M${(cx + r0 * Math.cos(a)).toFixed(2)} ${(cy + r0 * Math.sin(a)).toFixed(2)} L${(cx + PLUS_BEZEL.outer * Math.cos(a)).toFixed(2)} ${(cy + PLUS_BEZEL.outer * Math.sin(a)).toFixed(2)}` };
}).filter((t) => t.i !== 0); // arriba va el "+"
const PLUS_TICKS_MAJOR = PLUS_TICKS.filter((t) => t.major).map((t) => t.d).join(' ');
const PLUS_TICKS_MINOR = PLUS_TICKS.filter((t) => !t.major).map((t) => t.d).join(' ');
const PLUS_MEDAL = { cx: 100, cy: 263, r: 11.5 };
const octagon = (cx, cy, r) => `M${Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
}).join(' L')} Z`;
// Gemas talladas a los lados del pie
const PLUS_GEMS = [[33, 239], [167, 239]];
const gem = (x, y, s) => ({
  outline: `M${x} ${y - s} L${x + s * 0.62} ${y} L${x} ${y + s} L${x - s * 0.62} ${y} Z`,
  facets: `M${x - s * 0.62} ${y} L${x + s * 0.62} ${y} M${x} ${y - s} L${x - s * 0.22} ${y} L${x} ${y + s} L${x + s * 0.22} ${y} Z`,
});
const MONTHS_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

// Con el marco del vestuario alrededor de la foto no se dibuja el bisel (bezel).
// c: pasa cada color, escrito en amatista, a la pintura del socio.
function buildPlusArt(c, bezel) {
  function PlusMedal({ id }) {
    const { cx, cy, r } = PLUS_MEDAL;
    return (
      <G>
        <Path d={octagon(cx, cy, r + 1.8)} fill={`url(#${id}-pgold)`} />
        <Path d={octagon(cx, cy, r)} fill={`url(#${id}-enamel)`} stroke={c('#5b4a80')} strokeWidth={0.3} />
        <Path d={octagon(cx, cy, r - 2.2)} fill="none" stroke={c('#b4a3d6')} strokeWidth={0.35} opacity={0.8} />
        <Path d={plusAt(cx, cy, 4.6, 1.4)} fill={`url(#${id}-pgold)`} stroke={c('#5b4a80')} strokeWidth={0.25} />
      </G>
    );
  }

  // Antigüedad (card.plus.tier): a los 3 meses, laurel alrededor del medallón; a los
  // 6, filo de brillantes en el marco; a los 12, corona sobre la cresta.
  const PLUS_LAUREL = [-1, 1].flatMap((side) => [0, 1, 2, 3, 4].map((i) => {
    const a = Math.PI / 2 - side * (0.45 + i * 0.42);
    return { x: PLUS_MEDAL.cx + 17 * Math.cos(a), y: PLUS_MEDAL.cy + 17 * Math.sin(a), rot: (a * 180) / Math.PI + 90 + side * 28 };
  }));
  const PLUS_STUDS = [48, 76, 104, 132, 160, 188].flatMap((y) => [[14, y], [186, y]]);

  // Va en el marco (rim): se apoya en la muesca de arriba, fuera del recorte del interior
  function PlusCrown({ id }) {
    return (
      <G transform="translate(100 13) scale(1.15)">
        <Path d="M-11 5 L-12.5 -5 L-6 0 L0 -8 L6 0 L12.5 -5 L11 5 Z" fill={`url(#${id}-pgold)`} stroke={c('#1c0f2e')} strokeWidth={1} strokeLinejoin="round" />
        <Path d="M-9.5 2.6 H9.5" stroke={c('#5b4a80')} strokeWidth={0.7} />
        {[[-12.5, -6], [0, -9], [12.5, -6]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={1.6} fill="#ffffff" stroke={c('#1c0f2e')} strokeWidth={0.5} />)}
      </G>
    );
  }

  function PlusTenureMarks({ id, tier }) {
    return (
      <G>
        {tier >= 3 ? PLUS_LAUREL.map((l, i) => <Path key={`l${i}`} transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.rot.toFixed(1)})`} d="M-4.4 0 Q0 -2.6 4.4 0 Q0 2.6 -4.4 0 Z" fill={`url(#${id}-pgold)`} stroke={c('#5b4a80')} strokeWidth={0.25} />) : null}
        {tier >= 6 ? PLUS_STUDS.map(([x, y]) => <Path key={`${x}-${y}`} d={`M${x} ${y - 4} L${x + 2.6} ${y} L${x} ${y + 4} L${x - 2.6} ${y} Z`} fill={`url(#${id}-pgold)`} stroke={c('#5b4a80')} strokeWidth={0.4} />) : null}
      </G>
    );
  }

  function PlusGems({ id }) {
    return PLUS_GEMS.map(([x, y]) => {
      const g = gem(x, y, 6);
      return (
        <G key={x}>
          <Path d={g.outline} fill={`url(#${id}-pgold)`} stroke={c('#5b4a80')} strokeWidth={0.5} />
          <Path d={g.facets} fill="#ffffff" fillOpacity={0.35} stroke={c('#5b4a80')} strokeWidth={0.3} />
        </G>
      );
    });
  }

  // Bisel (marcas y "+" de arriba); gira en la capa nativa
  function PlusBezelTicks({ id }) {
    const { cx, cy } = PLUS_AVATAR;
    return (
      <G>
        <Path d={PLUS_TICKS_MINOR} stroke={c('#7d6ca3')} strokeWidth={0.4} opacity={0.9} />
        <Path d={PLUS_TICKS_MAJOR} stroke={`url(#${id}-pgold)`} strokeWidth={1.1} strokeLinecap="round" />
        <Path d={plusAt(cx, cy - PLUS_BEZEL.inner - 1.4, 2.6, 0.85)} fill={`url(#${id}-pgold)`} />
      </G>
    );
  }

  const plus = {
    hideEmblem: true,
    yearInArt: true,
    footerTop: 229,
    footerRibbon: true,
    // Mármol negro: media en blanco mármol, estadísticas en el platino de sus etiquetas
    ink: { number: c('#f6f1ff'), name: c('#f6f1ff'), value: c('#cdbfe8'), sub: c('#9a8bbd'), glow: 'rgba(0,0,0,0.85)' },
    hideDivider: true,
    // El bisel llega hasta y≈127: nombre y firma un poco más abajo
    nameShift: 5,
    defs: (id) => [
      <LinearGradient key="pgold" id={`${id}-pgold`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#ffffff" />
        <Stop offset="0.35" stopColor={c('#b4a3d6')} />
        <Stop offset="0.6" stopColor={c('#ede6fa')} />
        <Stop offset="1" stopColor={c('#5b4a80')} />
      </LinearGradient>,
      <RadialGradient key="enamel" id={`${id}-enamel`} cx="40%" cy="35%" r="70%">
        <Stop offset="0" stopColor={c('#3b2458')} />
        <Stop offset="0.6" stopColor={c('#1c0f2e')} />
        <Stop offset="1" stopColor={c('#0a0512')} />
      </RadialGradient>,
      <RadialGradient key="phalo" id={`${id}-phalo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={c('#d8ccf2')} stopOpacity="0.3" />
        <Stop offset="0.6" stopColor={c('#d8ccf2')} stopOpacity="0.08" />
        <Stop offset="1" stopColor={c('#c9a8ff')} stopOpacity="0" />
      </RadialGradient>,
      <RadialGradient key="medalglow" id={`${id}-medalglow`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={c('#ede6fa')} stopOpacity="0.5" />
        <Stop offset="1" stopColor={c('#ede6fa')} stopOpacity="0" />
      </RadialGradient>,
    ],
    back: (id, clock, card, live) => (
      <G>
        {/* Mármol negro: nubes de veta (trazo ancho y tenue) bajo vetas blancas
            nítidas con sus ramas, y dos vetas de platino (en plus.live se encienden) */}
        <G fill="none" strokeLinecap="round">
          {PLUS_VEINS.gray.map(([d, w], i) => <Path key={`c${i}`} d={d} stroke={c('#e6dcf7')} strokeWidth={w * 7} opacity={0.05} />)}
          {PLUS_VEINS.gray.map(([d, w, o], i) => <Path key={`g${i}`} d={d} stroke={c('#e6dcf7')} strokeWidth={w} opacity={o} />)}
          {PLUS_VEINS.gold.map(([d, w], i) => <Path key={`h${i}`} d={d} stroke={c('#d8ccf2')} strokeWidth={w * 6} opacity={0.08} />)}
          {PLUS_VEINS.gold.map(([d, w, o], i) => <Path key={`o${i}`} d={d} stroke={`url(#${id}-pgold)`} strokeWidth={w} opacity={o} />)}
        </G>
        {/* Monograma de socio, apenas visible (el brillo lo recorre) */}
        <Path d={PLUS_GRID.plus} fill={c('#e6dcf7')} opacity={0.05} />
        {live ? null : PLUS_FOIL.map(([d], i) => <Path key={i} d={d} fill="#ffffff" opacity={0.04} />)}
        {live ? null : <Circle cx={PLUS_AVATAR.cx} cy={PLUS_AVATAR.cy} r={60} fill={`url(#${id}-phalo)`} />}
        {/* Bisel de oro alrededor de la foto */}
        {bezel ? <Circle cx={PLUS_AVATAR.cx} cy={PLUS_AVATAR.cy} r={PLUS_BEZEL.outer + 1.6} fill="none" stroke={`url(#${id}-pgold)`} strokeWidth={0.4} opacity={0.7} /> : null}
        {bezel ? <Circle cx={PLUS_AVATAR.cx} cy={PLUS_AVATAR.cy} r={PLUS_BEZEL.r} fill="none" stroke={`url(#${id}-pgold)`} strokeWidth={1.4} /> : null}
        {live || !bezel ? null : <PlusBezelTicks id={id} />}
        {/* Cresta: MIEMBRO entre filetes y un "+" de platino sobre mármol negro */}
        <Path d="M62 24 L86 24 M114 24 L138 24" stroke={c('#b4a3d6')} strokeWidth={0.45} opacity={0.9} />
        <SvgText x={100} y={26} textAnchor="middle" fontSize={6} fontWeight="800" letterSpacing={2.2} fill={c('#cdbfe8')}>MIEMBRO</SvgText>
        <Path d={octagon(100, 15.4, 3.8)} fill={`url(#${id}-pgold)`} />
        <Path d={octagon(100, 15.4, 3)} fill={`url(#${id}-enamel)`} />
        <Path d={plusAt(100, 15.4, 1.9, 0.55)} fill={`url(#${id}-pgold)`} />
      </G>
    ),
    over: (id, clock, card, live) => (
      <G>
        {live ? null : <Circle cx={PLUS_MEDAL.cx} cy={PLUS_MEDAL.cy} r={18} fill={`url(#${id}-medalglow)`} />}
        <PlusTenureMarks id={id} tier={Number(card?.plus?.tier || 0)} />
        <PlusMedal id={id} />
        <PlusGems id={id} />
      </G>
    ),
    // Marco: moleteado fino, filete de platino y otro más fino por dentro
    rim: (id, clock, card) => (
      <G>
        <G transform="translate(100 145) scale(0.985) translate(-100 -145)">
          <Path d={SHIELD} fill="none" stroke={c('#b4a3d6')} strokeWidth={2.2} strokeDasharray="0.5 1.3" strokeOpacity={0.25} />
        </G>
        <Path d={INNER} fill="none" stroke={`url(#${id}-pgold)`} strokeWidth={1.3} />
        <G transform="translate(100 145) scale(0.955) translate(-100 -145)">
          <Path d={INNER} fill="none" stroke={`url(#${id}-pgold)`} strokeWidth={0.4} strokeOpacity={0.6} />
        </G>
        {Number(card?.plus?.tier || 0) >= 12 ? <PlusCrown id={id} /> : null}
      </G>
    ),
    live: ({ id, u, clock }) => {
      const lid = `${id}-live`;
      const { cx, cy } = PLUS_AVATAR;
      const bezelBox = [cx - PLUS_BEZEL.outer - 6, cy - PLUS_BEZEL.outer - 6, (PLUS_BEZEL.outer + 6) * 2, (PLUS_BEZEL.outer + 6) * 2];
      return (
        <LiveRoot>
          {/* Vetas vivas: cada veta de oro se enciende por turnos, como si le corriera luz */}
          {PLUS_VEINS.gold.map(([d, w], i) => (
            <Animated.View key={`vein${i}`} style={[StyleSheet.absoluteFill, { opacity: twinkle(clock, 0.1 + i * 0.5, 0, 1, 0.3) }]}>
              <Layer u={u}>
                <Defs><ClipPath id={`${lid}-vclip${i}`}><Path d={INNER} /></ClipPath></Defs>
                <G clipPath={`url(#${lid}-vclip${i})`} fill="none" strokeLinecap="round">
                  <Path d={d} stroke={c('#d8ccf2')} strokeWidth={w * 7} opacity={0.22} />
                  <Path d={d} stroke="#ffffff" strokeWidth={w * 1.6} opacity={0.95} />
                </G>
              </Layer>
            </Animated.View>
          ))}
          {/* Las vetas blancas respiran despacio */}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: pulse(clock, 0, 0.7, 1) }]}>
            <Layer u={u}>
              <Defs><ClipPath id={`${lid}-gclip`}><Path d={INNER} /></ClipPath></Defs>
              <G clipPath={`url(#${lid}-gclip)`} fill="none" strokeLinecap="round">
                {PLUS_VEINS.gray.map(([d, w], i) => <Path key={i} d={d} stroke="#ffffff" strokeWidth={w * 1.2} opacity={0.35} />)}
              </G>
            </Layer>
          </Animated.View>
          {/* Brillo satinado del mármol pulido: franjas que se encienden por turnos */}
          {[0, 1, 2].map((g) => (
            <Animated.View key={`foil${g}`} style={[StyleSheet.absoluteFill, { opacity: twinkle(clock, 0.05 + g * 0.3, 0.1, 1, 0.34) }]}>
              <Layer u={u}>
                <Defs><ClipPath id={`${lid}-fclip${g}`}><Path d={INNER} /></ClipPath></Defs>
                <G clipPath={`url(#${lid}-fclip${g})`}>
                  {PLUS_FOIL.filter(([, , grp]) => grp === g).map(([d], i) => <Path key={i} d={d} fill="#ffffff" opacity={0.1} />)}
                </G>
              </Layer>
            </Animated.View>
          ))}
          {/* Ola de luz por el monograma */}
          {PLUS_WAVE_D.map((wave, b) => (
            <Animated.View key={`wave${b}`} style={[StyleSheet.absoluteFill, { opacity: cycled(clock, 0, [[0, 0], [(b / PLUS_WAVES) * 0.55, 0], [(b / PLUS_WAVES) * 0.55 + 0.08, 1], [(b / PLUS_WAVES) * 0.55 + 0.2, 0], [1, 0]]) }]}>
              <Layer u={u}>
                <Defs><ClipPath id={`${lid}-wclip${b}`}><Path d={INNER} /></ClipPath></Defs>
                <G clipPath={`url(#${lid}-wclip${b})`}>
                  <Path d={wave.plus} fill={c('#d8ccf2')} opacity={0.4} />
                  <Path d={wave.stars} fill={c('#d8ccf2')} opacity={0.3} />
                </G>
              </Layer>
            </Animated.View>
          ))}
          <LiveHalo u={u} clock={clock} cx={cx} cy={cy} rMin={52} rMax={62} cycles={2}
            defs={plus.defs(lid)} fill={`url(#${lid}-phalo)`} />
          {/* Bisel que gira despacio */}
          {bezel ? <Piece u={u} box={bezelBox} defs={plus.defs(`${lid}b`)} origin={[cx, cy]}
            style={{ transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-30deg'] }) }] }}>
            <PlusBezelTicks id={`${lid}b`} />
          </Piece> : null}
          {/* Filo de oro que respira */}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: pulse(clock, 0, 0.6, 2) }]}>
            <Layer u={u}><Path d={INNER} fill="none" stroke={c('#d8ccf2')} strokeWidth={2.8} strokeOpacity={0.45} /></Layer>
          </Animated.View>
          <LiveHalo u={u} clock={clock} cx={PLUS_MEDAL.cx} cy={PLUS_MEDAL.cy} rMin={14} rMax={20} cycles={3}
            defs={plus.defs(`${lid}m`)} fill={`url(#${lid}m-medalglow)`} />
          {PLUS_GEMS.map(([x, y], i) => (
            <LiveSpark key={x} u={u} clock={clock} x={x} y={y - 4} r={4} k={0.16} fill="#ffffff" phase={0.2 + i * 0.45} min={0} max={0.8} length={0.16} />
          ))}
        </LiveRoot>
      );
    },
    // Brillo de oro que cruza el monograma y otro por el marco
    shine: ({ u, clock }) => (
      <>
        <NativeSweep
          u={u} angle={20} origin={[100, 145]} width={50} height={420} peak={0.45}
          center={cycled(clock, 0.5, [[0, -170], [0.5, 170], [1, 170]])}
          content={(
            <G>
              <Defs><ClipPath id="plus-sweep-clip"><Path d={INNER} /></ClipPath></Defs>
              <G clipPath="url(#plus-sweep-clip)"><Path d={PLUS_GRID.plus} fill={c('#d8ccf2')} /><Path d={PLUS_GRID.stars} fill="#ffffff" /></G>
            </G>
          )}
        />
        <NativeSweep
          u={u} angle={-30} origin={[100, 145]} width={60} height={450} peak={0.8}
          center={cycled(clock, 0.1, [[0, -190], [0.45, 190], [1, 190]])}
          content={<Path d={`${SHIELD} ${INNER}`} fillRule="evenodd" fill="#ffffff" />}
        />
      </>
    ),
    subText: (card) => {
      const [y, m] = String(card?.plus?.since || '').split('-').map(Number);
      const since = y && m ? `DESDE ${MONTHS_SHORT[m - 1]} ${y}` : 'MIEMBRO PLUS';
      return plusSigned(card) ? `${since} · FIRMADA` : since;
    },
    // Firma aprobada (la suben desde la app y la aprobamos en Panel → Firmas Plus): en el sitio del nombre, como en el Hall of Fame.
    signature: (card) => (plusSigned(card) && card?.plus?.signature_url) || null,
    // Firma en platino sobre el mármol negro
    signatureColor: c('#efe9fb'),
    // Hasta que suban la suya (y la aprobemos), su nombre en manuscrita, como en el Hall of Fame; si apagan la firma, el nombre normal
    scriptName: plusSigned,
  };

  return plus;
}
const plusWithBezel = perPaint((tint) => buildPlusArt(tint, true));
const plusWithoutBezel = perPaint((tint) => buildPlusArt(tint, false));
const plus = plusWithBezel();

/** Ilustración de una carta. framed: lleva un marco del vestuario en la foto. */
export function weeklyArt(theme, framed = false) {
  if (theme?.art === 'plus') return (framed ? plusWithoutBezel : plusWithBezel)(theme.paint);
  return theme?.art ? WEEKLY_ART[theme.art] : null;
}

// --- Hall of Fame (edición especial, firmada) ---
// Negro y oro: corona y "HALL OF FAME" arriba, laurel alrededor de la foto,
// rayos art déco y vetas doradas. En lugar de atributos lleva sus totales
// (corona en los que tiene el récord) y encima la firma del jugador, en oro.
// Centro de la foto en WeeklyCard: right 26 + 81/2 → x 133.5; top 38 + 81/2 → y 78.5
const HOF_AVATAR = { cx: 133.5, cy: 78.5, r: 47 };
const HOF_LABELS = [['matches', 'PJ'], ['goals', 'GOL'], ['assists', 'ASI'], ['mvps', 'MVP'], ['saves', 'PAR'], ['week_streak', 'SEM']];
// Hojas de laurel: dos ramas que suben desde abajo de la foto, a cada lado.
const HOF_LEAVES = (() => {
  // Rama derecha y, para la izquierda, su reflejo exacto respecto al centro de la foto
  const right = [];
  const { cx, cy, r } = HOF_AVATAR;
  for (let i = 0; i < 9; i += 1) {
    const a = Math.PI / 2 - (0.52 + i * 0.25); // desde abajo hacia arriba
    const x = cx + r * Math.cos(a); const y = cy + r * Math.sin(a);
    const tangent = (a * 180) / Math.PI - 90;
    const size = 5.6 - i * 0.28;
    right.push([x, y, size, tangent + 28]);
    right.push([x, y, size * 0.92, tangent - 32]);
  }
  return [...right, ...right.map(([x, y, size, rot]) => [2 * cx - x, y, size, -rot])];
})();
const HOF_STEM = (side) => {
  const { cx, cy, r } = HOF_AVATAR;
  const pts = Array.from({ length: 12 }, (_, i) => {
    const a = Math.PI / 2 - (0.42 + i * 0.2);
    return `${i ? 'L' : 'M'}${(cx + side * r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  });
  return pts.join(' ');
};
const HOF_RAYS = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2; const b = a + 0.045;
  const { cx, cy } = HOF_AVATAR;
  return `M${cx} ${cy} L${cx + 260 * Math.cos(a)} ${cy + 260 * Math.sin(a)} L${cx + 260 * Math.cos(b)} ${cy + 260 * Math.sin(b)} Z`;
});
const HOF_VEINS = [
  'M-6 196 C 30 180 46 214 88 200 S 150 170 206 186',
  'M-6 120 C 18 132 30 112 52 124 S 80 150 96 140',
  'M120 286 C 132 262 168 270 178 246 S 196 226 206 230',
  'M-6 64 C 10 70 14 90 30 92',
];
// Polvo de oro: [x, y, radio, fase]; parpadea en 3 grupos. Nunca sobre la
// firma (hueco del nombre, y 118–160): tapaba trazos y alguna letra se leía mal.
const HOF_DUST = Array.from({ length: 22 }, (_, i) => {
  const r = (k) => ((Math.sin((i + 3) * 78.233 * k) * 43758.5453) % 1 + 1) % 1;
  return [16 + r(1) * 168, 18 + r(2) * 206, 1.5 + r(3) * 2.4, i % 3];
}).filter(([, y, rad]) => y + rad * 1.4 + 3 < 118 || y - rad * 1.4 - 3 > 160);
const hofCrown = (x, y, s) => `M${x - s} ${y + s * 0.55} L${x - s} ${y - s * 0.35} L${x - s * 0.5} ${y + s * 0.05} L${x} ${y - s * 0.6} L${x + s * 0.5} ${y + s * 0.05} L${x + s} ${y - s * 0.35} L${x + s} ${y + s * 0.55} Z`;

function HofLaurel({ id }) {
  return (
    <G>
      {[-1, 1].map((side) => <Path key={side} d={HOF_STEM(side)} stroke={`url(#${id}-gold)`} strokeWidth={0.9} fill="none" strokeLinecap="round" />)}
      {HOF_LEAVES.map(([x, y, s, rot], i) => (
        <Ellipse key={i} cx={x} cy={y - s * 0.5} rx={s * 0.36} ry={s} fill={`url(#${id}-gold)`} stroke="#5c430c" strokeWidth={0.25}
          rotation={rot} origin={`${x}, ${y}`} />
      ))}
    </G>
  );
}

const hallOfFame = {
  hideEmblem: true,
  ownFrame: true, // su laurel ya rodea la foto: el marco del vestuario no se pone encima
  scriptName: true,
  hideDivider: true, // sin línea entre nombre y números: la firma ya lleva su rúbrica
  yearInArt: true,
  footerTop: 229,
  footerRibbon: true,
  defs: (id) => [
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.45" stopColor="#e6b94a" />
      <Stop offset="0.7" stopColor="#ffe08a" />
      <Stop offset="1" stopColor="#9c7418" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd56b" stopOpacity="0.42" />
      <Stop offset="0.55" stopColor="#d4a52c" stopOpacity="0.12" />
      <Stop offset="1" stopColor="#d4a52c" stopOpacity="0" />
    </RadialGradient>,
  ],
  back: (id, clock, card, live) => (
    <G>
      {/* Rayos art déco desde la foto */}
      <G opacity={0.1}>{HOF_RAYS.map((d, i) => <Path key={i} d={d} fill="#ffe08a" />)}</G>
      {/* Vetas de mármol dorado */}
      <G fill="none" stroke="#d4a52c" strokeLinecap="round">
        {HOF_VEINS.map((d, i) => <Path key={i} d={d} strokeWidth={i % 2 ? 0.5 : 0.8} opacity={0.32} />)}
      </G>
      {live ? null : <Circle cx={HOF_AVATAR.cx} cy={HOF_AVATAR.cy} r={62} fill={`url(#${id}-halo)`} />}
      <HofLaurel id={id} />
      {/* HALL OF FAME arriba en el centro, entre dos coronas */}
      <Path d={hofCrown(58, 24.4, 3.2)} fill={`url(#${id}-gold)`} />
      <Path d={hofCrown(142, 24.4, 3.2)} fill={`url(#${id}-gold)`} />
      <SvgText x={100} y={27} textAnchor="middle" fontSize={6.2} fontWeight="900" letterSpacing={1.5} fill="#f5d27a">HALL OF FAME</SvgText>
    </G>
  ),
  over: (id, clock, card, live) => {
    if (live) return null; // el polvo de oro va en hallOfFame.live
    return (
      <G>
        {HOF_DUST.map(([x, y, r, group], i) => (clock
          ? <AnimatedPath key={i} d={star4(x, y, r, 0.22)} fill="#ffe08a" opacity={twinkle(clock, group * 0.3, 0.15, 1, 0.3)} />
          : <Path key={i} d={star4(x, y, r, 0.22)} fill="#ffe08a" opacity={i % 3 ? 0.35 : 0.8} />))}
      </G>
    );
  },
  rim: (id) => (
    <G>
      <Path d={INNER} fill="none" stroke={`url(#${id}-gold)`} strokeWidth={1.2} />
    </G>
  ),
  // En movimiento: halo que respira y destellos de oro que crecen, giran y flotan.
  live: ({ id, u, clock }) => {
    const lid = `${id}-live`;
    return (
      <LiveRoot>
        <LiveHalo u={u} clock={clock} cx={HOF_AVATAR.cx} cy={HOF_AVATAR.cy} rMin={54} rMax={64} cycles={2}
          defs={hallOfFame.defs(lid)} fill={`url(#${lid}-halo)`} />
        <LiveGlints u={u} clock={clock} items={HOF_DUST} fill="#ffe08a" />
      </LiveRoot>
    );
  },
  // Sus totales en lugar de los atributos; corona en los que tiene el récord.
  attributes: (card) => {
    const totals = card?.hof?.totals;
    if (!totals) return null;
    const held = new Set((card.hof.records || []).map((r) => r.key));
    return HOF_LABELS.map(([key, label]) => ({ key, label, value: totals[key] ?? 0, crown: held.has(key) }));
  },
  // La firma, en oro, en el sitio del nombre.
  signature: (card) => card?.hof?.signature || card?.hof?.signature_url || null,
  subText: (card) => {
    const records = card?.hof?.records?.length || 0;
    const no = card?.hof?.no;
    const signed = Boolean(card?.hof?.signature || card?.hof?.signature_url);
    return [no ? `Nº ${no}` : null, records ? `${records} ${records === 1 ? 'RÉCORD' : 'RÉCORDS'}` : null, signed ? 'FIRMADA' : null].filter(Boolean).join(' · ');
  },
};

// --- Clubes del Hall of Fame: partidos ---
// Club 25 partidos (bronce). Alrededor de la foto, 25 palotes en 5 grupos de
// "cuatro y uno cruzado", como se cuentan los partidos a mano; detrás, el
// círculo central y la línea de medio campo. En movimiento los grupos se
// encienden uno detrás de otro, como si se contaran.
const CLUB_AVATAR = { cx: 133.5, cy: 78.5 };
const CLUB_TALLY_R = 51.5;
// Ángulo desde arriba, en grados: en arco por la derecha, frente a la media
// (arriba a la izquierda) y sin bajar al nombre.
const CLUB_TALLY_ANGLES = [-15, 18.75, 52.5, 86.25, 120];
// 50: diez grupos más pequeños por el mismo lado, del hombro de la media al nombre
const CLUB_TALLY_ANGLES_10 = Array.from({ length: 10 }, (_, i) => -40 + (i * 170) / 9);
const clubTallyAt = (deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: CLUB_AVATAR.cx + CLUB_TALLY_R * Math.sin(a), y: CLUB_AVATAR.cy - CLUB_TALLY_R * Math.cos(a), rot: deg };
};
// Un grupo de 5 palotes centrado en 0,0 (luego se gira y se coloca)
const CLUB_TALLY_D = [-3.3, -1.1, 1.1, 3.3].map((x) => `M${x} -4.6 L${x} 4.6`).join(' ') + ' M-5.4 3.2 L5.4 -3.2';
const CLUB_STRIPES = Array.from({ length: 9 }, (_, i) => i * 24 - 8);
const CLUB_DUST = Array.from({ length: 16 }, (_, i) => {
  const r = (k) => ((Math.sin((i + 7) * 61.117 * k) * 43758.5453) % 1 + 1) % 1;
  return [16 + r(1) * 168, 18 + r(2) * 206, 1.3 + r(3) * 1.9, i % 3];
}).filter(([, y, rad]) => y + rad * 1.4 + 3 < 118 || y - rad * 1.4 - 3 > 160);

// 100: ya no se cuenta a mano, es una esfera de reloj en oro. Cien marcas en
// el mismo arco (cada 5 más larga, cada 10 más todavía) y una estrella en la 100.
const CLUB_DIAL = { from: -40, to: 130, outer: 54.5 };
const CLUB_DIAL_TICKS = Array.from({ length: 100 }, (_, i) => {
  const deg = CLUB_DIAL.from + (i * (CLUB_DIAL.to - CLUB_DIAL.from)) / 99;
  const a = (deg * Math.PI) / 180;
  const n = i + 1;
  const inner = n % 10 === 0 ? 47.6 : n % 5 === 0 ? 49.6 : 51.4;
  const p = (r) => [CLUB_AVATAR.cx + r * Math.sin(a), CLUB_AVATAR.cy - r * Math.cos(a)];
  return { n, from: p(inner), to: p(CLUB_DIAL.outer), w: n % 10 === 0 ? 1.1 : n % 5 === 0 ? 0.8 : 0.5 };
});
// Tramos de 10 marcas, para encenderlos uno detrás de otro
const CLUB_DIAL_SEGMENTS = Array.from({ length: 10 }, (_, k) => {
  const ticks = CLUB_DIAL_TICKS.slice(k * 10, k * 10 + 10);
  const xs = ticks.flatMap((t) => [t.from[0], t.to[0]]); const ys = ticks.flatMap((t) => [t.from[1], t.to[1]]);
  const x = Math.min(...xs) - 2; const y = Math.min(...ys) - 2;
  return { ticks, box: [x, y, Math.max(...xs) + 2 - x, Math.max(...ys) + 2 - y] };
});
const clubDialEnd = (() => {
  const a = (CLUB_DIAL.to + 7) * Math.PI / 180;
  return [CLUB_AVATAR.cx + 51 * Math.sin(a), CLUB_AVATAR.cy - 51 * Math.cos(a)];
})();

function ClubDialTicks({ id, ticks }) {
  return (
    <G strokeLinecap="round">
      {ticks.map((t) => <Path key={t.n} d={`M${t.from[0]} ${t.from[1]} L${t.to[0]} ${t.to[1]}`} stroke={`url(#${id}-metal)`} strokeWidth={t.w} />)}
    </G>
  );
}

function ClubTally({ id, at, scale = 0.88 }) {
  const { x, y, rot } = at;
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
      <Path d={CLUB_TALLY_D} stroke="#2a1608" strokeWidth={2.4} strokeLinecap="round" opacity={0.55} />
      <Path d={CLUB_TALLY_D} stroke={`url(#${id}-metal)`} strokeWidth={1.25} strokeLinecap="round" />
    </G>
  );
}

const clubMatchesArt = ({ metal, glow, halo, angles = CLUB_TALLY_ANGLES, scale = 0.88, dial = false }) => {
  const art = {
    hideEmblem: true,
    footerTop: 229,
    footerRibbon: true,
    yearInArt: true,
    defs: (id) => [
      <LinearGradient key="metal" id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
        {metal.map((c, i) => <Stop key={i} offset={i / (metal.length - 1)} stopColor={c} />)}
      </LinearGradient>,
      <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={halo} stopOpacity="0.4" />
        <Stop offset="0.6" stopColor={halo} stopOpacity="0.1" />
        <Stop offset="1" stopColor={halo} stopOpacity="0" />
      </RadialGradient>,
    ],
    back: (id, clock, card, live) => (
      <G>
        {/* Césped segado, muy suave */}
        <G opacity={0.05}>{CLUB_STRIPES.map((x, i) => (i % 2 ? null : <Rect key={i} x={x} y={0} width={12} height={290} fill={glow} />))}</G>
        {/* Medio campo: línea y círculo central alrededor de la foto */}
        <G stroke={glow} fill="none" opacity={0.22}>
          <Path d={`M0 ${CLUB_AVATAR.cy} L200 ${CLUB_AVATAR.cy}`} strokeWidth={0.8} />
          <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={66} strokeWidth={0.8} />
        </G>
        {live ? null : <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={60} fill={`url(#${id}-halo)`} />}
        <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={45.5} stroke={`url(#${id}-metal)`} strokeWidth={1.4} fill="none" />
        {live || dial ? null : angles.map((deg) => <ClubTally key={deg} id={id} at={clubTallyAt(deg)} scale={scale} />)}
        {dial ? (
          <G>
            {/* Rayos finos desde la foto, como el Hall of Fame */}
            <G opacity={0.08}>{HOF_RAYS.map((d, i) => <Path key={i} d={d} fill={glow} />)}</G>
            <Path d={(() => {
              const pt = (deg) => { const a = (deg * Math.PI) / 180; return `${CLUB_AVATAR.cx + CLUB_DIAL.outer * Math.sin(a)} ${CLUB_AVATAR.cy - CLUB_DIAL.outer * Math.cos(a)}`; };
              return `M${pt(CLUB_DIAL.from)} A${CLUB_DIAL.outer} ${CLUB_DIAL.outer} 0 0 1 ${pt(CLUB_DIAL.to)}`;
            })()} stroke={`url(#${id}-metal)`} strokeWidth={0.6} fill="none" opacity={0.8} />
            {live ? null : <ClubDialTicks id={id} ticks={CLUB_DIAL_TICKS} />}
            <Path d={star4(clubDialEnd[0], clubDialEnd[1], 3.6, 0.22)} fill={`url(#${id}-metal)`} />
          </G>
        ) : null}
      </G>
    ),
    over: (id, clock, card, live) => (live ? null : (
      <G>{CLUB_DUST.map(([x, y, r], i) => <Path key={i} d={star4(x, y, r, 0.22)} fill={glow} opacity={i % 3 ? 0.3 : 0.7} />)}</G>
    )),
    rim: (id) => <Path d={INNER} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={1.2} />,
    // Los grupos de palotes se encienden uno detrás de otro (se "cuentan")
    live: ({ id, u, clock }) => {
      const lid = `${id}-live`;
      return (
        <LiveRoot>
          <LiveHalo u={u} clock={clock} cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} rMin={52} rMax={62} cycles={2}
            defs={art.defs(lid)} fill={`url(#${lid}-halo)`} />
          {dial ? CLUB_DIAL_SEGMENTS.map((seg, i) => {
            const p = i / CLUB_DIAL_SEGMENTS.length;
            return (
              <Piece key={`dial${i}`} u={u} box={seg.box} defs={art.defs(`${lid}d${i}`)}
                style={{ opacity: cycled(clock, 0, [[0, 0.5], [p * 0.6, 0.5], [p * 0.6 + 0.04, 1], [0.8, 1], [0.92, 0.5], [1, 0.5]]) }}>
                <ClubDialTicks id={`${lid}d${i}`} ticks={seg.ticks} />
              </Piece>
            );
          }) : angles.map((deg, i) => {
            const at = clubTallyAt(deg);
            const p = i / angles.length;
            return (
              <Piece key={deg} u={u} box={[at.x - 9, at.y - 9, 18, 18]} defs={art.defs(`${lid}${i}`)}
                style={{ opacity: cycled(clock, 0, [[0, 0.55], [p * 0.6, 0.55], [p * 0.6 + 0.05, 1], [0.8, 1], [0.92, 0.55], [1, 0.55]]) }}>
                <ClubTally id={`${lid}${i}`} at={at} scale={scale} />
              </Piece>
            );
          })}
          <LiveGlints u={u} clock={clock} items={CLUB_DUST} fill={glow} drift={2} />
        </LiveRoot>
      );
    },
    subText: (card) => `HALL OF FAME · ${card?.club?.value ?? card?.matches_played ?? 0} PJ`,
  };
  return art;
};

const clubMatches25 = clubMatchesArt({
  metal: ['#ffe2c4', '#c98a52', '#f0b383', '#8a4f26', '#d99a62'],
  glow: '#f0b383', halo: '#e09a5c',
});

// Club 50 partidos (plata): 50 palotes, diez grupos.
const clubMatches50 = clubMatchesArt({
  metal: ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b', '#c9ced5'],
  glow: '#dfe4ea', halo: '#b8c2cf',
  angles: CLUB_TALLY_ANGLES_10, scale: 0.78,
});

// Club 100 partidos (oro): esfera de cien marcas y rayos finos.
const clubMatches100 = clubMatchesArt({
  metal: ['#fff4bf', '#d4a52c', '#ffe08a', '#8a6414', '#e6b94a'],
  glow: '#ffe08a', halo: '#ffd56b',
  dial: true,
});

// --- Clubes del Hall of Fame: goles ---
// La foto es el balón dentro de la portería: larguero y postes en metal y la
// red en rombos detrás. En movimiento la red "recibe" el gol: se ilumina y
// se estira un poco, y el halo late.
const GOAL_FRAME = { x1: 85.5, x2: 181.5, top: 27, bottom: 116 }; // centrada en la foto (133,5)
const GOAL_NET = (() => {
  const { x1, x2, top, bottom } = GOAL_FRAME;
  const step = 7.5; const h = bottom - top; const lines = [];
  for (let x = x1 - h; x < x2 + h; x += step) {
    lines.push(`M${x} ${top} L${x + h} ${bottom}`);
    lines.push(`M${x + h} ${top} L${x} ${bottom}`);
  }
  return lines.join(' ');
})();
const GOAL_DUST = CLUB_DUST.filter(([x, y]) => !(x > GOAL_FRAME.x1 - 4 && x < GOAL_FRAME.x2 + 4 && y < GOAL_FRAME.bottom + 4));

function GoalNet({ id, glow, opacity = 0.32 }) {
  const { x1, x2, top, bottom } = GOAL_FRAME;
  return (
    <G>
      <Defs><ClipPath id={`${id}-goal`}><Rect x={x1} y={top} width={x2 - x1} height={bottom - top} /></ClipPath></Defs>
      <G clipPath={`url(#${id}-goal)`}>
        <Path d={GOAL_NET} stroke={glow} strokeWidth={0.45} opacity={opacity} fill="none" />
      </G>
    </G>
  );
}

const clubGoalsArt = ({ metal, glow, halo, depth = false, rays = false, holo = null }) => {
  const art = {
    hideEmblem: true,
    footerTop: 229,
    footerRibbon: true,
    yearInArt: true,
    defs: (id) => [
      <LinearGradient key="metal" id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
        {metal.map((c, i) => <Stop key={i} offset={i / (metal.length - 1)} stopColor={c} />)}
      </LinearGradient>,
      <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={halo} stopOpacity="0.42" />
        <Stop offset="0.6" stopColor={halo} stopOpacity="0.1" />
        <Stop offset="1" stopColor={halo} stopOpacity="0" />
      </RadialGradient>,
    ],
    back: (id, clock, card, live) => {
      const { x1, x2, top, bottom } = GOAL_FRAME;
      return (
        <G>
          <G opacity={0.05}>{CLUB_STRIPES.map((x, i) => (i % 2 ? null : <Rect key={i} x={x} y={0} width={12} height={290} fill={glow} />))}</G>
          {/* 100: rayos finos desde la foto, como el Hall of Fame */}
          {rays ? <G opacity={0.08}>{HOF_RAYS.map((d, i) => <Path key={i} d={d} fill={glow} />)}</G> : null}
          {/* 200: reflejos holográficos en diagonal */}
          {holo ? (
            <G opacity={0.2}>
              {holo.map((c, i) => <Rect key={i} x={-60 + i * 46} y={-40} width={26} height={380} fill={c} transform="rotate(28 100 145)" />)}
            </G>
          ) : null}
          <GoalNet id={id} glow={glow} />
          {live ? null : <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={58} fill={`url(#${id}-halo)`} />}
          {/* 50 y 100: la portería con fondo, en perspectiva (marco de atrás y laterales) */}
          {depth ? (
            <G stroke={`url(#${id}-metal)`} fill="none" strokeLinecap="round" opacity={0.55}>
              <Path d={`M${x1 + 9} ${bottom} L${x1 + 9} ${top + 8} L${x2 - 9} ${top + 8} L${x2 - 9} ${bottom}`} strokeWidth={0.9} />
              <Path d={`M${x1} ${top} L${x1 + 9} ${top + 8} M${x2} ${top} L${x2 - 9} ${top + 8}`} strokeWidth={0.9} />
              <Path d={`M${x1} ${bottom} L${x1 + 9} ${bottom} M${x2} ${bottom} L${x2 - 9} ${bottom}`} strokeWidth={0.9} />
            </G>
          ) : null}
          {/* Larguero y postes, con sombra */}
          <Path d={`M${x1} ${bottom} L${x1} ${top} L${x2} ${top} L${x2} ${bottom}`} stroke="#000" strokeOpacity={0.5} strokeWidth={4} fill="none" strokeLinejoin="round" />
          <Path d={`M${x1} ${bottom} L${x1} ${top} L${x2} ${top} L${x2} ${bottom}`} stroke={`url(#${id}-metal)`} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={45.5} stroke={`url(#${id}-metal)`} strokeWidth={1.4} fill="none" />
          {/* 100: estrella sobre el centro del larguero */}
          {rays && !holo ? <Path d={star4(CLUB_AVATAR.cx, top - 1, 7, 0.2)} fill={`url(#${id}-metal)`} stroke="#3a2a08" strokeWidth={0.3} /> : null}
          {/* 200: corona sobre el larguero, con una estrella a cada lado */}
          {holo ? (
            <G>
              <Path d={hofCrown(CLUB_AVATAR.cx, top - 4.5, 7.5)} fill={`url(#${id}-metal)`} stroke="#2a3340" strokeWidth={0.35} />
              {[-1, 1].map((sd) => <Path key={sd} d={star4(CLUB_AVATAR.cx + sd * 16, top - 2, 4.2, 0.22)} fill={`url(#${id}-metal)`} />)}
            </G>
          ) : null}
        </G>
      );
    },
    over: (id, clock, card, live) => (live ? null : (
      <G>{GOAL_DUST.map(([x, y, r], i) => <Path key={i} d={star4(x, y, r, 0.22)} fill={glow} opacity={i % 3 ? 0.3 : 0.7} />)}</G>
    )),
    rim: (id) => <Path d={INNER} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={1.2} />,
    // Gol: la red se enciende y se estira hacia fuera, y vuelve
    live: ({ id, u, clock }) => {
      const lid = `${id}-live`;
      const { x1, x2, top, bottom } = GOAL_FRAME;
      return (
        <LiveRoot>
          <Piece u={u} box={[x1, top, x2 - x1, bottom - top]} origin={[CLUB_AVATAR.cx, CLUB_AVATAR.cy]}
            style={{
              opacity: cycled(clock, 0, [[0, 0], [0.12, 0], [0.16, 1], [0.4, 0], [1, 0]]),
              transform: [{ scale: cycled(clock, 0, [[0, 1], [0.12, 1], [0.17, 1.05], [0.4, 1], [1, 1]]) }],
            }}>
            <GoalNet id={`${lid}n`} glow={glow} opacity={0.75} />
          </Piece>
          <LiveHalo u={u} clock={clock} cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} rMin={50} rMax={60} cycles={2}
            defs={art.defs(lid)} fill={`url(#${lid}-halo)`} />
          <LiveGlints u={u} clock={clock} items={GOAL_DUST} fill={glow} drift={2} />
        </LiveRoot>
      );
    },
    subText: (card) => (card?.club?.value ? `HALL OF FAME · ${card.club.value} GOLES` : 'HALL OF FAME'),
  };
  return art;
};

const clubGoals25 = clubGoalsArt({
  metal: ['#ffe2c4', '#c98a52', '#f0b383', '#8a4f26', '#d99a62'],
  glow: '#f0b383', halo: '#e09a5c',
});

// Club 50 goles (plata): la portería gana fondo.
const clubGoals50 = clubGoalsArt({
  metal: ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b', '#c9ced5'],
  glow: '#dfe4ea', halo: '#b8c2cf',
  depth: true,
});

// Club 100 goles (oro): portería con fondo, rayos y estrella en el larguero.
const clubGoals100 = clubGoalsArt({
  metal: ['#fff4bf', '#d4a52c', '#ffe08a', '#8a6414', '#e6b94a'],
  glow: '#ffe08a', halo: '#ffd56b',
  depth: true, rays: true,
});

// Club 200 goles (platino): todo lo del oro más reflejos holográficos y corona.
const clubGoals200 = clubGoalsArt({
  metal: ['#ffffff', '#b9c6d6', '#f4f7ff', '#7c8aa0', '#dfe8f5'],
  glow: '#e8f0ff', halo: '#cfe0ff',
  depth: true, rays: true,
  holo: ['#8fe3ff', '#ff8fd0', '#ffd56b', '#9dffb0', '#b7a3ff', '#8fe3ff'],
});

// --- Clubes del Hall of Fame: MVP ---
// Una estrella por cada MVP en arco alrededor de la foto (como los palotes de
// los partidos) y detrás un estallido de rayos en estrella. En movimiento las
// estrellas se encienden una detrás de otra y el estallido gira despacio.
const star5 = (x, y, r, k = 0.45) => Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * k : r;
  return `${i ? 'L' : 'M'}${(x + rr * Math.cos(a)).toFixed(2)} ${(y + rr * Math.sin(a)).toFixed(2)}`;
}).join(' ') + ' Z';
const MVP_BURST = (() => {
  const n = 16; const pts = [];
  for (let i = 0; i < n * 2; i += 1) {
    const a = (i * Math.PI) / n; const r = i % 2 ? 50 : 66;
    pts.push(`${i ? 'L' : 'M'}${(CLUB_AVATAR.cx + r * Math.cos(a)).toFixed(2)} ${(CLUB_AVATAR.cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `${pts.join(' ')} Z`;
})();
const mvpStarsAt = (count, from = -15, to = 120, r = 52.5) => Array.from({ length: count }, (_, i) => {
  const deg = count === 1 ? from : from + (i * (to - from)) / (count - 1);
  const a = (deg * Math.PI) / 180;
  return [CLUB_AVATAR.cx + r * Math.sin(a), CLUB_AVATAR.cy - r * Math.cos(a)];
});

function MvpStar({ id, x, y, r }) {
  return (
    <G>
      <Path d={star5(x, y + 0.5, r)} fill="#000" opacity={0.45} />
      <Path d={star5(x, y, r)} fill={`url(#${id}-metal)`} />
    </G>
  );
}

// rows: filas de estrellas [cuántas, desde, hasta, radio]; rays: rayos finos (oro)
const clubMvpArt = ({ metal, glow, halo, count, size, from = -15, to = 120, rows = null, rays = false }) => {
  const stars = rows ? rows.flatMap(([n, f, t, r]) => mvpStarsAt(n, f, t, r)) : mvpStarsAt(count, from, to);
  const art = {
    hideEmblem: true,
    footerTop: 229,
    footerRibbon: true,
    yearInArt: true,
    defs: (id) => [
      <LinearGradient key="metal" id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
        {metal.map((c, i) => <Stop key={i} offset={i / (metal.length - 1)} stopColor={c} />)}
      </LinearGradient>,
      <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={halo} stopOpacity="0.42" />
        <Stop offset="0.6" stopColor={halo} stopOpacity="0.1" />
        <Stop offset="1" stopColor={halo} stopOpacity="0" />
      </RadialGradient>,
    ],
    back: (id, clock, card, live) => (
      <G>
        <G opacity={0.05}>{CLUB_STRIPES.map((x, i) => (i % 2 ? null : <Rect key={i} x={x} y={0} width={12} height={290} fill={glow} />))}</G>
        {rays ? <G opacity={0.08}>{HOF_RAYS.map((d, i) => <Path key={i} d={d} fill={glow} />)}</G> : null}
        {live ? null : <Path d={MVP_BURST} fill={`url(#${id}-metal)`} opacity={0.16} />}
        {live ? null : <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={58} fill={`url(#${id}-halo)`} />}
        <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={45.5} stroke={`url(#${id}-metal)`} strokeWidth={1.4} fill="none" />
        {live ? null : stars.map(([x, y], i) => <MvpStar key={i} id={id} x={x} y={y} r={size} />)}
      </G>
    ),
    over: (id, clock, card, live) => (live ? null : (
      <G>{CLUB_DUST.map(([x, y, r], i) => <Path key={i} d={star4(x, y, r, 0.22)} fill={glow} opacity={i % 3 ? 0.3 : 0.7} />)}</G>
    )),
    rim: (id) => <Path d={INNER} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={1.2} />,
    live: ({ id, u, clock }) => {
      const lid = `${id}-live`;
      return (
        <LiveRoot>
          <Piece u={u} box={[CLUB_AVATAR.cx - 67, CLUB_AVATAR.cy - 67, 134, 134]} defs={art.defs(`${lid}b`)} origin={[CLUB_AVATAR.cx, CLUB_AVATAR.cy]}
            style={{ opacity: 0.16, transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '22.5deg'] }) }] }}>
            <Path d={MVP_BURST} fill={`url(#${lid}b-metal)`} />
          </Piece>
          <LiveHalo u={u} clock={clock} cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} rMin={50} rMax={60} cycles={2}
            defs={art.defs(lid)} fill={`url(#${lid}-halo)`} />
          {stars.map(([x, y], i) => {
            const p = i / stars.length;
            return (
              <Piece key={i} u={u} box={[x - size - 1, y - size - 1, size * 2 + 2, size * 2 + 2]} defs={art.defs(`${lid}${i}`)}
                style={{ opacity: cycled(clock, 0, [[0, 0.5], [p * 0.6, 0.5], [p * 0.6 + 0.04, 1], [0.8, 1], [0.92, 0.5], [1, 0.5]]) }}>
                <MvpStar id={`${lid}${i}`} x={x} y={y} r={size} />
              </Piece>
            );
          })}
          <LiveGlints u={u} clock={clock} items={CLUB_DUST} fill={glow} drift={2} />
        </LiveRoot>
      );
    },
    subText: (card) => (card?.club?.value ? `HALL OF FAME · ${card.club.value} MVP` : 'HALL OF FAME'),
  };
  return art;
};

// Club 10 MVP (bronce): diez estrellas.
const clubMvp10 = clubMvpArt({
  metal: ['#ffe2c4', '#c98a52', '#f0b383', '#8a4f26', '#d99a62'],
  glow: '#f0b383', halo: '#e09a5c',
  count: 10, size: 5,
});

// Club 25 MVP (plata): veinticinco estrellas, en el arco largo (como el Club 50 partidos).
const clubMvp25 = clubMvpArt({
  metal: ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b', '#c9ced5'],
  glow: '#dfe4ea', halo: '#b8c2cf',
  count: 25, size: 3.2, from: -40, to: 130,
});

// Club 50 MVP (oro): cincuenta estrellas en dos filas, al tresbolillo, y rayos.
const clubMvp50 = clubMvpArt({
  metal: ['#fff4bf', '#d4a52c', '#ffe08a', '#8a6414', '#e6b94a'],
  glow: '#ffe08a', halo: '#ffd56b',
  size: 2.3, rays: true,
  rows: [[25, -36, 126, 49], [25, -32, 118, 54.6]],
});

// --- Clubes del Hall of Fame: paradas ---
// La foto dentro de un escudo de portero: el escudo "para" el balón. En
// movimiento el escudo se ilumina y empuja hacia fuera cada pocos segundos,
// como si detuviera un disparo.
const SAVE_SHIELD = (inset = 0) => {
  const x1 = 85.5 + inset; const x2 = 181.5 - inset; const t = 23 + inset; const cx = CLUB_AVATAR.cx;
  const tip = 134 - inset * 1.3; const side = 94 - inset * 0.4;
  return `M${x1} ${t + 4} Q${cx} ${t - 8} ${x2} ${t + 4} L${x2} ${side} Q${x2} ${side + 26} ${cx} ${tip} Q${x1} ${side + 26} ${x1} ${side} Z`;
};
const SAVE_DUST = CLUB_DUST;
// El balón que choca contra la esquina del escudo, con líneas de impacto.
const SAVE_BALL = { x: 177, y: 30, r: 7 };
function SaveBall({ id, glow }) {
  const { x, y, r } = SAVE_BALL;
  const pent = Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return `${i ? 'L' : 'M'}${(x + r * 0.42 * Math.cos(a)).toFixed(2)} ${(y + r * 0.42 * Math.sin(a)).toFixed(2)}`;
  }).join(' ') + ' Z';
  return (
    <G>
      <G stroke={`url(#${id}-metal)`} strokeWidth={1.1} strokeLinecap="round" fill="none">
        <Path d={`M${x - 11} ${y + 3} L${x - 17} ${y + 6}`} />
        <Path d={`M${x - 9} ${y + 9} L${x - 13} ${y + 15}`} />
        <Path d={`M${x - 3} ${y + 11} L${x - 4} ${y + 17}`} />
      </G>
      <Circle cx={x} cy={y + 0.8} r={r} fill="#000" opacity={0.45} />
      <Circle cx={x} cy={y} r={r} fill="#f6f3ee" stroke={`url(#${id}-metal)`} strokeWidth={1} />
      <Path d={pent} fill="#2a2522" />
      {Array.from({ length: 5 }, (_, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return <Path key={i} d={`M${(x + r * 0.42 * Math.cos(a)).toFixed(2)} ${(y + r * 0.42 * Math.sin(a)).toFixed(2)} L${(x + r * 0.95 * Math.cos(a)).toFixed(2)} ${(y + r * 0.95 * Math.sin(a)).toFixed(2)}`} stroke="#2a2522" strokeWidth={0.6} />;
      })}
    </G>
  );
}

// 50+: remaches en el escudo, como un escudo reforzado.
const SAVE_STUDS = [
  [91, 30], [176, 30], [91, 52], [176, 52], [91, 74], [176, 74], [91, 94], [176, 94],
  [101, 113], [166, 113], [117, 124], [150, 124],
];
const clubSavesArt = ({ metal, glow, halo, studs = false, rays = false }) => {
  const art = {
    hideEmblem: true,
    footerTop: 229,
    footerRibbon: true,
    yearInArt: true,
    defs: (id) => [
      <LinearGradient key="metal" id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
        {metal.map((c, i) => <Stop key={i} offset={i / (metal.length - 1)} stopColor={c} />)}
      </LinearGradient>,
      <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={halo} stopOpacity="0.42" />
        <Stop offset="0.6" stopColor={halo} stopOpacity="0.1" />
        <Stop offset="1" stopColor={halo} stopOpacity="0" />
      </RadialGradient>,
    ],
    back: (id, clock, card, live) => (
      <G>
        <G opacity={0.05}>{CLUB_STRIPES.map((x, i) => (i % 2 ? null : <Rect key={i} x={x} y={0} width={12} height={290} fill={glow} />))}</G>
        {/* 100: rayos finos desde la foto, como el Hall of Fame */}
        {rays ? <G opacity={0.08}>{HOF_RAYS.map((d, i) => <Path key={i} d={d} fill={glow} />)}</G> : null}
        {live ? null : <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={58} fill={`url(#${id}-halo)`} />}
        {/* Escudo: relleno suave, borde con sombra y un segundo borde por dentro */}
        <Path d={SAVE_SHIELD()} fill={glow} opacity={0.07} />
        <Path d={SAVE_SHIELD()} fill="none" stroke="#000" strokeWidth={3.4} opacity={0.4} transform="translate(0 0.8)" />
        <Path d={SAVE_SHIELD()} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={2.4} strokeLinejoin="round" />
        <Path d={SAVE_SHIELD(4)} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={0.7} opacity={0.6} strokeLinejoin="round" />
        <Circle cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} r={45.5} stroke={`url(#${id}-metal)`} strokeWidth={1.4} fill="none" />
        {studs ? (
          <G>
            {SAVE_STUDS.map(([x, y], i) => (
              <G key={i}>
                <Circle cx={x} cy={y + 0.5} r={1.8} fill="#000" opacity={0.5} />
                <Circle cx={x} cy={y} r={1.6} fill={`url(#${id}-metal)`} />
              </G>
            ))}
          </G>
        ) : null}
        {/* 100: estrella en lo alto del escudo */}
        {rays ? <Path d={star4(CLUB_AVATAR.cx, 20, 7, 0.2)} fill={`url(#${id}-metal)`} stroke="#3a2a08" strokeWidth={0.3} /> : null}
        <SaveBall id={id} glow={glow} />
      </G>
    ),
    over: (id, clock, card, live) => (live ? null : (
      <G>{SAVE_DUST.map(([x, y, r], i) => <Path key={i} d={star4(x, y, r, 0.22)} fill={glow} opacity={i % 3 ? 0.3 : 0.7} />)}</G>
    )),
    rim: (id) => <Path d={INNER} fill="none" stroke={`url(#${id}-metal)`} strokeWidth={1.2} />,
    live: ({ id, u, clock }) => {
      const lid = `${id}-live`;
      return (
        <LiveRoot>
          <LiveHalo u={u} clock={clock} cx={CLUB_AVATAR.cx} cy={CLUB_AVATAR.cy} rMin={50} rMax={60} cycles={2}
            defs={art.defs(lid)} fill={`url(#${lid}-halo)`} />
          <Piece u={u} box={[80, 10, 108, 130]} defs={art.defs(`${lid}s`)} origin={[CLUB_AVATAR.cx, CLUB_AVATAR.cy]}
            style={{
              opacity: cycled(clock, 0, [[0, 0], [0.12, 0], [0.16, 1], [0.42, 0], [1, 0]]),
              transform: [{ scale: cycled(clock, 0, [[0, 1], [0.12, 1], [0.17, 1.045], [0.42, 1], [1, 1]]) }],
            }}>
            <Path d={SAVE_SHIELD()} fill={glow} opacity={0.18} />
            <Path d={SAVE_SHIELD()} fill="none" stroke={glow} strokeWidth={2.6} strokeLinejoin="round" />
          </Piece>
          <LiveGlints u={u} clock={clock} items={SAVE_DUST} fill={glow} drift={2} />
        </LiveRoot>
      );
    },
    subText: (card) => (card?.club?.value ? `HALL OF FAME · ${card.club.value} PARADAS` : 'HALL OF FAME'),
  };
  return art;
};

// Club 25 paradas (bronce).
const clubSaves25 = clubSavesArt({
  metal: ['#ffe2c4', '#c98a52', '#f0b383', '#8a4f26', '#d99a62'],
  glow: '#f0b383', halo: '#e09a5c',
});

// Club 50 paradas (plata): escudo reforzado con remaches.
const clubSaves50 = clubSavesArt({
  metal: ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b', '#c9ced5'],
  glow: '#dfe4ea', halo: '#b8c2cf',
  studs: true,
});

// Club 100 paradas (oro): remaches, rayos y estrella en lo alto del escudo.
const clubSaves100 = clubSavesArt({
  metal: ['#fff4bf', '#d4a52c', '#ffe08a', '#8a6414', '#e6b94a'],
  glow: '#ffe08a', halo: '#ffd56b',
  studs: true, rays: true,
});

export const WEEKLY_ART = { reyes, cuesta, blueMonday, portero, carnaval, sanValentin, semanaGol, asistencia, regate, ochoM, diaPadre, semanaSanta, primavera, diaDeporte, remontada, villalar, diaLibro, diaMadre, semanaMvp, sanPedroRegalado, sidra, ultimaJornada, semanaFutbol, finCurso, aniversario, nochesFutbol, semanaCalor, sanJuan, mundialFemenino, piscina, chiringuito, finDeAno, founders, hallOfFame, plus, clubMatches25, clubMatches50, clubMatches100, clubGoals25, clubGoals50, clubGoals100, clubGoals200, clubMvp10, clubMvp25, clubMvp50, clubSaves25, clubSaves50, clubSaves100,
  // Con get: nicaraguaArt usa las piezas de este archivo y se importan el uno al otro
  get nicaragua() { return nicaraguaCard; } };
