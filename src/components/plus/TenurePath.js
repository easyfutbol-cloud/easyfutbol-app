// Antigüedad: qué gana la carta a los 3, 6 y 12 meses y cuánto falta.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PLUS, TENURE_STEPS } from './plusTheme';

const REWARD = { 3: 'Laurel', 6: 'Brillantes', 12: 'Corona' };

export default function TenurePath({ months = 0, next }) {
  const date = next?.on ? new Date(next.on).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }) : null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{months >= 1 ? `Llevas ${months} ${months === 1 ? 'mes' : 'meses'} siendo Plus` : 'Tu primer mes siendo Plus'}</Text>
      <Text style={styles.text}>{next ? `Tu carta gana un detalle nuevo el ${date}.` : 'Tu carta ya tiene todos los detalles.'}</Text>
      <View style={styles.steps}>
        {TENURE_STEPS.map((step) => {
          const done = months >= step;
          return (
            <View key={step} style={styles.step} accessible accessibilityLabel={`${step} meses: ${REWARD[step]}, ${done ? 'conseguido' : 'pendiente'}`}>
              <View style={[styles.dot, done && styles.dotDone]}>{done ? <Ionicons name="checkmark" size={20} color={PLUS.ink} /> : <Text style={styles.number}>{step}</Text>}</View>
              <Text style={[styles.reward, done && { color: '#fff' }]}>{REWARD[step]}</Text>
              <Text style={styles.when}>{step} meses</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: 'rgba(28,15,46,0.82)', padding: 18 },
  title: { color: '#fff', fontSize: 17, fontWeight: '900' },
  text: { color: PLUS.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  steps: { flexDirection: 'row', marginTop: 16 },
  step: { flex: 1, alignItems: 'center' },
  dot: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: PLUS.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: PLUS.accent, borderColor: PLUS.accent },
  number: { color: PLUS.accent, fontSize: 17, fontWeight: '900' },
  reward: { color: PLUS.muted, fontSize: 14, fontWeight: '800', marginTop: 7 },
  when: { color: PLUS.muted, fontSize: 12, marginTop: 1 },
});
