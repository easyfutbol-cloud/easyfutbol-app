import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';
import { avatarSource } from '../../utils/defaultAvatar';

const ORANGE = '#FF5A00';

// Acceso a "El 8 de la semana" en Inicio. Grande mientras te queda voto por dar;
// una sola línea cuando ya has votado o no hay votación abierta.
export default function LineupVoteCard({ state, navigation }) {
  if (!state) return null;
  const { phase, voted, total, closes, faces, nomination } = state;
  const openVote = () => navigation.navigate('WeeklyLineupVote');

  if (phase === 'closed' || phase === 'done') {
    const done = phase === 'done';
    const title = done ? 'Ya has votado tu 8' : 'El último 8 de la semana';
    const sub = done ? closes || 'Puedes cambiarlo hasta que cierre' : 'Se vota los lunes desde las 19:00';
    return (
      <View>
        <TouchableOpacity activeOpacity={0.85} onPress={done ? openVote : () => navigation.navigate('WeeklyLineupResult')} style={styles.row}
          accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}>
          <View style={styles.rowIcon}><Ionicons name={done ? 'checkmark' : 'trophy'} size={18} color={ORANGE} /></View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text>
          </View>
          <Text style={styles.rowAction}>{done ? 'Ver tu 8' : 'Ver'}</Text>
          <Ionicons name="chevron-forward" size={16} color={ORANGE} />
        </TouchableOpacity>
        {done ? <Nominee nomination={nomination} navigation={navigation} style={styles.nomineeAlone} /> : null}
      </View>
    );
  }

  const partial = phase === 'partial';
  const left = total - voted;
  const title = partial ? `Te ${left === 1 ? 'falta 1 voto' : `faltan ${left} votos`}` : 'Vota el 8 de la semana';
  const sub = partial ? 'Termina tu 8 de la semana' : 'Elige a los mejores de los últimos partidos';
  return (
    <View style={styles.card}>
      <TouchableOpacity activeOpacity={0.88} onPress={openVote} style={styles.cardMain}
        accessibilityRole="button" accessibilityLabel={`Votación abierta. ${title}. ${sub}. ${closes || ''}`}>
        <View style={styles.head}>
          <Text style={styles.eyebrow}>VOTACIÓN ABIERTA</Text>
          {closes ? <Text style={styles.closes} numberOfLines={1}>{closes}</Text> : null}
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
        {partial ? (
          <View style={styles.track}><View style={[styles.fill, { width: `${Math.round((voted / total) * 100)}%` }]} /></View>
        ) : null}
        <View style={styles.bottom}>
          <View style={styles.faces}>
            {faces.map((face, i) => (
              <Image key={face.id} source={avatarSource(resolveSocialAvatarUrl(face.avatar_url))} style={[styles.face, i > 0 && styles.faceOver]} />
            ))}
          </View>
          <View style={styles.cta}>
            <Text style={styles.ctaText}>{partial ? 'Seguir votando' : 'Votar'}</Text>
            <Ionicons name="arrow-forward" size={15} color="#fff" />
          </View>
        </View>
      </TouchableOpacity>
      <Nominee nomination={nomination} navigation={navigation} style={styles.nomineeInside} />
    </View>
  );
}

function Nominee({ nomination, navigation, style }) {
  if (!nomination) return null;
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('WeeklyLineupNominee')} style={[styles.nominee, style]} accessibilityRole="button">
      <Ionicons name="star" size={16} color={ORANGE} />
      <Text style={styles.nomineeText} numberOfLines={1}>¡Estás nominado! Pide el voto</Text>
      <Ionicons name="chevron-forward" size={16} color={ORANGE} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginTop: 14, borderRadius: 20, backgroundColor: '#1b130e', borderWidth: 1.5, borderColor: ORANGE, overflow: 'hidden' },
  cardMain: { padding: 15 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { color: ORANGE, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  closes: { flexShrink: 1, color: '#d4d4d8', fontSize: 12, fontWeight: '800' },
  title: { color: '#fff', fontSize: 21, fontWeight: '900', letterSpacing: -0.3, marginTop: 6 },
  sub: { color: '#b4b4bb', fontSize: 13.5, fontWeight: '600', marginTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 12, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: ORANGE },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  faces: { flexDirection: 'row' },
  face: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: '#1b130e', backgroundColor: '#0d0d0f' },
  faceOver: { marginLeft: -10 },
  cta: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: ORANGE, borderRadius: 14, paddingHorizontal: 16 },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  row: { marginTop: 14, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 18, backgroundColor: '#15171c', borderWidth: 1, borderColor: 'rgba(255,90,0,0.28)' },
  rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(255,90,0,0.12)', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: '#fff', fontSize: 15, fontWeight: '900' },
  rowSub: { color: '#a1a1aa', fontSize: 12, fontWeight: '600', marginTop: 2 },
  rowAction: { color: ORANGE, fontSize: 13, fontWeight: '900' },
  nominee: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 15 },
  nomineeInside: { borderTopWidth: 1, borderTopColor: 'rgba(255,90,0,0.3)', backgroundColor: 'rgba(255,90,0,0.1)' },
  nomineeAlone: { marginTop: 6, borderRadius: 14, backgroundColor: 'rgba(255,90,0,0.12)' },
  nomineeText: { flex: 1, color: '#fff', fontSize: 13.5, fontWeight: '800' },
});
