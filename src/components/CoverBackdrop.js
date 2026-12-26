// Fondo de las pantallas principales.
// - Si el jugador ha elegido portada: sus colores con elementos gráficos comunes
//   (líneas, anillos, brillo y logo) sin letras ni iconos, a pantalla completa.
// - Si no: el fondo de EasyFutbol, negro con brillo naranja y el logo grande.
// Todo quieto (sin animación) para no gastar batería detrás del contenido.
import React, { memo, useEffect, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop } from 'react-native-svg';
import { eventCoverTheme } from './profile/EventCover';
import { paintedTheme } from '../utils/plusTint';
import { getCover, loadCover, refreshCover, subscribeCover } from '../utils/coverTheme';

const BASE = '#0b0b0d';
const LOGO = require('../../assets/wrapped/logo-orange.png');
const LOGO_WHITE = require('../../assets/wrapped/logo-white.png');
const LOGO_RATIO = 544 / 868;

// Colores de fondo de las portadas del catálogo (los mismos que en ProfileCover.js).
const CATALOG_BG = {
  CESPED: { colors: ['#3aa346', '#2f8f3a'], stripes: ['#3aa346', '#2f8f3a'] },
  NOCHE: { colors: ['#0b1a3a', '#050913'], glow: '#3a6bd6' },
  ATARDECER: { colors: ['#ff8a00', '#ff2d55', '#3a0d4a'] },
  PIZARRA: { colors: ['#1f3d30', '#11241b'], glow: '#3f8a66' },
  RED: { colors: ['#1d1d22', '#0b0b0d'], glow: '#5a5a66' },
  ASFALTO: { colors: ['#2e2e33', '#19191c'], glow: '#6a6a74' },
  VESTUARIO: { colors: ['#ff6a17', '#7a2a00'] },
  VETERANO: { colors: ['#1e2f4f', '#0b1220'], glow: '#4a6fae' },
  GOLEADOR: { colors: ['#ff5a00', '#2a0a00'] },
  ASISTENTE: { colors: ['#0a6f8a', '#062a3a'] },
  MURALLA: { colors: ['#1c2a44', '#0c1424'], glow: '#4a6aa6' },
  MVP: { colors: ['#3b0f66', '#0a0414'], glow: '#8a3cff' },
  RACHA: { colors: ['#5a0a00', '#1a0000'], glow: '#ff3d00' },
  EL8: { colors: ['#0f3d24', '#0a2818'], glow: '#2fae66' },
  PREMIO: { colors: ['#ff2d55', '#ff5a00', '#2a0a2a'] },
};

/** Solo los colores de fondo de una portada, o null si no hay portada válida. */
function coverPalette({ code, extras } = {}) {
  if (!code) return null;
  if (CATALOG_BG[code]) return CATALOG_BG[code];
  const theme = paintedTheme(eventCoverTheme(code), extras);
  if (!theme?.base) return null;
  return { colors: [theme.base[0], theme.base[1], theme.base[2]], glow: theme.accent };
}

function useCover() {
  const [cover, setCoverState] = useState(getCover);
  useEffect(() => {
    loadCover().then((c) => setCoverState(c)).catch(() => {});
    refreshCover();
    return subscribeCover(setCoverState);
  }, []);
  return cover;
}

function BrandBackdrop({ width }) {
  const logoWidth = width * 1.1;
  return (
    <>
      <LinearGradient
        colors={['rgba(255,90,0,0.32)', 'rgba(255,90,0,0.08)', 'rgba(255,90,0,0)']}
        locations={[0, 0.35, 0.7]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.2, y: 0.8 }}
        style={StyleSheet.absoluteFill}
      />
      <Image
        source={LOGO}
        resizeMode="contain"
        style={[styles.logo, { width: logoWidth, height: logoWidth * LOGO_RATIO, right: -width * 0.3, top: width * 0.05 }]}
      />
    </>
  );
}

// Elementos gráficos comunes (sin letras ni iconos), teñidos con el acento de la portada:
// líneas diagonales, anillos concéntricos, un brillo y la silueta del logo.
function PaletteBackdrop({ palette, width, height }) {
  const accent = palette.glow || palette.colors[0];
  const cx = width * 0.88;
  const cy = height * 0.1;
  const step = 22;
  const lines = [];
  for (let x = -height; x < width; x += step) lines.push(x);
  const rings = Array.from({ length: 14 }, (_, i) => 36 + i * 26);
  const logoWidth = width * 0.95;
  return (
    <>
      {palette.stripes ? (
        <View style={[StyleSheet.absoluteFill, styles.stripes]}>
          {Array.from({ length: 8 }, (_, i) => <View key={i} style={[styles.stripe, { backgroundColor: palette.stripes[i % 2] }]} />)}
        </View>
      ) : (
        <LinearGradient colors={palette.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="cbGlow" cx={cx} cy={cy} r={width * 0.9} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={accent} stopOpacity={0.55} />
            <Stop offset="0.45" stopColor={accent} stopOpacity={0.12} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#cbGlow)" />
        {lines.map((x) => (
          <Line key={x} x1={x} y1={height * 0.55} x2={x + height * 0.55} y2={0} stroke="#fff" strokeOpacity={0.035} strokeWidth={6} />
        ))}
        {rings.map((r, i) => (
          <Circle key={r} cx={cx} cy={cy} r={r} stroke={accent} strokeOpacity={0.22 - i * 0.014} strokeWidth={1} fill="none" />
        ))}
        <Circle cx={width * 0.18} cy={height * 0.26} r={3} fill={accent} fillOpacity={0.6} />
        <Circle cx={width * 0.62} cy={height * 0.05} r={2} fill="#fff" fillOpacity={0.5} />
        <Circle cx={width * 0.4} cy={height * 0.31} r={2.5} fill={accent} fillOpacity={0.45} />
      </Svg>
      <Image
        source={LOGO_WHITE}
        resizeMode="contain"
        style={[styles.logo, { tintColor: accent, opacity: 0.2, width: logoWidth, height: logoWidth * LOGO_RATIO, right: -width * 0.3, top: height * 0.06 }]}
      />
      {/* Oscurece hacia abajo para que el contenido se lea bien */}
      <LinearGradient
        colors={['rgba(11,11,13,0.1)', 'rgba(11,11,13,0.55)', 'rgba(11,11,13,0.92)']}
        locations={[0, 0.42, 0.8]}
        style={StyleSheet.absoluteFill}
      />
    </>
  );
}

function CoverBackdrop() {
  const cover = useCover();
  const { width, height } = useWindowDimensions();
  const palette = coverPalette(cover || undefined);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.base]}>
      {palette ? <PaletteBackdrop palette={palette} width={width} height={height} /> : <BrandBackdrop width={width} />}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: BASE },
  stripes: { flexDirection: 'row' },
  stripe: { flex: 1 },
  logo: { position: 'absolute', opacity: 0.12, transform: [{ rotate: '-12deg' }] },
});

export default memo(CoverBackdrop);
