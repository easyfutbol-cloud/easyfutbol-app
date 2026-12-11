// Portada del perfil. Si el jugador eligió una del catálogo se dibuja aquí
// (vectorial, sin imágenes: llega por OTA y se ve nítida a cualquier tamaño);
// si no, su foto subida; y si tampoco, el degradado de su color.
// El catálogo (nombres y retos) viene del backend: profileCoverRules.js.
import React, { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import EventCover, { eventCoverTheme } from './EventCover';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

const W = 320;
const H = 180;

// Números "aleatorios" fijos para que el dibujo no cambie en cada render.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function starPath(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 ? r * 0.45 : r;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return `M${points.join(' L')} Z`;
}

const Background = ({ id, colors, vertical }) => (
  <>
    <Defs>
      <LinearGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2="1">
        {colors.map((color, i) => <Stop key={color + i} offset={i / (colors.length - 1)} stopColor={color} />)}
      </LinearGradient>
    </Defs>
    <Rect width={W} height={H} fill={`url(#${id})`} />
  </>
);

const NetLattice = ({ opacity = 0.14, step = 18 }) => {
  const lines = [];
  for (let x = -H; x <= W; x += step) {
    lines.push(<Line key={`a${x}`} x1={x} y1={0} x2={x + H} y2={H} stroke="#fff" strokeOpacity={opacity} strokeWidth={1} />);
    lines.push(<Line key={`b${x}`} x1={x + H} y1={0} x2={x} y2={H} stroke="#fff" strokeOpacity={opacity} strokeWidth={1} />);
  }
  return <G>{lines}</G>;
};

const ART = {
  CESPED: () => (
    <G>
      {Array.from({ length: 8 }, (_, i) => <Rect key={i} x={i * 40} width={40} height={H} fill={i % 2 ? '#2f8f3a' : '#3aa346'} />)}
      <G stroke="#fff" strokeOpacity={0.6} strokeWidth={2} fill="none">
        <Line x1={160} y1={0} x2={160} y2={H} />
        <Circle cx={160} cy={90} r={34} />
        <Rect x={-2} y={45} width={50} height={90} />
        <Rect x={272} y={45} width={50} height={90} />
      </G>
      <Circle cx={160} cy={90} r={3} fill="#fff" fillOpacity={0.8} />
    </G>
  ),
  NOCHE: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#0b1a3a', '#050913']} vertical />
      <Defs>
        <RadialGradient id={`${id}glow`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#fff" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {[30, 115, 205, 290].map((x) => (
        <G key={x}>
          <Polygon points={`${x},18 ${x - 55},${H} ${x + 55},${H}`} fill="#fff" fillOpacity={0.05} />
          <Circle cx={x} cy={18} r={42} fill={`url(#${id}glow)`} />
          <Circle cx={x} cy={18} r={4} fill="#fff" />
        </G>
      ))}
      <Rect y={142} width={W} height={38} fill="#1f6b2c" fillOpacity={0.85} />
      <Line x1={0} y1={142} x2={W} y2={142} stroke="#fff" strokeOpacity={0.4} strokeWidth={1.5} />
    </G>
  ),
  ATARDECER: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#ff8a00', '#ff2d55', '#3a0d4a']} vertical />
      <Circle cx={160} cy={122} r={52} fill="#ffd9a0" fillOpacity={0.85} />
      <Rect y={140} width={W} height={40} fill="#14051a" />
      <Path d="M100 141 V92 H220 V141" stroke="#14051a" strokeWidth={6} fill="none" />
      <G stroke="#14051a" strokeOpacity={0.5} strokeWidth={1}>
        {Array.from({ length: 9 }, (_, i) => <Line key={`v${i}`} x1={112 + i * 12} y1={95} x2={112 + i * 12} y2={140} />)}
        {Array.from({ length: 4 }, (_, i) => <Line key={`h${i}`} x1={103} y1={104 + i * 11} x2={217} y2={104 + i * 11} />)}
      </G>
    </G>
  ),
  PIZARRA: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#1f3d30', '#11241b']} />
      <G stroke="#fff" strokeOpacity={0.7} strokeWidth={2} fill="none">
        <Rect x={14} y={14} width={292} height={152} rx={2} />
        <Line x1={160} y1={14} x2={160} y2={166} />
        <Circle cx={160} cy={90} r={22} />
        {[[70, 55], [70, 125], [115, 90]].map(([x, y]) => <Circle key={`o${x}${y}`} cx={x} cy={y} r={8} />)}
        {[[215, 60], [215, 120], [255, 90]].map(([x, y]) => (
          <G key={`x${x}${y}`}>
            <Line x1={x - 7} y1={y - 7} x2={x + 7} y2={y + 7} />
            <Line x1={x + 7} y1={y - 7} x2={x - 7} y2={y + 7} />
          </G>
        ))}
        <Path d="M78 55 Q150 20 200 52" strokeDasharray="6 6" />
        <Path d="M192 44 L201 52 L190 58" />
        <Path d="M123 92 Q170 140 240 128" strokeDasharray="6 6" stroke="#ff5a00" strokeOpacity={0.9} />
      </G>
    </G>
  ),
  RED: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#1d1d22', '#0b0b0d']} />
      <Defs>
        <RadialGradient id={`${id}glow`} cx="85%" cy="90%" r="70%">
          <Stop offset="0" stopColor="#ff5a00" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#ff5a00" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={W} height={H} fill={`url(#${id}glow)`} />
      <NetLattice opacity={0.18} />
    </G>
  ),
  ASFALTO: ({ id }) => {
    const rand = seeded(7);
    return (
      <G>
        <Background id={`${id}bg`} colors={['#2e2e33', '#19191c']} />
        {Array.from({ length: 70 }, (_, i) => <Circle key={i} cx={rand() * W} cy={rand() * H} r={0.6 + rand()} fill="#fff" fillOpacity={0.06} />)}
        <G stroke="#ff5a00" strokeOpacity={0.85} strokeWidth={3} fill="none">
          <Rect x={10} y={12} width={300} height={156} />
          <Line x1={160} y1={12} x2={160} y2={168} />
          <Circle cx={160} cy={90} r={26} />
          <Path d="M10 40 A50 50 0 0 1 10 140" />
          <Path d="M310 40 A50 50 0 0 0 310 140" />
        </G>
      </G>
    );
  },

  VESTUARIO: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#ff6a17', '#7a2a00']} vertical />
      {Array.from({ length: 8 }, (_, i) => (
        <G key={i}>
          <Rect x={6 + i * 39} y={10} width={34} height={128} rx={3} fill="#000" fillOpacity={0.22} stroke="#fff" strokeOpacity={0.18} />
          {[0, 1, 2].map((v) => <Line key={v} x1={14 + i * 39} y1={22 + v * 6} x2={32 + i * 39} y2={22 + v * 6} stroke="#fff" strokeOpacity={0.3} strokeWidth={2} />)}
          <Circle cx={34 + i * 39} cy={78} r={2.5} fill="#fff" fillOpacity={0.45} />
        </G>
      ))}
      <Rect x={0} y={150} width={W} height={12} fill="#2b1206" />
      <Rect x={20} y={162} width={8} height={18} fill="#2b1206" />
      <Rect x={292} y={162} width={8} height={18} fill="#2b1206" />
    </G>
  ),
  VETERANO: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#1e2f4f', '#0b1220']} />
      <Polygon points={`0,128 ${W},28 ${W},62 0,162`} fill="#ff5a00" fillOpacity={0.9} />
      <Polygon points={`0,170 ${W},70 ${W},78 0,178`} fill="#fff" fillOpacity={0.35} />
      <SvgText x={300} y={150} fontSize={130} fontWeight="900" fill="#fff" fillOpacity={0.09} textAnchor="end">50</SvgText>
    </G>
  ),
  GOLEADOR: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#2a0a00', '#ff5a00']} />
      <NetLattice opacity={0.2} />
      <Circle cx={232} cy={92} r={40} fill="#2a0a00" fillOpacity={0.55} />
      {[70, 92, 114].map((y, i) => <Line key={y} x1={60 + i * 20} y1={y} x2={180} y2={y} stroke="#fff" strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" />)}
      <Circle cx={232} cy={92} r={26} fill="#fff" />
      <Polygon points="232,82 242,89 238,101 226,101 222,89" fill="#111" />
      <Path d="M232 66 L232 82 M242 89 L256 84 M238 101 L247 113 M226 101 L217 113 M222 89 L208 84" stroke="#111" strokeWidth={1.5} />
    </G>
  ),
  ASISTENTE: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#062a3a', '#0a6f8a']} />
      <G fill="none" strokeWidth={3} strokeLinecap="round">
        <Path d="M30 150 Q120 10 220 100" stroke="#7ee8fa" strokeDasharray="2 10" />
        <Path d="M60 40 Q160 160 290 60" stroke="#fff" strokeOpacity={0.5} strokeDasharray="2 10" />
      </G>
      {[[30, 150], [60, 40]].map(([x, y]) => <Circle key={`${x}`} cx={x} cy={y} r={9} fill="#fff" fillOpacity={0.9} />)}
      {[[220, 100], [290, 60]].map(([x, y]) => <Circle key={`${x}`} cx={x} cy={y} r={11} fill="none" stroke="#7ee8fa" strokeWidth={3} />)}
      <Circle cx={220} cy={100} r={5} fill="#fff" />
    </G>
  ),
  MURALLA: ({ id }) => {
    const rand = seeded(3);
    const bricks = [];
    for (let row = 0; row * 22 < H; row += 1) {
      for (let col = -1; col * 52 < W; col += 1) {
        const x = col * 52 + (row % 2 ? 26 : 0);
        bricks.push(<Rect key={`${row}-${col}`} x={x} y={row * 22} width={50} height={20} rx={2} fill="#4a6ea8" fillOpacity={0.35 + rand() * 0.4} />);
      }
    }
    return (
      <G>
        <Background id={`${id}bg`} colors={['#1c2a44', '#0c1424']} />
        {bricks}
        <Defs>
          <LinearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0c1424" stopOpacity={0} />
            <Stop offset="1" stopColor="#0c1424" stopOpacity={0.7} />
          </LinearGradient>
        </Defs>
        <Rect width={W} height={H} fill={`url(#${id}shade)`} />
      </G>
    );
  },
  MVP: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#3b0f66', '#0a0414']} vertical />
      <Polygon points={`160,-10 80,${H} 240,${H}`} fill="#fff" fillOpacity={0.12} />
      <Polygon points={`160,-10 120,${H} 200,${H}`} fill="#fff" fillOpacity={0.08} />
      <Path d={starPath(160, 104, 30)} fill="#fff" />
      {[[50, 40, 8, 0.7], [90, 120, 5, 0.5], [270, 50, 9, 0.7], [240, 140, 6, 0.5], [30, 150, 4, 0.4], [300, 120, 5, 0.5]].map(([x, y, r, o]) => (
        <Path key={`${x}${y}`} d={starPath(x, y, r)} fill="#fff" fillOpacity={o} />
      ))}
    </G>
  ),
  RACHA: ({ id }) => {
    const flame = (base, height, step, offset) => {
      let d = `M0 ${H} L0 ${base}`;
      for (let x = 0; x < W; x += step) {
        const tip = base - height * (0.6 + 0.4 * Math.abs(Math.sin((x + offset) / 37)));
        d += ` Q${x + step / 4} ${tip} ${x + step / 2} ${base - height * 0.2} Q${x + (step * 3) / 4} ${base} ${x + step} ${base}`;
      }
      return `${d} L${W} ${H} Z`;
    };
    return (
      <G>
        <Background id={`${id}bg`} colors={['#1a0000', '#5a0a00']} vertical />
        <Path d={flame(150, 120, 54, 0)} fill="#ff2d00" />
        <Path d={flame(162, 90, 44, 20)} fill="#ff7a00" />
        <Path d={flame(172, 55, 36, 50)} fill="#ffc06b" />
      </G>
    );
  },
  EL8: ({ id }) => (
    <G>
      <Background id={`${id}bg`} colors={['#0f3d24', '#0a2818']} />
      <G stroke="#fff" strokeOpacity={0.25} strokeWidth={1.5} fill="none">
        <Rect x={12} y={12} width={296} height={156} />
        <Line x1={160} y1={12} x2={160} y2={168} />
        <Circle cx={160} cy={90} r={24} />
      </G>
      <SvgText x={160} y={140} fontSize={150} fontWeight="900" fill="#fff" fillOpacity={0.07} textAnchor="middle">8</SvgText>
      {[[40, 90], [100, 40], [100, 90], [100, 140], [175, 50], [175, 130], [230, 90], [280, 90]].map(([x, y]) => (
        <G key={`${x}${y}`}>
          <Circle cx={x} cy={y} r={10} fill="#fff" />
          <Circle cx={x} cy={y} r={10} fill="none" stroke="#ff5a00" strokeWidth={3} />
        </G>
      ))}
    </G>
  ),
  PREMIO: ({ id }) => {
    const rand = seeded(11);
    const colors = ['#fff', '#ff5a00', '#7ee8fa', '#f15bb5', '#47e891'];
    return (
      <G>
        <Background id={`${id}bg`} colors={['#ff2d55', '#ff5a00', '#2a0a2a']} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (Math.PI * 2 * i) / 12;
          const b = a + Math.PI / 12;
          return <Polygon key={i} points={`160,90 ${160 + 400 * Math.cos(a)},${90 + 400 * Math.sin(a)} ${160 + 400 * Math.cos(b)},${90 + 400 * Math.sin(b)}`} fill="#fff" fillOpacity={0.08} />;
        })}
        {Array.from({ length: 40 }, (_, i) => {
          const x = rand() * W;
          const y = rand() * H;
          return <Rect key={i} x={x} y={y} width={6} height={3} fill={colors[i % colors.length]} fillOpacity={0.85} transform={`rotate(${Math.round(rand() * 180)} ${x} ${y})`} />;
        })}
      </G>
    );
  },
};

// Las portadas "CARD:<clave>" salen del diseño de la carta (EventCover).
export const hasCoverArt = (code) => Boolean(code && (ART[code] || eventCoverTheme(code)));

/** Solo el dibujo de una portada del catálogo (para la portada y las miniaturas). */
function CoverArtBase({ code, style, animated = false, extras = null }) {
  const rawId = useId();
  const id = `cv${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  if (eventCoverTheme(code)) return <EventCover code={code} idBase={id} animated={animated} extras={extras} />;
  const Art = ART[code];
  if (!Art) return null;
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={style}>
      <Art id={id} />
    </Svg>
  );
}
// Memo: la pantalla de editar perfil se renderiza en cada tecla; las portadas no.
export const CoverArt = memo(CoverArtBase);

// Ya no hay portadas con foto: quien no ha elegido ninguna lleva el césped.
export const DEFAULT_COVER = 'CESPED';

/**
 * Portada completa del catálogo (la elegida o la de por defecto). Rellena a su contenedor.
 * extras: datos del jugador para las portadas de edición especial (cover_extras del perfil).
 */
function ProfileCover({ code, extras = null }) {
  const shown = hasCoverArt(code) ? code : DEFAULT_COVER;
  return <View style={StyleSheet.absoluteFill}><CoverArt code={shown} animated extras={shown === code ? extras : null} /></View>;
}

export default memo(ProfileCover);
