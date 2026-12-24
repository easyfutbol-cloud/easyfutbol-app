// Adornos de la carta de Navidad: ramas de abeto, orla de rayas, bola y nieve.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const ICON_WHITE = require('../../../assets/wrapped/logo-white.png');
export const XMAS = { pine: '#14503a', pineDark: '#0c3527', needle: '#1f6b4c', needleLight: '#3b8c66', gold: '#d9a441', orange: '#ff5a00', paper: '#fbf6ec' };

// Rama desde (x, y) hacia `angle` (grados), con agujas a los dos lados que se
// acortan hacia la punta.
function branch(x, y, angle, length, needle) {
  const a = (angle * Math.PI) / 180;
  const n = Math.round(length / 3.4);
  let dark = '';
  let light = '';
  for (let i = 0; i <= n; i += 1) {
    const k = i / n;
    const px = x + Math.cos(a) * length * k;
    const py = y + Math.sin(a) * length * k;
    const size = needle * (1 - k * 0.6);
    [-1, 1].forEach((side) => {
      const b = a + side * (0.75 - k * 0.25);
      const line = `M${px.toFixed(1)} ${py.toFixed(1)}L${(px + Math.cos(b) * size).toFixed(1)} ${(py + Math.sin(b) * size).toFixed(1)}`;
      if ((i + (side > 0 ? 1 : 0)) % 3 === 0) light += line; else dark += line;
    });
  }
  return { stem: `M${x} ${y}L${(x + Math.cos(a) * length).toFixed(1)} ${(y + Math.sin(a) * length).toFixed(1)}`, dark, light };
}

function Branches({ items }) {
  return items.map((b) => (
    <G key={b.stem} fill="none" strokeLinecap="round">
      <Path d={b.stem} stroke="#5b4028" strokeWidth={1.8} />
      <Path d={b.dark} stroke={XMAS.needle} strokeWidth={1.7} />
      <Path d={b.light} stroke={XMAS.needleLight} strokeWidth={1.5} />
    </G>
  ));
}
const Berry = ({ x, y, r = 4 }) => <><Circle cx={x} cy={y} r={r} fill="#e04e00" /><Circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.3} fill="#ffd2b8" /></>;

const GARLAND = [
  branch(150, 12, 170, 74, 15), branch(150, 12, 10, 74, 15), branch(150, 10, 152, 52, 14), branch(150, 10, 28, 52, 14),
  branch(150, 8, 187, 60, 12), branch(150, 8, -7, 60, 12),
];
/** Cabecera de la hoja: ramas con bayas y una bola naranja con el icono. */
export function LetterHeader({ width }) {
  const u = width / 300;
  return (
    <View style={{ width, height: 92 * u }}>
      <Svg width={width} height={92 * u} viewBox="0 0 300 92">
        <Defs>
          <RadialGradient id="bauble" cx="0.36" cy="0.3" r="0.8">
            <Stop offset="0" stopColor="#ff9a5c" /><Stop offset="0.45" stopColor={XMAS.orange} /><Stop offset="1" stopColor="#b83f00" />
          </RadialGradient>
        </Defs>
        <Branches items={GARLAND} />
        <Path d="M150 12V34" stroke={XMAS.gold} strokeWidth="1.4" />
        <Rect x="145.5" y="31" width="9" height="6" rx="1.5" fill={XMAS.gold} />
        <Circle cx="150" cy="62" r="26" fill="url(#bauble)" />
        <Berry x={138} y={13} /><Berry x={162} y={13} /><Berry x={150} y={8} r={4.6} />
        <Berry x={101} y={25} r={3} /><Berry x={199} y={25} r={3} />
      </Svg>
      <Image source={ICON_WHITE} resizeMode="contain" style={{ position: 'absolute', left: 133 * u, top: 46 * u, width: 34 * u, height: 32 * u }} />
    </View>
  );
}

const SPRIG = [branch(60, 30, 197, 50, 13), branch(60, 30, -17, 50, 13), branch(60, 30, 163, 44, 12), branch(60, 30, 17, 44, 12)];
/** Ramita que va debajo del lacre del sobre. */
export function SealSprig({ width }) {
  return <Svg width={width} height={width / 2} viewBox="0 0 120 60"><Branches items={SPRIG} /><Berry x={24} y={27} r={3.2} /><Berry x={96} y={33} r={3.2} /></Svg>;
}

/** Orla de rayas naranjas y verdes, como los sobres de correo de antes. */
export function StripeBorder({ width, height, band = 8 }) {
  const { orange, green } = useMemo(() => {
    const step = 14;
    const out = { orange: '', green: '' };
    for (let x = -height, i = 0; x < width; x += step * 2, i += 1) {
      const d = `M${x} ${height}L${x + height} 0H${x + height + step}L${x + step} ${height}Z`;
      if (i % 2) out.orange += d; else out.green += d;
    }
    return out;
  }, [width, height]);
  if (!width || !height) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Path d={orange} fill={XMAS.orange} /><Path d={green} fill={XMAS.pine} />
        <Rect x={band} y={band} width={width - band * 2} height={height - band * 2} rx="3" fill={XMAS.paper} />
      </Svg>
    </View>
  );
}

const FLAKES = 22;
/** Nieve suave de fondo, en capas nativas. */
export function Snow({ width, height }) {
  const clock = useRef(new Animated.Value(0)).current;
  // Posiciones fijas repartidas: cada copo baja un número entero de vueltas para que el bucle no salte.
  const flakes = useMemo(() => Array.from({ length: FLAKES }, (_, i) => ({
    left: ((i * 0.618) % 1) * width, start: (i * i * 0.137 + i * 0.53) % 1, size: 2 + (i % 4), turns: 1 + (i % 2), opacity: 0.25 + (i % 3) * 0.18,
  })), [width]);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(clock, { toValue: 1, duration: 22000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [clock]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flakes.map((f, i) => {
        const travel = height + 20;
        return (
          <Animated.View key={i} style={{
            position: 'absolute', left: f.left, top: -10, width: f.size, height: f.size, borderRadius: f.size, backgroundColor: '#fff', opacity: f.opacity,
            transform: [{ translateY: Animated.modulo(Animated.add(Animated.multiply(clock, f.turns * travel), f.start * travel), travel) }],
          }} />
        );
      })}
    </View>
  );
}

/** El sobre en pequeño, para el botón de la cabecera de Inicio. */
export function MiniEnvelope({ width = 27 }) {
  return (
    <Svg width={width} height={(width * 20) / 28} viewBox="0 0 28 20">
      <Rect x="0.7" y="0.7" width="26.6" height="18.6" rx="2.6" fill="#1f6f52" stroke={XMAS.gold} strokeWidth="1.3" />
      <Path d="M1.6 1.8L14 11.4L26.4 1.8" fill="none" stroke={XMAS.gold} strokeWidth="1.3" strokeLinejoin="round" />
      <Circle cx="14" cy="11" r="4.3" fill={XMAS.orange} />
    </Svg>
  );
}
