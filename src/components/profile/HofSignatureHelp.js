import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Carta Hall of Fame sin firma: el dueño ve "¿Quieres que aparezca tu firma?"
// y, al tocarlo, cómo mandarla. La firma la ponemos nosotros a mano
// (hof:grant --user <id> --signature), así que aquí solo se explica el proceso.

const GOLD = '#ffd56b';

export const hofNeedsSignature = (card) => Boolean(card?.hof) && !(card.hof.signature || card.hof.signature_url);

export function HofSignatureButton({ onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.button} accessibilityRole="button" activeOpacity={0.85}>
      <Ionicons name="create-outline" size={17} color={GOLD} />
      <Text style={styles.buttonText}>¿Quieres que aparezca tu firma?</Text>
    </TouchableOpacity>
  );
}

const STEPS = [
  ['pencil-outline', 'Firma en un folio blanco con rotulador o boli negro, grande y sin tachones.'],
  ['camera-outline', 'Hazle una foto de cerca, recta y con buena luz, sin sombras encima.'],
  ['logo-whatsapp', 'Mándala por privado al WhatsApp de cualquiera de los organizadores y dile tu nombre en la app.'],
  ['sparkles-outline', 'La pasamos a dorado y la ponemos en tu carta y en tu portada del perfil.'],
];

export function HofSignatureHelp({ onBack }) {
  return (
    <View style={styles.help}>
      <Ionicons name="create-outline" size={30} color={GOLD} />
      <Text style={styles.title}>Tu firma en la carta</Text>
      <Text style={styles.lead}>Ahora tu carta lleva tu nombre escrito a mano. Si nos mandas tu firma de verdad, la cambiamos por ella.</Text>
      {STEPS.map(([icon, text], i) => (
        <View key={icon} style={styles.step}>
          <View style={styles.stepNo}><Text style={styles.stepNoText}>{i + 1}</Text></View>
          <Ionicons name={icon} size={18} color={icon === 'logo-whatsapp' ? '#25D366' : GOLD} style={styles.stepIcon} />
          <Text style={styles.stepText}>{text}</Text>
        </View>
      ))}
      <TouchableOpacity onPress={onBack} style={styles.ok} accessibilityRole="button">
        <Text style={styles.okText}>Entendido</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', borderWidth: 1, borderColor: '#6b5521', backgroundColor: '#1a160c', borderRadius: 12, paddingVertical: 12, marginTop: 10 },
  buttonText: { color: GOLD, fontWeight: '800', fontSize: 15 },
  help: { alignSelf: 'stretch', backgroundColor: '#141210', borderWidth: 1, borderColor: '#3d3218', borderRadius: 18, padding: 20, alignItems: 'center' },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 8 },
  lead: { color: '#d4d4d8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 8 },
  step: { flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'stretch', marginTop: 12 },
  stepNo: { width: 22, height: 22, borderRadius: 11, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNoText: { color: '#2a1f05', fontWeight: '900', fontSize: 12 },
  stepIcon: { marginLeft: 10, marginTop: 2 },
  stepText: { flex: 1, color: '#e4e4e7', fontSize: 14, lineHeight: 20, marginLeft: 8 },
  ok: { backgroundColor: '#ff5a00', borderRadius: 12, paddingVertical: 13, alignItems: 'center', alignSelf: 'stretch', marginTop: 20 },
  okText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
