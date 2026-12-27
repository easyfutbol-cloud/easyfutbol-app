// Acceso al vestuario Plus, desde el perfil y la pantalla Plus. look: lo que lleva puesto, si es Plus.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PAINTS, paintFor } from '../../../utils/plusLook';

const DOTS = ['naranja', 'rosa', 'amatista', 'azul', 'verde'];

export default function LockerCard({ look, onPress, style }) {
  const paint = paintFor(look?.paint);
  return (
    <TouchableOpacity style={style} onPress={onPress} activeOpacity={0.84} accessibilityRole="button" accessibilityLabel="Abrir el vestuario Plus">
      <LinearGradient colors={[paint.d, paint.x]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={[styles.card, { borderColor: paint.m }]}>
        <View style={styles.copy}>
          <Text style={styles.title}>Vestuario</Text>
          <Text style={styles.text}>{look ? 'Tu color, tu marco y tu firma' : 'Pruébate colores y marcos'}</Text>
        </View>
        <View style={styles.dots}>
          {DOTS.map((key, i) => <View key={key} style={[styles.dot, { backgroundColor: PAINTS[key].m, borderColor: paint.d }, i > 0 && styles.over]} />)}
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1.5 },
  copy: { flex: 1 },
  title: { color: '#fff', fontSize: 18, fontWeight: '900' },
  text: { color: '#e4e6ea', fontSize: 13, fontWeight: '600', marginTop: 3 },
  dots: { flexDirection: 'row' },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  over: { marginLeft: -8 },
});
