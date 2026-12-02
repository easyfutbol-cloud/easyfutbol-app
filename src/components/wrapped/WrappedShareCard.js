import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';
import { avatarSource } from '../../utils/defaultAvatar';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';

const LOGO_WHITE = require('../../../assets/wrapped/logo-white.png');
const LOGO_ORANGE = require('../../../assets/wrapped/logo-orange.png');
const LOGO_RATIO = 868 / 544;
const ORANGE = '#ff5a00';

const firstName = (name) => String(name || 'Jugador').trim().split(/\s+/)[0];

// Resumen del año para historias (1080x1920). Se dibuja en píxeles de la
// tarjeta y se escala con `k`, como el resto de tarjetas para compartir.
export function WrappedCard({ cardRef, cardWidth, data }) {
  const [width, setWidth] = useState(0);
  const k = width / CARD_WIDTH;
  const totals = data?.totals || {};
  const partner = data?.people?.best_partners?.[0];
  const nemesis = data?.people?.nemesis?.[0];
  const avatarSize = 300 * k;
  const stats = [
    { label: 'Partidos', value: totals.matches },
    { label: 'Goles', value: totals.goals },
    { label: 'Asistencias', value: totals.assists },
    totals.saves > 0 ? { label: 'Paradas', value: totals.saves } : { label: 'Victorias', value: totals.wins },
  ];

  const facts = [
    data?.best_month ? ['Mejor mes', data.best_month.label] : null,
    partner ? ['Mi socio', firstName(partner.name)] : null,
    nemesis ? ['Mi némesis', firstName(nemesis.name)] : null,
    data?.ranking?.top_percent && data.ranking.top_percent <= 50 ? ['Top', `${data.ranking.top_percent}% más activo`] : null,
  ].filter(Boolean);

  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <LinearGradient colors={['#FF7A1F', '#FF5A00', '#C24400', '#000000']} locations={[0, 0.2, 0.36, 0.6]} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <Image source={LOGO_ORANGE} resizeMode="contain" style={{ position: 'absolute', width: 1000 * k, height: (1000 * k) / LOGO_RATIO, right: -260 * k, bottom: 120 * k, opacity: 0.1 }} />
      ) : null}
      {width > 0 ? (
        <View style={{ flex: 1, paddingTop: 110 * k, paddingHorizontal: 90 * k }}>
          <View style={[styles.row, { gap: 18 * k }]}>
            <Image source={LOGO_WHITE} resizeMode="contain" style={{ width: 120 * k, height: (120 * k) / LOGO_RATIO }} />
            <Text style={[styles.brand, { fontSize: 46 * k, letterSpacing: 7 * k }]}>EASYFUTBOL</Text>
            <View style={{ flex: 1 }} />
            <View style={{ borderWidth: 4 * k, borderColor: '#fff', borderRadius: 30 * k, paddingHorizontal: 22 * k, paddingVertical: 8 * k }}>
              <Text style={[styles.brand, { fontSize: 30 * k, letterSpacing: 3 * k }]}>WRAPPED {data?.year || ''}</Text>
            </View>
          </View>

          <Text style={[styles.eyebrow, { fontSize: 44 * k, marginTop: 80 * k, letterSpacing: 4 * k }]}>MI {data?.year || ''} EN EL CAMPO</Text>

          <View style={[styles.row, { marginTop: 40 * k, gap: 40 * k }]}>
            <Image source={avatarSource(resolveSocialAvatarUrl(data?.player?.avatar_url))} style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, borderWidth: 10 * k, borderColor: '#000', backgroundColor: '#222' }} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.name, { fontSize: 84 * k }]}>{firstName(data?.player?.name)}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.persona, { fontSize: 64 * k, marginTop: 6 * k }]}>{data?.persona?.title}</Text>
            </View>
          </View>

          <View style={[styles.grid, { marginTop: 80 * k, gap: 24 * k }]}>
            {stats.map((stat) => (
              <View key={stat.label} style={[styles.stat, { borderRadius: 40 * k, paddingVertical: 40 * k }]}>
                <Text style={[styles.statValue, { fontSize: 130 * k }]}>{stat.value ?? 0}</Text>
                <Text style={[styles.statLabel, { fontSize: 30 * k, letterSpacing: 3 * k }]}>{stat.label.toUpperCase()}</Text>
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
          <Text style={[styles.cta, { fontSize: 44 * k, marginBottom: 110 * k }]}>¿Y el tuyo? Míralo en la app de EasyFutbol</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function WrappedShareModal({ visible, onClose, data }) {
  const totals = data?.totals || {};
  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      title={`Comparte tu ${data?.year || ''}`}
      dialogTitle="Compartir mi año en EasyFutbol"
      fallbackMessage={`⚽ Mi ${data?.year || ''} en EasyFutbol: ${totals.matches || 0} partidos, ${totals.goals || 0} goles y ${totals.assists || 0} asistencias. ¿Y el tuyo?`}
      renderCard={(cardRef, cardWidth) => <WrappedCard cardRef={cardRef} cardWidth={cardWidth} data={data} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090b', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  brand: { color: '#fff', fontWeight: '900' },
  eyebrow: { color: '#fff', fontWeight: '900' },
  name: { color: '#fff', fontWeight: '900' },
  persona: { color: '#000', fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: { width: '47.5%', alignItems: 'center', backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 2, borderColor: 'rgba(255,90,0,.35)' },
  statValue: { color: ORANGE, fontWeight: '900' },
  statLabel: { color: '#c9ccd1', fontWeight: '900', marginTop: 4 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderColor: 'rgba(255,255,255,.12)' },
  factLabel: { color: '#a5a8ae', fontWeight: '800' },
  factValue: { color: '#fff', fontWeight: '900', textTransform: 'capitalize', flexShrink: 1, marginLeft: 20 },
  cta: { color: ORANGE, fontWeight: '900', textAlign: 'center' },
});
