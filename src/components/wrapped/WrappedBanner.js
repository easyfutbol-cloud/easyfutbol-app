import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { WRAPPED_YEAR, isWrappedSeason } from '../../utils/wrapped';
import StoryCircle from '../home/StoryCircle';

const LOGO_ORANGE = require('../../../assets/wrapped/logo-orange.png');

const VARIANTS = {
  personal: {
    route: 'Wrapped',
    title: `Tu ${WRAPPED_YEAR} en el campo`,
    subtitle: 'Tu mejor partido, tu némesis y tus mejores compañeros.',
    label: `Ver tu resumen de ${WRAPPED_YEAR}`,
  },
  community: {
    route: 'CommunityWrapped',
    title: `El ${WRAPPED_YEAR} de la comunidad`,
    subtitle: 'Partidos, récords, pichichis y la pareja del año.',
    label: `Ver el resumen de ${WRAPPED_YEAR} de la comunidad`,
  },
};

// Acceso al wrapped (personal o de la comunidad). `always` lo muestra también
// fuera de la temporada (p. ej. en Estadísticas); si no, solo sale en
// diciembre y enero.
export default function WrappedBanner({ navigation, enabled = true, always = false, variant = 'personal', compact = false, circle = false, slim = false, style }) {
  if (!enabled || (!always && !isWrappedSeason())) return null;
  const copy = VARIANTS[variant] || VARIANTS.personal;
  // Círculo de la fila de arriba del Inicio
  if (circle) {
    return <StoryCircle icon="play" label={`Tu ${WRAPPED_YEAR}`} ring="#FF5A00" fill="#FF5A00" iconColor="#000" accessibilityLabel={copy.label} onPress={() => navigation.navigate(copy.route, { year: WRAPPED_YEAR })} />;
  }
  // Barra de una línea del Inicio
  if (slim) {
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate(copy.route, { year: WRAPPED_YEAR })} accessibilityRole="button" accessibilityLabel={copy.label} style={[styles.slim, style]}>
        <Ionicons name="play-circle" size={20} color="#FF5A00" />
        <Text style={styles.slimTitle} numberOfLines={1}>{copy.title}</Text>
        <Ionicons name="chevron-forward" size={16} color="#FF5A00" />
      </TouchableOpacity>
    );
  }
  // Botón pequeño (Inicio): solo icono y "Tu 2026", sin tarjeta grande.
  if (compact) {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => navigation.navigate(copy.route, { year: WRAPPED_YEAR })}
        accessibilityRole="button"
        accessibilityLabel={copy.label}
        style={[styles.pill, style]}
      >
        <Ionicons name="play-circle" size={18} color="#000" />
        <Text style={styles.pillText}>Tu {WRAPPED_YEAR}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => navigation.navigate(copy.route, { year: WRAPPED_YEAR })}
      accessibilityRole="button"
      accessibilityLabel={copy.label}
      style={[styles.wrap, style]}
    >
      <LinearGradient colors={['#FF7A1F', '#FF5A00', '#C24400']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <View style={styles.badge}>
          <Image source={LOGO_ORANGE} style={styles.badgeLogo} resizeMode="contain" />
          <Text style={styles.badgeText}>{WRAPPED_YEAR}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>EASYFUTBOL WRAPPED</Text>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>
        <Ionicons name="play-circle" size={40} color="#000" />
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14 },
  slim: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginTop: 14, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(20,20,24,0.55)', borderWidth: 1, borderColor: 'rgba(255,90,0,0.55)' },
  slimTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '900' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 18, backgroundColor: '#FF5A00' },
  pillText: { color: '#000', fontSize: 14, fontWeight: '900' },
  card: { borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  badge: { width: 62, height: 62, borderRadius: 16, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  badgeLogo: { width: 40, height: 25 },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 12, marginTop: 3, letterSpacing: 1 },
  eyebrow: { color: 'rgba(255,255,255,.8)', fontSize: 11, fontWeight: '900', letterSpacing: 1.6 },
  title: { color: '#fff', fontSize: 19, fontWeight: '900', marginTop: 2 },
  subtitle: { color: 'rgba(255,255,255,.88)', fontSize: 13, fontWeight: '700', marginTop: 3 },
});
