import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spotsText } from '../../utils/matchInvite';

// Tarjeta "¿Quién se viene?" en la ficha del partido: invitar por WhatsApp con el
// enlace o a amigos de la app. Solo se pinta si quedan plazas.
export default function MatchInviteCard({ spotsLeft, onWhatsApp, onFriends, style }) {
  const left = Math.max(0, Number(spotsLeft) || 0);
  if (!left) return null;
  const urgent = left <= 3;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.icon}><Ionicons name="people" size={20} color="#FF5A00" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{urgent ? '¡ÚLTIMAS PLAZAS!' : 'JUEGA CON LOS TUYOS'}</Text>
          <Text style={styles.title}>{urgent ? `${spotsText(left)}, ¿quién se viene?` : '¿Quién se viene?'}</Text>
          <Text style={styles.text}>Mándales el enlace y reservan en un toque.</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity onPress={onWhatsApp} style={styles.primary} accessibilityRole="button" accessibilityLabel="Invitar por WhatsApp">
          <Ionicons name="logo-whatsapp" size={17} color="#0d0d0f" />
          <Text style={styles.primaryText}>Invitar por WhatsApp</Text>
        </TouchableOpacity>
        {onFriends ? (
          <TouchableOpacity onPress={onFriends} style={styles.secondary} accessibilityRole="button" accessibilityLabel="Invitar a amigos de la app">
            <Ionicons name="person-add-outline" size={16} color="#fff" />
            <Text style={styles.secondaryText}>Amigos</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, backgroundColor: '#1a1310', borderWidth: 1, borderColor: 'rgba(255,90,0,.35)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,90,0,.14)' },
  eyebrow: { color: '#FF5A00', fontSize: 9, fontWeight: '900', letterSpacing: 1.3 },
  title: { color: '#fff', fontSize: 16, fontWeight: '900', marginTop: 2 },
  text: { color: '#a9a9b0', fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  primary: { flex: 1.6, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#FF5A00' },
  primaryText: { color: '#0d0d0f', fontSize: 13, fontWeight: '900' },
  secondary: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: '#2a2d33', backgroundColor: '#1B1E24' },
  secondaryText: { color: '#fff', fontSize: 13, fontWeight: '900' },
});
