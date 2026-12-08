// Debajo de tu carta, en tu propio perfil: cuánto te falta para subir.
// Solo en positivo (nunca lo que la baja). Datos: /player-profile/:id → card_outlook
// (playerCardService.buildCardOutlook), que solo llega cuando el perfil es tuyo.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CARD_TIERS } from '../../utils/profileTheme';
import { progressLines } from './CardProgressReveal';

/** Las líneas de "qué te falta" para una carta sin partido de por medio. Exportado para los tests. */
export function outlookLines(outlook) {
  if (!outlook) return [];
  return progressLines({ ...outlook, after: { overall: outlook.overall, tier: outlook.tier, provisional: outlook.provisional } });
}

export default function CardOutlook({ outlook, style }) {
  if (!outlook) return null;
  const tier = CARD_TIERS[outlook.tier] || CARD_TIERS.bronze;
  const showBar = !outlook.provisional && outlook.point_progress !== null && outlook.point_progress !== undefined;
  const percent = Math.round((outlook.point_progress || 0) * 100);
  return (
    <View style={[styles.panel, style]} accessibilityLabel="Lo que te falta para subir tu media">
      <Text style={styles.title}>PARA SUBIR</Text>
      {showBar ? (
        <View style={styles.barBlock}>
          <View style={styles.barHead}>
            <Text style={styles.barLabel}>{`Hacia el ${outlook.overall + 1}`}</Text>
            <Text style={styles.barValue}>{`${percent}%`}</Text>
          </View>
          <View style={styles.barTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
            <View style={[styles.barFill, { backgroundColor: tier.rim[1], width: `${percent}%` }]} />
          </View>
        </View>
      ) : null}
      {outlookLines(outlook).map((line) => (
        <View key={line.key} style={styles.line}>
          <Text style={styles.lineIcon}>{line.icon}</Text>
          <Text style={[styles.lineText, line.tier && { color: (CARD_TIERS[line.tier] || tier).rim[0] }]}>{line.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { width: '100%', backgroundColor: '#121317', borderRadius: 16, borderWidth: 1, borderColor: '#25272e', padding: 14, gap: 10, marginTop: 12 },
  title: { color: '#8f9299', fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  barBlock: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between' },
  barLabel: { color: '#c9cbd1', fontSize: 12, fontWeight: '800' },
  barValue: { color: '#8f9299', fontSize: 12, fontWeight: '800' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#24262d', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lineIcon: { fontSize: 15, lineHeight: 20 },
  lineText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '700', lineHeight: 20 },
});
