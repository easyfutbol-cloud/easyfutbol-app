import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';

const LOGO_WHITE = require('../../../assets/wrapped/logo-white.png');
const LOGO_ORANGE = require('../../../assets/wrapped/logo-orange.png');
const LOGO_RATIO = 868 / 544;
const ORANGE = '#ff5a00';

const fmt = (value) => Number(value || 0).toLocaleString('es-ES');
const firstName = (name) => String(name || 'Jugador').trim().split(/\s+/)[0];

// Resumen de la comunidad para historias (1080x1920), con "mi parte" si el
// jugador jugó este año. Se dibuja en píxeles de tarjeta escalados por `k`.
export function CommunityWrappedCard({ cardRef, cardWidth, data, sedeName }) {
  const [width, setWidth] = useState(0);
  const k = width / CARD_WIDTH;
  const totals = data?.totals || {};
  const stats = [
    { label: 'Partidos', value: totals.matches },
    { label: 'Jugadores', value: totals.players },
    { label: 'Goles', value: totals.goals },
    { label: 'Horas de fútbol', value: totals.hours },
  ];
  const scorer = data?.leaders?.goals?.[0];
  const facts = [
    data?.best_month ? ['Mes con más fútbol', data.best_month.label] : null,
    scorer ? ['Pichichi', `${firstName(scorer.name)} · ${fmt(scorer.value)}`] : null,
    data?.habits?.favorite_weekday ? ['Nuestro día', data.habits.favorite_weekday.day] : null,
    data?.you ? ['Mi parte', `${fmt(data.you.matches)} partidos`] : null,
  ].filter(Boolean);

  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <LinearGradient colors={['#FF7A1F', '#FF5A00', '#C24400', '#000000']} locations={[0, 0.22, 0.38, 0.62]} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <Image source={LOGO_ORANGE} resizeMode="contain" style={{ position: 'absolute', width: 1000 * k, height: (1000 * k) / LOGO_RATIO, right: -260 * k, bottom: 120 * k, opacity: 0.1 }} />
      ) : null}
      {width > 0 ? (
        <View style={{ flex: 1, paddingTop: 110 * k, paddingHorizontal: 90 * k }}>
          <View style={[styles.row, { gap: 18 * k }]}>
            <Image source={LOGO_WHITE} resizeMode="contain" style={{ width: 120 * k, height: (120 * k) / LOGO_RATIO }} />
            <Text style={[styles.white, { fontSize: 46 * k, letterSpacing: 7 * k }]}>EASYFUTBOL</Text>
            <View style={{ flex: 1 }} />
            <View style={{ borderWidth: 4 * k, borderColor: '#fff', borderRadius: 30 * k, paddingHorizontal: 22 * k, paddingVertical: 8 * k }}>
              <Text style={[styles.white, { fontSize: 30 * k, letterSpacing: 3 * k }]}>WRAPPED {data?.year || ''}</Text>
            </View>
          </View>

          <Text style={[styles.white, { fontSize: 44 * k, marginTop: 80 * k, letterSpacing: 4 * k }]}>
            {sedeName ? `EASYFUTBOL ${sedeName.toUpperCase()}` : 'LA COMUNIDAD'} EN {data?.year || ''}
          </Text>
          <Text numberOfLines={2} adjustsFontSizeToFit style={[styles.headline, { fontSize: 110 * k, lineHeight: 118 * k, marginTop: 20 * k }]}>
            Un año jugando juntos
          </Text>

          <View style={[styles.grid, { marginTop: 70 * k, gap: 24 * k }]}>
            {stats.map((stat) => (
              <View key={stat.label} style={[styles.stat, { borderRadius: 40 * k, paddingVertical: 40 * k, borderWidth: 2 * k }]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.statValue, { fontSize: 120 * k }]}>{fmt(stat.value)}</Text>
                <Text style={[styles.statLabel, { fontSize: 28 * k, letterSpacing: 3 * k }]}>{stat.label.toUpperCase()}</Text>
              </View>
            ))}
          </View>

          <View style={{ marginTop: 60 * k, gap: 22 * k }}>
            {facts.map(([label, value]) => (
              <View key={label} style={[styles.fact, { paddingBottom: 18 * k, borderBottomWidth: 2 * k }]}>
                <Text style={[styles.factLabel, { fontSize: 40 * k }]}>{label}</Text>
                <Text numberOfLines={1} style={[styles.factValue, { fontSize: 48 * k }]}>{value}</Text>
              </View>
            ))}
          </View>

          <View style={{ flex: 1 }} />
          <Text style={[styles.cta, { fontSize: 44 * k, marginBottom: 110 * k }]}>¿Jugaste con nosotros? Mira tu año en la app</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function CommunityWrappedShareModal({ visible, onClose, data, sedeName }) {
  const totals = data?.totals || {};
  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      title={`El ${data?.year || ''} de la comunidad`}
      dialogTitle="Compartir el año de EasyFutbol"
      fallbackMessage={`⚽ En ${data?.year || ''} jugamos ${fmt(totals.matches)} partidos entre ${fmt(totals.players)} jugadores en EasyFutbol. ¿Te vienes?`}
      renderCard={(cardRef, cardWidth) => <CommunityWrappedCard cardRef={cardRef} cardWidth={cardWidth} data={data} sedeName={sedeName} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090b', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  white: { color: '#fff', fontWeight: '900' },
  headline: { color: '#000', fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: { width: '47.5%', alignItems: 'center', backgroundColor: 'rgba(255,255,255,.07)', borderColor: 'rgba(255,90,0,.35)', paddingHorizontal: 10 },
  statValue: { color: ORANGE, fontWeight: '900' },
  statLabel: { color: '#c9ccd1', fontWeight: '900', marginTop: 4 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderColor: 'rgba(255,255,255,.12)' },
  factLabel: { color: '#a5a8ae', fontWeight: '800' },
  factValue: { color: '#fff', fontWeight: '900', textTransform: 'capitalize', flexShrink: 1, marginLeft: 20 },
  cta: { color: ORANGE, fontWeight: '900', textAlign: 'center' },
});
