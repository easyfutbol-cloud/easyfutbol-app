import { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReduceMotion } from '../profile/legendMotion';
import { spotsText } from '../../utils/matchInvite';

// Sale justo después de reservar, en lugar de la alerta: es cuando más ganas hay
// de decirle a alguien "vente". Se puede cerrar sin hacer nada.
export default function BookingInviteModal({ visible, quantity = 1, cost, title, when, spotsLeft, onWhatsApp, onFriends, onClose }) {
  const reduceMotion = useReduceMotion();
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    pop.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [visible, reduceMotion, pop]);

  const left = Math.max(0, Number(spotsLeft) || 0);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Animated.View style={[styles.badge, { opacity: pop, transform: [{ scale }] }]}>
            <Ionicons name="checkmark" size={38} color="#0d0d0f" />
          </Animated.View>
          <Text style={styles.title}>¡Estás dentro!</Text>
          <Text style={styles.match} numberOfLines={2}>{title}</Text>
          {when ? <Text style={styles.when}>{when}</Text> : null}
          <Text style={styles.paid}>
            {`${quantity} plaza${quantity > 1 ? 's' : ''} · ${cost} EasyPass`}
          </Text>

          {left > 0 ? (
            <>
              <View style={styles.divider} />
              <Text style={styles.ask}>¿Te traes a alguien?</Text>
              <Text style={styles.spots}>{spotsText(left)}. Mándale el enlace y reserva en un toque.</Text>
              <TouchableOpacity style={styles.primary} onPress={onWhatsApp} accessibilityRole="button" accessibilityLabel="Invitar por WhatsApp">
                <Ionicons name="logo-whatsapp" size={19} color="#0d0d0f" />
                <Text style={styles.primaryText}>Invitar por WhatsApp</Text>
              </TouchableOpacity>
              {onFriends ? (
                <TouchableOpacity style={styles.secondary} onPress={onFriends} accessibilityRole="button" accessibilityLabel="Invitar a amigos de la app">
                  <Ionicons name="person-add-outline" size={17} color="#fff" />
                  <Text style={styles.secondaryText}>Invitar a amigos de la app</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}

          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" hitSlop={10}>
            <Text style={styles.closeText}>{left > 0 ? 'Ahora no' : 'Listo'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,.75)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: '#15171c', borderRadius: 28, borderWidth: 1, borderColor: '#252830', paddingHorizontal: 22, paddingTop: 28, paddingBottom: 18, alignItems: 'center' },
  badge: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#FF5A00', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 26, fontWeight: '900', marginTop: 14 },
  match: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 6, textAlign: 'center' },
  when: { color: '#a9a9b0', fontSize: 13, marginTop: 3 },
  paid: { color: '#FF7A32', fontSize: 12, fontWeight: '800', marginTop: 8 },
  divider: { alignSelf: 'stretch', height: 1, backgroundColor: '#252830', marginVertical: 18 },
  ask: { color: '#fff', fontSize: 18, fontWeight: '900' },
  spots: { color: '#a9a9b0', fontSize: 13, marginTop: 4, textAlign: 'center', lineHeight: 18 },
  primary: { alignSelf: 'stretch', marginTop: 16, minHeight: 50, borderRadius: 15, backgroundColor: '#FF5A00', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#0d0d0f', fontSize: 15, fontWeight: '900' },
  secondary: { alignSelf: 'stretch', marginTop: 10, minHeight: 46, borderRadius: 15, borderWidth: 1, borderColor: '#2a2d33', backgroundColor: '#1B1E24', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  close: { marginTop: 14, paddingVertical: 6 },
  closeText: { color: '#8a8a92', fontSize: 14, fontWeight: '700' },
});
