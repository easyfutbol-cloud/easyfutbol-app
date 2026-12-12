import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Franja de la carta postpartido con los hitos cumplidos en ese partido.
export const MILESTONES_BANNER_HEIGHT = 52;

export default function MilestonesBanner({ milestones }) {
  if (!milestones?.length) return null;
  const total = milestones.reduce((sum, item) => sum + Number(item.reward || 0), 0);
  const label = milestones.length === 1
    ? `Hito conseguido: ${milestones[0].title}`
    : `${milestones.length} hitos: ${milestones.map((item) => item.title).join(' · ')}`;
  return (
    <View style={styles.banner} accessibilityRole="text" accessibilityLabel={`${label}. Más ${total} EasyPoints`}>
      <View style={styles.icon}><Ionicons name="ribbon" size={17} color="#050505" /></View>
      <Text style={styles.text} numberOfLines={1}>{label}</Text>
      <Text style={styles.points}>+{total}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { height: 44, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingRight: 14, borderRadius: 14, backgroundColor: 'rgba(255,90,0,.14)', borderWidth: 1, borderColor: 'rgba(255,90,0,.45)' },
  icon: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#ff5a00', alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '900' },
  points: { color: '#ff7a32', fontSize: 14, fontWeight: '900' },
});
