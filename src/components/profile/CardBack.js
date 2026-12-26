// Reverso de la carta: el mismo escudo y colores que el anverso, con el icono,
// el nombre y unos pocos números grandes. Sin animación propia.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { paintedTheme } from '../../utils/plusTint';
import { CARD_TIERS } from '../../utils/profileTheme';
import { CARD_RATIO, INNER, SHIELD } from './PlayerCard';

const LOGO = require('../../../assets/Logo.png');
const CLASSIC_BASE = ['#5a1d05', '#1c0a04', '#050505'];

// back: { rows: [{ value, label }] (hasta 4), line, title } — ver utils/cardBack.js
export default function CardBack({ theme: baseTheme, card, name, back, width = 230 }) {
  const theme = paintedTheme(baseTheme, card);
  const u = width / 200;
  const tier = CARD_TIERS[card?.tier] || CARD_TIERS.bronze;
  const rim = theme?.rim || tier.rim;
  const base = theme?.base || CLASSIC_BASE;
  const accent = theme?.accent || '#ff8a3d';
  const rows = back?.rows || [];
  const pairs = [rows.slice(0, 2), rows.slice(2, 4)].filter((pair) => pair.length);
  const id = `cb-${theme?.key || card?.tier || 'bronze'}`;

  return (
    <View style={{ width, height: width * CARD_RATIO, alignSelf: 'center' }}>
      <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${id}-rim`} x1="1" y1="0" x2="0" y2="1">
            {rim.map((color, i) => <Stop key={i} offset={i / (rim.length - 1)} stopColor={color} />)}
          </LinearGradient>
          <RadialGradient id={`${id}-base`} cx="50%" cy="22%" r="85%">
            <Stop offset="0" stopColor={base[0]} />
            <Stop offset="0.5" stopColor={base[1]} />
            <Stop offset="1" stopColor={base[2]} />
          </RadialGradient>
          <LinearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={accent} stopOpacity="0" />
            <Stop offset="0.5" stopColor={accent} stopOpacity="1" />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </LinearGradient>
          <ClipPath id={`${id}-clip`}><Path d={INNER} /></ClipPath>
        </Defs>
        <Path d={SHIELD} fill={`url(#${id}-rim)`} />
        <Path d={INNER} fill={`url(#${id}-base)`} />
        <G clipPath={`url(#${id}-clip)`}>
          <Rect x="0" y="0" width="200" height="290" fill="#000" opacity="0.28" />
          {/* Trama fina de rombos, como el reverso de un naipe */}
          {Array.from({ length: 20 }, (_, i) => (
            <G key={i} stroke={accent} strokeWidth="0.5" strokeOpacity="0.13">
              <Path d={`M${i * 24 - 270} 0 L${i * 24 + 20} 290`} />
              <Path d={`M${i * 24 + 20} 0 L${i * 24 - 270} 290`} />
            </G>
          ))}
          <Rect x="26" y="119" width="148" height="1" fill={`url(#${id}-line)`} />
          <Rect x="26" y="217" width="148" height="1" fill={`url(#${id}-line)`} />
        </G>
        <Path d={INNER} fill="none" stroke={rim[1]} strokeOpacity="0.7" strokeWidth="0.8" />
      </Svg>

      {theme?.icon ? (
        <View style={[styles.center, { top: 118 * u, height: 100 * u }]}>
          <MaterialCommunityIcons name={theme.icon} size={96 * u} color={accent} style={{ opacity: 0.1 }} />
        </View>
      ) : null}

      <View style={[styles.center, { top: 30 * u }]}>
        <View style={{ width: 52 * u, height: 52 * u, borderRadius: 14 * u, borderWidth: 1.2 * u, borderColor: rim[1], overflow: 'hidden', backgroundColor: '#000' }}>
          <Image source={LOGO} style={styles.logo} resizeMode="contain" />
        </View>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.text, { top: 90 * u, left: 20 * u, right: 20 * u, fontSize: 18 * u, color: '#fff', letterSpacing: 0.6 * u }]}>{String(name || '').toUpperCase()}</Text>

      <View style={{ position: 'absolute', left: 18 * u, right: 18 * u, top: 122 * u, height: 94 * u, justifyContent: 'space-evenly' }}>
        {pairs.map((pair, index) => (
          <View key={index} style={styles.pair}>
            {pair.map((item) => (
              <View key={item.label} style={styles.stat}>
                <Text style={[styles.value, { fontSize: 25 * u, lineHeight: 28 * u }]}>{item.value}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.label, { fontSize: 7.5 * u, color: accent }]}>{item.label.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>

      {back?.title ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.text, { top: 225 * u, left: 26 * u, right: 26 * u, fontSize: 9.5 * u, color: accent }]}>{back.title}</Text> : null}
      {back?.line ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.text, { top: (back?.title ? 239 : 230) * u, left: 38 * u, right: 38 * u, fontSize: 7.5 * u, color: '#fff', opacity: 0.85 }]}>{back.line}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '100%', height: '100%' },
  text: { position: 'absolute', textAlign: 'center', fontWeight: '900' },
  pair: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  value: { color: '#fff', fontWeight: '900' },
  label: { fontWeight: '900', letterSpacing: 0.4, marginTop: 1 },
});
