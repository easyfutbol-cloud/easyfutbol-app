// Ilustraciones propias de cada carta semanal, dibujadas en el viewBox del
// escudo (200x290). Cada entrada puede tener:
//   back(id)  dentro del escudo, detrás del texto (ya recortado a INNER)
//   over(id)  dentro del escudo, encima de la sombra (sigue detrás del texto)
//   rim(id)   encima del borde (fuera del recorte), p. ej. algo que asome por la punta
//   defs(id)  gradientes que usan back/rim
//   hideEmblem  no pintar el icono grande genérico
//   footerTop   altura del pie (por defecto 232) si la ilustración necesita la punta
//   footerRibbon  pintar el pie sobre una cinta (para separarlo de los datos)
// En las legendarias, back y rim reciben `clock` (Animated 0→1 en bucle, o null
// si la carta va quieta) para mover sus piezas: ver legendMotion.
//
// Huecos libres del escudo, para no tapar datos:
//   arriba centro  x 80–120, y 12–36 (entre la media y la foto)
//   franja del pie y 218–262 a los lados del texto del pie (x < 58 y x > 142)
//   fondo general  todo, siempre con poca opacidad
import React from 'react';
import { Circle, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { AnimatedCircle, AnimatedPath, pulse, twinkle } from './legendMotion';

const star4 = (x, y, r, k = 0.28) => `M${x} ${y - r} L${x + r * k} ${y - r * k} L${x + r} ${y} L${x + r * k} ${y + r * k} L${x} ${y + r} L${x - r * k} ${y + r * k} L${x - r} ${y} L${x - r * k} ${y - r * k} Z`;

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
  back: (id, clock) => (
    <G>
      {/* Vía láctea: banda suave en diagonal */}
      <Path d="M-20 120 Q 90 40 220 10 L220 50 Q 100 80 -20 160 Z" fill="#b9a2ff" opacity={0.07} />

      {/* Estrella de Oriente: cola hacia abajo-izquierda, halo y destello */}
      <Path d="M100 34 L18 103 L28 111 Z" fill={`url(#${id}-tail)`} opacity={0.55} />
      <Path d="M100 34 L40 119 L46 121 Z" fill={`url(#${id}-tail)`} opacity={0.35} />
      {clock
        ? <AnimatedCircle cx={100} cy={34} r={pulse(clock, 19, 27, 3)} opacity={pulse(clock, 0.75, 1, 3)} fill={`url(#${id}-halo)`} />
        : <Circle cx={100} cy={34} r={22} fill={`url(#${id}-halo)`} />}
      <Path d={star4(100, 34, 13, 0.16)} fill="#fff6d0" />
      {clock
        ? <AnimatedPath d={star4(100, 34, 9, 0.2)} fill="#ffffff" rotation={45} originX={100} originY={34} opacity={pulse(clock, 0.25, 1, 3)} />
        : <Path d={star4(100, 34, 7, 0.2)} fill="#ffffff" rotation={45} originX={100} originY={34} opacity={0.9} />}

    </G>
  ),
  // Encima de la sombra del escudo, para que los Reyes destaquen a contraluz
  over: (id, clock) => (
    <G>
      {/* Resplandor en el horizonte detrás de los Reyes */}
      <Ellipse cx={100} cy={268} rx={80} ry={30} fill={`url(#${id}-horizon)`} />

      {/* Los tres Reyes Magos de espaldas, mirando a la estrella */}
      {KINGS.map(([x, y, sc, kind, trim]) => (
        <King key={kind} x={x} y={y} s={sc} kind={kind} fill="#07031a" gold="#e8b84f" trim={trim} />
      ))}
      {/* Destellos en los tocados */}
      {clock ? [[100, 304 - 76 * 0.64, 0.15], [77 - 1.2, 301 - 75 * 0.6, 0.5], [123, 301 - 72 * 0.6, 0.8]].map(([x, y, phase], i) => (
        <AnimatedPath key={i} d={star4(x, y, 3.2, 0.16)} fill="#ffffff" opacity={twinkle(clock, phase, 0, 1, 0.14)} />
      )) : null}

      {/* Suelo */}
    </G>
  ),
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

export const WEEKLY_ART = { reyes, cuesta };
