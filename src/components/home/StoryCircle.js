import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Botón redondo de la fila de arriba del Inicio (Plus, El 8, Wrapped, carta secreta),
// al estilo de las historias: icono en un círculo con aro de color y el nombre debajo.
export default function StoryCircle({ icon, label, ring = '#FF5A00', fill = '#17171a', iconColor = '#fff', badge, onPress, accessibilityLabel }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.wrap} accessibilityRole="button" accessibilityLabel={accessibilityLabel || label}>
      <View style={[styles.ring, { borderColor: ring }]}>
        <View style={[styles.inner, { backgroundColor: fill }]}>
          <Ionicons name={icon} size={24} color={iconColor} />
        </View>
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: ring }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 86, alignItems: 'center' },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 2.5, padding: 3 },
  inner: { flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 44, paddingHorizontal: 6, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#0b0b0d' },
  badgeText: { color: '#000', fontSize: 10, fontWeight: '900' },
  label: { color: '#e4e4e7', fontSize: 11, fontWeight: '800', marginTop: 6 },
});
