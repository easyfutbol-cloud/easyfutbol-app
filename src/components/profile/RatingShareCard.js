// Historia de Instagram (1080x1920) cuando sube tu media tras un partido:
// tu carta, "66 → 68" y, si subes de rango, el rango nuevo. Solo se ofrece
// cuando la media sube o se estrena (nunca para enseñar una bajada).
// Todo se dibuja en píxeles de la tarjeta y se escala con `k`, como el resto.
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';
import PlayerCard from './PlayerCard';
import { CARD_TIERS } from '../../utils/profileTheme';

const APP_LOGO = require('../../../assets/Logo.png');
const TIER_NAMES = { bronze: 'BRONCE', silver: 'PLATA', gold: 'ORO', elite: 'ÉLITE' };

/** Titular de la historia según lo que ha pasado. Exportado para los tests. */
export function ratingShareHeadline(progress) {
  if (!progress?.after) return null;
  if (progress.unlocked) return '¡ESTRENO MEDIA!';
  if (progress.tier_up) return `¡SUBO A ${TIER_NAMES[progress.after.tier] || progress.after.tier}!`;
  if (progress.went_up) return '¡MI MEDIA SUBE!';
  return null;
}

export function RatingCard({ cardRef, cardWidth, progress, name, nickname, avatarUrl, shirtNumber }) {
  const [width, setWidth] = useState(0);
  const k = width / CARD_WIDTH;
  const after = progress.after;
  const tier = CARD_TIERS[after.tier] || CARD_TIERS.bronze;
  const headline = ratingShareHeadline(progress);
  const delta = progress.unlocked ? null : after.overall - progress.before.overall;

  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <LinearGradient colors={['#1d1208', '#0d0e11', '#08090b']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 120 * k, paddingHorizontal: 80 * k }}>
          <View style={[styles.glow, { backgroundColor: tier.glow, width: 1000 * k, height: 1000 * k, borderRadius: 500 * k, top: 420 * k }]} />

          <View style={[styles.brand, { gap: 18 * k }]}>
            <Image source={APP_LOGO} style={{ width: 70 * k, height: 70 * k, borderRadius: 16 * k }} />
            <Text style={[styles.brandText, { fontSize: 40 * k, letterSpacing: 6 * k }]}>EASYFUTBOL</Text>
          </View>

          {/* El padding deja sitio al brillo: sin él iOS lo recorta y se ve un recuadro. */}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={[styles.headline, { color: progress.tier_up || progress.unlocked ? tier.rim[0] : '#fff', fontSize: 110 * k, marginTop: 90 * k - 40 * k, marginHorizontal: -40 * k, marginBottom: -40 * k, padding: 40 * k, textShadowColor: tier.glow, textShadowRadius: 30 * k }]}
          >
            {headline}
          </Text>

          <View style={{ marginTop: 70 * k }}>
            <PlayerCard card={after} name={name} nickname={nickname} avatarUrl={avatarUrl} shirtNumber={shirtNumber} width={620 * k} />
          </View>

          {delta !== null && delta > 0 ? (
            <View style={[styles.change, { marginTop: 70 * k, gap: 28 * k }]}>
              <Text style={[styles.from, { fontSize: 90 * k }]}>{progress.before.overall}</Text>
              <Text style={[styles.arrow, { fontSize: 80 * k }]}>→</Text>
              <Text style={[styles.to, { fontSize: 120 * k }]}>{after.overall}</Text>
              <View style={[styles.plus, { borderRadius: 60 * k, paddingHorizontal: 30 * k, paddingVertical: 10 * k }]}>
                <Text style={[styles.plusText, { fontSize: 56 * k }]}>{`+${delta}`}</Text>
              </View>
            </View>
          ) : null}

          <View style={{ flex: 1 }} />
          <Text style={[styles.cta, { fontSize: 46 * k }]}>¿Te echas un partido?</Text>
          <Text style={[styles.link, { fontSize: 36 * k, marginTop: 12 * k, marginBottom: 110 * k }]}>easyfutbol.es</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function RatingShareModal({ visible, onClose, progress, ...cardProps }) {
  if (!ratingShareHeadline(progress)) return null;
  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      title="Comparte tu carta"
      dialogTitle="Compartir mi carta"
      fallbackMessage={`⚽ ${ratingShareHeadline(progress)} Ya tengo un ${progress.after.overall} de media en EasyFutbol`}
      renderCard={(cardRef, cardWidth) => <RatingCard cardRef={cardRef} cardWidth={cardWidth} progress={progress} {...cardProps} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090b', overflow: 'hidden' },
  glow: { position: 'absolute', opacity: 0.16 },
  brand: { flexDirection: 'row', alignItems: 'center' },
  brandText: { color: '#fff', fontWeight: '900' },
  headline: { fontWeight: '900', textAlign: 'center', textShadowOffset: { width: 0, height: 0 } },
  change: { flexDirection: 'row', alignItems: 'center' },
  from: { color: '#8d9097', fontWeight: '900' },
  arrow: { color: '#8d9097', fontWeight: '900' },
  to: { color: '#fff', fontWeight: '900' },
  plus: { backgroundColor: '#1f9d55' },
  plusText: { color: '#fff', fontWeight: '900' },
  cta: { color: '#fff', fontWeight: '800' },
  link: { color: '#ff5a00', fontWeight: '800' },
});
