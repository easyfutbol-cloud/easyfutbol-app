import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';

const GOLD = '#f4c95d';

// Placas del Hall of Fame en el perfil. Se cargan aparte: si fallan (o el
// servidor aún no las tiene), el perfil se ve igual, sin ellas.
export default function HallOfFamePlaques({ userId, navigation }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let alive = true;
    setItems([]);
    api.get(`/hall-of-fame/players/${userId}`)
      .then((res) => { if (alive) setItems(res.data?.items || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  if (!items.length) return null;
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.88} onPress={() => navigation.navigate('HallOfFame')} accessibilityRole="button" accessibilityLabel="Ver el Hall of Fame">
      <View style={styles.header}>
        <Ionicons name="trophy" size={17} color={GOLD} />
        <Text style={styles.title}>HALL OF FAME</Text>
        <Ionicons name="chevron-forward" size={17} color="#777" />
      </View>
      <View style={styles.list}>
        {items.map((item) => (
          <View key={`${item.type}-${item.title}`} style={styles.plaque}>
            <Text style={styles.emoji}>{item.emoji}</Text>
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.name}>{item.title}</Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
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
  list: { gap: 8, marginTop: 12 },
  plaque: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11, borderRadius: 14, backgroundColor: 'rgba(244,201,93,.08)' },
  emoji: { fontSize: 22 },
  name: { color: '#fff', fontSize: 14, fontWeight: '900' },
  detail: { color: '#b9a878', fontSize: 11, fontWeight: '700', marginTop: 2 },
});
