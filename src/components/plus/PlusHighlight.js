// En el acta: el dato del informe Plus sobre este partido. A quien no es Plus se le dice que lo hay, no cuál es.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PLUS } from './plusTheme';

export default function PlusHighlight({ highlight, onPress, style }) {
  const { locked } = highlight;
  return (
    <TouchableOpacity onPress={onPress} style={[styles.card, style]} accessibilityRole="button">
      <Ionicons name={locked ? 'lock-closed' : 'stats-chart'} size={22} color={PLUS.accent} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{locked ? 'Hiciste algo especial en este partido' : highlight.title}</Text>
        <Text style={styles.text}>{locked ? 'Descúbrelo en tu Informe del jugador, con Plus.' : highlight.text}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={PLUS.muted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, backgroundColor: PLUS.card[0], padding: 16 },
  title: { color: '#fff', fontSize: 16, fontWeight: '900' },
  text: { color: PLUS.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
});
