// El informe para quien no es Plus: un dato suyo de verdad y lo que hay detrás.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { PLUS } from './plusTheme';

const LOCKED = ['Cuáles fueron y cuántos dieron la victoria', 'Con quién fabricas más goles', 'Cuándo marcas y en qué campo ganas más', 'Tu forma frente a los de tu posición', 'Gráficos de goles, victorias, días y campos'];
const LOCKED_KEEPER = ['Qué partidos salvaste con tus paradas', 'Quién te marca más goles', 'Cuándo te marcan más', 'Si paras más ganando, empatando o perdiendo', 'Gráficos de paradas, victorias, días y campos'];

export default function ReportTeaser({ teaser, onPress }) {
  return (
    <LinearGradient colors={PLUS.hero} style={styles.card}>
      <Text style={styles.title}>Tu Informe del jugador</Text>
      {teaser ? (
        <View style={styles.row}>
          <Text style={styles.big}>{teaser.value}</Text>
          <Text style={styles.text}>{teaser.text}</Text>
        </View>
      ) : <Text style={styles.text}>Se prepara con tus partidos: juega y empieza a llenarse.</Text>}
      {(teaser?.keeper ? LOCKED_KEEPER : LOCKED).map((item) => (
        <View key={item} style={styles.locked}>
          <Ionicons name="lock-closed" size={15} color={PLUS.accent} />
          <Text style={styles.lockedText}>{item}</Text>
        </View>
      ))}
      {onPress ? <TouchableOpacity style={styles.button} onPress={onPress} accessibilityRole="button"><Text style={styles.buttonText}>Verlo todo con Plus</Text></TouchableOpacity> : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, borderWidth: 1, borderColor: PLUS.line },
  title: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 },
  big: { color: PLUS.bright, fontSize: 48, fontWeight: '900' },
  text: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700', lineHeight: 21 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  lockedText: { flex: 1, color: PLUS.muted, fontSize: 14 },
  button: { minHeight: 50, borderRadius: 14, backgroundColor: PLUS.accent, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  buttonText: { color: PLUS.ink, fontSize: 16, fontWeight: '900' },
});
