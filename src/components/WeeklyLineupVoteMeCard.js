// "¡VÓTAME!" de los nominados al 8 de la semana (1080x1920). Se dibuja en 4
// capas —fondo, titular, carta y pie— que el servidor anima en un vídeo
// (voteMeVideoService.js, mismas medidas en LAYERS). Aquí también se juntan
// para la vista previa. Todo va en píxeles del vídeo y se escala con `k`.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import EquippedPlayerCard from './profile/EquippedPlayerCard';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
// Igual que LAYERS en easyfutbol-backend/src/services/voteMeVideoService.js.
export const LAYERS = {
  bg: { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, top: 0 },
  headline: { width: VIDEO_WIDTH, height: 480, top: 270 },
  card: { width: 780, height: 1060, top: 680 },
  footer: { width: VIDEO_WIDTH, height: 220, top: 1670 },
};

// En la app y en redes va solo el icono; el logo completo es para documentos.
const ICON = require('../../assets/wrapped/logo-orange.png');
const ICON_RATIO = 868 / 544;

export function voteMeMessage(nomination) {
  const label = (nomination?.position_label || '').toLowerCase();
  return `⭐ Estoy nominado a ${label} en El 8 de la semana de EasyFutbol. ¡Entra en la app y vótame antes del miércoles a las 19:00!`;
}

export function BgLayer({ k }) {
  return (
    <View style={{ width: VIDEO_WIDTH * k, height: VIDEO_HEIGHT * k, backgroundColor: '#08090b', overflow: 'hidden', alignItems: 'center' }}>
      <LinearGradient colors={['#2a1003', '#0d0e11', '#08090b']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.glow, { width: 1000 * k, height: 1000 * k, borderRadius: 500 * k, top: 720 * k }]} />
      <Image source={ICON} resizeMode="contain" style={{ width: 200 * k, height: (200 / ICON_RATIO) * k, marginTop: 120 * k }} />
    </View>
  );
}

export function HeadlineLayer({ k, nomination }) {
  const { width, height } = LAYERS.headline;
  return (
    <View style={{ width: width * k, height: height * k, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[styles.kicker, { fontSize: 44 * k, letterSpacing: 8 * k }]}>EL 8 DE LA SEMANA</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.headline, { fontSize: 150 * k, marginTop: 6 * k }]}>
        ¡VÓTAME!
      </Text>
      <View style={[styles.pill, { borderRadius: 60 * k, paddingHorizontal: 44 * k, paddingVertical: 16 * k, marginTop: 18 * k }]}>
        <Text style={[styles.pillText, { fontSize: 48 * k }]}>{`Nominado a ${(nomination.position_label || '').toLowerCase()}`}</Text>
      </View>
    </View>
  );
}

export function CardLayer({ k, nomination }) {
  // La capa es más grande que la carta (600) para que su brillo no se corte en el borde.
  const { width, height } = LAYERS.card;
  return (
    <View style={{ width: width * k, height: height * k, alignItems: 'center', justifyContent: 'center' }}>
      {nomination.card ? (
        // Su carta especial si lleva una puesta; quieta (animated=false) para capturarla bien.
        <EquippedPlayerCard equippedKey={nomination.equipped_card_key} card={nomination.card} name={nomination.name} nickname={nomination.nickname} avatarUrl={nomination.avatar_url} width={600 * k} animated={false} />
      ) : (
        <Text style={[styles.name, { fontSize: 90 * k }]} numberOfLines={2}>{nomination.nickname || nomination.name}</Text>
      )}
    </View>
  );
}

export function FooterLayer({ k }) {
  const { width, height } = LAYERS.footer;
  return (
    <View style={{ width: width * k, height: height * k, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[styles.cta, { fontSize: 54 * k }]}>Vota en la app EasyFutbol</Text>
      <Text style={[styles.link, { fontSize: 42 * k, marginTop: 12 * k }]}>Hasta el miércoles a las 19:00</Text>
    </View>
  );
}

/** Las 4 capas juntas: cómo queda el vídeo al final de la animación. */
export function VoteMePoster({ width, nomination }) {
  const k = width / VIDEO_WIDTH;
  const at = (layer) => ({ position: 'absolute', top: LAYERS[layer].top * k, left: ((VIDEO_WIDTH - LAYERS[layer].width) / 2) * k });
  return (
    <View style={{ width, height: VIDEO_HEIGHT * k, overflow: 'hidden', borderRadius: 14 }}>
      <BgLayer k={k} />
      <View style={at('card')}><CardLayer k={k} nomination={nomination} /></View>
      <View style={at('headline')}><HeadlineLayer k={k} nomination={nomination} /></View>
      <View style={at('footer')}><FooterLayer k={k} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', opacity: 0.2, backgroundColor: '#ff5a00' },
  kicker: { color: '#ff8c4d', fontWeight: '900' },
  headline: { color: '#fff', fontWeight: '900', textAlign: 'center' },
  pill: { backgroundColor: '#ff5a00' },
  pillText: { color: '#fff', fontWeight: '900' },
  name: { color: '#fff', fontWeight: '900', textAlign: 'center' },
  cta: { color: '#fff', fontWeight: '800' },
  link: { color: '#ff5a00', fontWeight: '800' },
});
