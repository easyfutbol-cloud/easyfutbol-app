// Lo mejor de tu temporada: en qué estás entre los mejores de tu sede y el
// compañero con el que más ganas. Solo buenas noticias: lo que no llega, no sale.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../api/client';
import { SocialAvatar } from '../social/SocialComponents';
import EquippedPlayerCard from './EquippedPlayerCard';
import { CARD_RATIO } from './PlayerCard';

const TOP_LABELS = {
  goals: ['gol', 'goles'], assists: ['asistencia', 'asistencias'], saves: ['parada', 'paradas'],
  mvps: ['MVP', 'MVPs'], wins: ['victoria', 'victorias'], matches: ['partido', 'partidos'],
};
const TOP_TITLES = { goals: 'Goleadores', assists: 'Asistentes', saves: 'Paradas', mvps: 'MVP', wins: 'Victorias', matches: 'Partidos jugados' };

/** Hasta el puesto 3 se dice el puesto; después, el porcentaje. Exportado para los tests. */
export function topBadge({ position, percent }) {
  return position <= 3 ? `Nº ${position}` : `Top ${percent} %`;
}

/** "Te ha dado 6 goles y le has dado 4". null si no hay ninguno o no se comparten. */
export function partnerLinksText(links) {
  if (!links) return null;
  const goals = (n) => `${n} ${n === 1 ? 'gol' : 'goles'}`;
  if (links.to_me && links.from_me) return `Te ha dado ${goals(links.to_me)} y le has dado ${links.from_me}`;
  if (links.to_me) return `Te ha dado ${goals(links.to_me)}`;
  return links.from_me ? `Le has dado ${goals(links.from_me)}` : null;
}

function PartnerCard({ person, width, tilt }) {
  const hasCard = person.card && !person.card.provisional;
  return (
    <View style={{ width, height: width * CARD_RATIO, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${tilt}deg` }] }}>
      {hasCard
        ? <EquippedPlayerCard equippedKey={person.equipped_card_key} card={person.card} name={person.name} nickname={person.nickname} avatarUrl={person.avatar_url} shirtNumber={person.shirt_number} width={width} animated={false} />
        : (
          <>
            <View style={styles.avatarRing}><SocialAvatar uri={person.avatar_url} name={person.name} size={width * 0.72} /></View>
            <Text style={styles.avatarName} numberOfLines={1}>{person.nickname || person.name}</Text>
          </>
        )}
    </View>
  );
}

export default function SeasonHighlights({ navigation, refreshKey }) {
  const { width } = useWindowDimensions();
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    // Con un servidor antiguo o sin red no se enseña nada.
    api.get('/stats/me/highlights').then((res) => { if (alive) setData(res.data?.data || null); }).catch(() => {});
    return () => { alive = false; };
  }, [refreshKey]);

  const tops = data?.tops?.items || [];
  const partner = data?.partner;
  if (!tops.length && !partner) return null;
  const cardWidth = Math.min(150, (width - 100) / 2);
  const first = String(partner?.them.name || '').split(' ')[0];
  const links = partnerLinksText(partner?.links);

  return (
    <View>
      {tops.length ? (
        <View style={styles.section}>
          <Text style={styles.title}>Entre los mejores de {data.tops.sede}</Text>
          <View style={styles.tops}>
            {tops.map((item) => (
              <LinearGradient key={item.key} colors={['#3a1a08', '#141418']} style={styles.top}>
                <Text style={styles.badge} numberOfLines={1} adjustsFontSizeToFit>{topBadge(item)}</Text>
                <Text style={styles.topTitle} numberOfLines={1} adjustsFontSizeToFit>{TOP_TITLES[item.key]}</Text>
                <Text style={styles.topValue}>{item.value} {TOP_LABELS[item.key][item.value === 1 ? 0 : 1]}</Text>
              </LinearGradient>
            ))}
          </View>
          <Text style={styles.note}>De {data.tops.players} jugadores con 3 partidos o más.</Text>
        </View>
      ) : null}

      {partner ? (
        <View style={styles.section}>
          <Text style={styles.title}>Tu pareja ideal</Text>
          <TouchableOpacity activeOpacity={0.85} style={styles.partner} onPress={() => navigation.navigate('PlayerSocialProfile', { userId: partner.them.user_id })} accessibilityRole="button" accessibilityLabel={`Con ${first} ganas el ${partner.win_rate} %. Ver su perfil`}>
            <View style={styles.cards}>
              <PartnerCard person={partner.me} width={cardWidth} tilt={-5} />
              <View style={{ width: 4 }} />
              <PartnerCard person={partner.them} width={cardWidth} tilt={5} />
            </View>
            <Text style={styles.rate}>Con {first} ganas el <Text style={{ color: '#ff5a00' }}>{partner.win_rate} %</Text></Text>
            <Text style={styles.detail}>{partner.wins} victorias en {partner.matches} partidos en el mismo equipo</Text>
            {links ? <Text style={styles.detail}>{links}</Text> : null}
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  title: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 12 },
  tops: { flexDirection: 'row', gap: 10 },
  top: { flex: 1, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 8, alignItems: 'center' },
  badge: { color: '#ff8a3d', fontSize: 24, fontWeight: '900' },
  topTitle: { color: '#fff', fontSize: 13, fontWeight: '800', marginTop: 4 },
  topValue: { color: '#a9abb2', fontSize: 12, fontWeight: '700', marginTop: 2 },
  note: { color: '#b9bbc1', fontSize: 12, marginTop: 8 },
  partner: { borderRadius: 22, backgroundColor: 'rgba(20,20,24,0.55)', paddingTop: 26, paddingBottom: 20, paddingHorizontal: 14, alignItems: 'center' },
  cards: { flexDirection: 'row', justifyContent: 'center', marginBottom: 18 },
  rate: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  detail: { color: '#b9bbc1', fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 5 },
  avatarRing: { padding: 3, borderRadius: 999, backgroundColor: '#ff5a00' },
  avatarName: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 10 },
});
