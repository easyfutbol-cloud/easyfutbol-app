import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { countdownLabel, myTicketsLabel } from '../../utils/matchDetail';

// Arriba de la ficha cuando ya tienes plaza: que se vea sin bajar al final.
export default function MyMatchBanner({ ticketTypes = [], reservedByName, startsAt, durationMin, style }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  if (!ticketTypes.length && !reservedByName) return null;
  const shirt = ticketTypes.length && ticketTypes.every((type) => type === ticketTypes[0]) ? ticketTypes[0] : null;
  const detail = reservedByName && !ticketTypes.length ? `Te ha reservado ${reservedByName}` : myTicketsLabel(ticketTypes);
  const countdown = countdownLabel(startsAt, durationMin, now);

  return (
    <View style={[styles.card, style]} accessibilityRole="summary" accessibilityLabel={`Estás dentro. ${countdown}. ${detail}`}>
      <View style={styles.check}><Ionicons name="checkmark" size={22} color="#0d0d0f" /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.eyebrow}>ESTÁS DENTRO</Text>
        <Text style={styles.title}>{countdown || 'Tienes plaza'}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {shirt === 'white' || shirt === 'black' ? (
        <View style={[styles.shirt, shirt === 'white' ? styles.shirtWhite : styles.shirtBlack]}>
          <Ionicons name="shirt" size={22} color={shirt === 'white' ? '#0d0d0f' : '#fff'} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: '#1a1310', borderWidth: 1, borderColor: '#FF5A00', marginBottom: 12 },
  check: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FF5A00', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#FF5A00', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: '#fff', fontSize: 17, fontWeight: '900', marginTop: 1 },
  detail: { color: '#b4b4ba', fontSize: 12, marginTop: 2 },
  shirt: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  shirtWhite: { backgroundColor: '#f4f4f4', borderColor: '#fff' },
  shirtBlack: { backgroundColor: '#0b0b0d', borderColor: '#3a3a40' },
});
