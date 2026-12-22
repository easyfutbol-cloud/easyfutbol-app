// El sobre cerrado, con la marca: aluminio negro, sellado naranja y el icono de
// EasyFutbol en grande sobre las líneas del campo. Va en dos piezas (la tira de
// arriba y el cuerpo) para poder rasgarlo; el dibujo continúa de una a otra.
import React from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient as Shine } from 'expo-linear-gradient';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const ICON = require('../../../assets/wrapped/logo-orange.png');
export const PACK_ORANGE = '#ff5a00';
export const PACK_RATIO = 290 / 200;
/** Altura del corte, en unidades del dibujo (200x290). */
export const CUT_Y = 48;

// Contorno: dientes finos arriba y abajo, y costados que se estrechan un poco
// en el centro, como una bolsa de aluminio sellada.
const TEETH = 32;
const STEP = 188 / TEETH;
const top = Array.from({ length: TEETH }, (_, i) => `L${6 + (i + 0.5) * STEP} 3 L${6 + (i + 1) * STEP} 7`).join(' ');
const bottom = Array.from({ length: TEETH }, (_, i) => `L${194 - (i + 0.5) * STEP} 287 L${194 - (i + 1) * STEP} 283`).join(' ');
const STRIP = `M6 7 ${top} L194 30 Q191.5 34 191 ${CUT_Y} L9 ${CUT_Y} Q8.5 34 6 30 Z`;
const BODY = `M9 ${CUT_Y} L191 ${CUT_Y} Q188 150 191 246 Q191.5 258 194 262 L194 283 ${bottom} L6 262 Q8.5 258 9 246 Q12 150 9 ${CUT_Y} Z`;
const RIDGES = Array.from({ length: 47 }, (_, i) => 8 + i * 4);
const CRIMPS = { strip: [0, 30], body: [260, 30] };

// Colores del foil: la marca, o amatista para la carta Plus.
const TONES = {
  brand: { foil: ['#2c2d32', '#141518', '#060607'], seal: ['#d94b00', '#ff7a2e', PACK_ORANGE, '#ff6d1a', '#c24200'], line: PACK_ORANGE, title: 'CARTA NUEVA' },
  plus: { foil: ['#4a2e70', '#24133b', '#0c0616'], seal: ['#7d6ca3', '#ede6fa', '#cdbfe8', '#d8ccf2', '#7d6ca3'], line: '#cdbfe8', tint: '#ede6fa', title: 'CARTA PLUS' },
};

// piece: 'strip' | 'body' | undefined (entero, para el hueco del álbum).
// shine: valor animado 0→1 que pasa un brillo por el foil.
export default function PackArt({ width, piece, shine, tone = 'brand' }) {
  const t = TONES[tone];
  const u = width / 200;
  const id = `pack-${tone}-${piece || 'all'}`;
  const url = (name) => `url(#${id}-${name})`;
  const pieces = piece ? [piece] : ['strip', 'body'];
  return (
    <View style={{ width, height: width * PACK_RATIO }}>
      <Svg width={width} height={width * PACK_RATIO} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`${id}-foil`} gradientUnits="userSpaceOnUse" cx="100" cy="136" r="170">
            <Stop offset="0" stopColor={t.foil[0]} />
            <Stop offset="0.5" stopColor={t.foil[1]} />
            <Stop offset="1" stopColor={t.foil[2]} />
          </RadialGradient>
          <LinearGradient id={`${id}-orange`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="0">
            <Stop offset="0" stopColor={t.seal[0]} />
            <Stop offset="0.22" stopColor={t.seal[1]} />
            <Stop offset="0.5" stopColor={t.seal[2]} />
            <Stop offset="0.8" stopColor={t.seal[3]} />
            <Stop offset="1" stopColor={t.seal[4]} />
          </LinearGradient>
          {/* Volumen: los costados caen en sombra y el centro queda abombado */}
          <LinearGradient id={`${id}-volume`} gradientUnits="userSpaceOnUse" x1="6" y1="0" x2="194" y2="0">
            <Stop offset="0" stopColor="#000" stopOpacity="0.5" />
            <Stop offset="0.06" stopColor="#fff" stopOpacity="0.2" />
            <Stop offset="0.16" stopColor="#fff" stopOpacity="0" />
            <Stop offset="0.86" stopColor="#fff" stopOpacity="0" />
            <Stop offset="0.95" stopColor="#fff" stopOpacity="0.12" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.5" />
          </LinearGradient>
          {pieces.map((name) => <ClipPath key={name} id={`${id}-${name}`}><Path d={name === 'strip' ? STRIP : BODY} /></ClipPath>)}
        </Defs>

        {pieces.map((name) => {
          const [crimpY, crimpH] = CRIMPS[name];
          return (
            <G key={name} clipPath={url(name)}>
              <Rect x="0" y="0" width="200" height="290" fill={url('foil')} />
              {/* Las líneas del campo, en tono sobre tono */}
              <G fill="none" stroke={t.line} strokeOpacity="0.34" strokeWidth="1.6">
                <Circle cx="100" cy="132" r="66" />
                <Path d="M0 132 H34 M166 132 H200" />
                <Path d="M52 30 V46 H148 V30" />
                <Path d="M52 260 V246 H148 V260" />
              </G>
              {/* Reflejos diagonales del plástico */}
              <Path d="M-10 128 L128 -10 L168 -10 L-10 168 Z" fill="#fff" opacity="0.06" />
              <Path d="M70 300 L210 160 L210 176 L86 300 Z" fill="#fff" opacity="0.08" />
              {/* Sellado térmico naranja con estrías */}
              <Rect x="0" y={crimpY} width="200" height={crimpH} fill={url('orange')} />
              {RIDGES.map((x) => <Rect key={x} x={x} y={crimpY} width="1.5" height={crimpH} fill="#000" opacity="0.2" />)}
              {RIDGES.map((x) => <Rect key={`l${x}`} x={x + 2} y={crimpY} width="0.8" height={crimpH} fill="#fff" opacity="0.28" />)}
              <Rect x="0" y={name === 'strip' ? 30 : 258} width="200" height="2" fill="#000" opacity="0.5" />
              {name === 'strip' ? <Path d={`M10 ${CUT_Y - 0.7} H190`} stroke="#fff" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 3" /> : null}
              <Rect x="0" y="0" width="200" height="290" fill={url('volume')} />
            </G>
          );
        })}
      </Svg>

      {piece !== 'strip' ? (
        <>
          <View style={[styles.center, { top: 72 * u }]}>
            <Image source={ICON} tintColor={t.tint} resizeMode="contain" style={{ width: 128 * u, height: 120 * u }} />
          </View>
          <Text style={[styles.title, { top: 209 * u, fontSize: 21 * u }]}>{t.title}</Text>
        </>
      ) : null}

      {shine ? (
        <View pointerEvents="none" style={{ position: 'absolute', overflow: 'hidden', left: 9 * u, right: 9 * u, top: (piece === 'body' ? CUT_Y : 7) * u, height: (piece === 'body' ? 235 : CUT_Y - 7) * u }}>
          <Animated.View style={{ position: 'absolute', top: (piece === 'body' ? -60 - CUT_Y : -67) * u, width: 70 * u, height: 400 * u, transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-170 * u, 280 * u] }) }, { rotate: '24deg' }] }}>
            <Shine colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.32)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  title: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: '#fff', fontWeight: '900' },
});
