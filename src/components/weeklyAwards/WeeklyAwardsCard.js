import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';

const GOLD = '#f4c95d';

// Gol y parada de la semana ganados, en el perfil. Se cargan aparte: si fallan
// (o el servidor aún no los tiene), el perfil se ve igual, sin la tarjeta.
export default function WeeklyAwardsCard({ userId, navigation }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    setData(null);
    api.get(`/weekly-awards/players/${userId}`)
      .then((res) => { if (alive) setData(res.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  if (!data?.items?.length) return null;
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.88} onPress={() => navigation.navigate('WeeklyAwards')} accessibilityRole="button" accessibilityLabel="Ver todos los ganadores">
      <View style={styles.header}>
        <Ionicons name="ribbon" size={17} color={GOLD} />
        <Text style={styles.title}>PREMIOS DE LA SEMANA</Text>
        <Ionicons name="chevron-forward" size={17} color="#777" />
      </View>
      <View style={styles.totals}>
        {data.goals ? <View style={styles.total}><Text style={styles.totalValue}>⚽ {data.goals}</Text><Text style={styles.totalLabel}>{data.goals === 1 ? 'Gol de la semana' : 'Goles de la semana'}</Text></View> : null}
        {data.saves ? <View style={styles.total}><Text style={styles.totalValue}>🧤 {data.saves}</Text><Text style={styles.totalLabel}>{data.saves === 1 ? 'Parada de la semana' : 'Paradas de la semana'}</Text></View> : null}
      </View>
      <View style={styles.list}>
        {data.items.slice(0, 4).map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.emoji}>{item.emoji}</Text>
            <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.rowDetail}>{item.week_label}{item.location_name ? ` · ${item.location_name}` : ''}</Text>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 16, backgroundColor: '#1a160c', borderWidth: 1, borderColor: 'rgba(244,201,93,.4)', marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: GOLD, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  totals: { flexDirection: 'row', gap: 10, marginTop: 12 },
  total: { flex: 1, padding: 11, borderRadius: 14, backgroundColor: 'rgba(244,201,93,.08)' },
  totalValue: { color: '#fff', fontSize: 22, fontWeight: '900' },
  totalLabel: { color: '#b9a878', fontSize: 11, fontWeight: '700', marginTop: 2 },
  list: { gap: 6, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emoji: { fontSize: 15 },
  rowTitle: { color: '#fff', fontSize: 13, fontWeight: '800', flexShrink: 1 },
  rowDetail: { color: '#b9a878', fontSize: 11, fontWeight: '700', marginLeft: 'auto' },
});
