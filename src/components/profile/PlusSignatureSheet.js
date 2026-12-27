import React from 'react';
import { Alert, Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';

// Firma de la carta Plus: el jugador nos manda la foto de su firma por WhatsApp
// (así podemos pedirle otra si no se ve bien) y un admin la pone desde Panel →
// Firmas Plus → "Poner firma recibida por WhatsApp". Aquí se ve en qué punto está.

const GOLD = '#cdbfe8'; // amatista, como el resto de Plus
const WHATSAPP_NUMBER = '34659152445';
const WHATSAPP_LABEL = '659\u00a015\u00a024\u00a045'; // espacios que no se parten entre líneas

/** Estado de la firma de una carta Plus: none | pending | rejected | signed (+ pending encima de una ya puesta). */
export function plusSignatureState(card) {
  const plus = card?.plus || {};
  if (plus.signature_pending) return 'pending';
  if (plus.signature_rejected && !plus.signature_url) return 'rejected';
  return plus.signature_url ? 'signed' : 'none';
}

export function PlusSignatureButton({ card, onPress }) {
  const state = plusSignatureState(card);
  const label = state === 'pending' ? 'Tu firma está en revisión'
    : state === 'signed' ? 'Cambiar mi firma'
    : state === 'rejected' ? 'Enviar otra firma'
    : 'Enviar mi firma';
  return (
    <TouchableOpacity onPress={onPress} style={styles.button} accessibilityRole="button" activeOpacity={0.85}>
      <Ionicons name={state === 'pending' ? 'time-outline' : 'create-outline'} size={17} color={GOLD} />
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

const TIPS = [
  ['pencil-outline', 'Firma en grande en un folio blanco, con rotulador negro. Con boli fino casi no se ve en la carta.'],
  ['camera-outline', 'Haz la foto de cerca, recta y con buena luz, sin sombras y que se vea solo la firma.'],
  ['logo-whatsapp', 'Mándanosla por WhatsApp: la ponemos en tu carta y te avisamos cuando esté.'],
];

const whatsappUrl = (name) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hola, os mando la foto de mi firma para mi carta Plus de EasyFutbol. Mi nombre en la app es: ${name || ''}`)}`;

export default function PlusSignatureSheet({ card, name, onBack }) {
  const plus = card?.plus || {};
  const state = plusSignatureState(card);
  const preview = plus.signature_pending?.url || plus.signature_url || null;
  const openWhatsApp = () => Linking.openURL(whatsappUrl(name)).catch(() => Alert.alert('WhatsApp', `No se pudo abrir WhatsApp. Mándanos la foto de tu firma al ${WHATSAPP_LABEL}.`));
  return (
    <View style={styles.sheet}>
      <Ionicons name="create-outline" size={30} color={GOLD} />
      <Text style={styles.title}>Tu firma en la carta</Text>
      <Text style={styles.lead}>
        {state === 'pending' ? 'Ya tenemos tu firma. La estamos revisando y te avisamos cuando aparezca en tu carta.'
          : state === 'signed' ? 'Tu carta ya lleva tu firma. Si quieres cambiarla, mándanos otra por WhatsApp.'
          : `Para firmar tus cartas necesitamos tu firma. Mándanos una foto por WhatsApp al ${WHATSAPP_LABEL} y la ponemos nosotros.`}
      </Text>
      {state === 'rejected' ? (
        <View style={styles.rejected}>
          <Ionicons name="alert-circle" size={17} color="#f87171" />
          <Text style={styles.rejectedText}>No hemos podido poner tu última firma{plus.signature_rejected?.reason ? `: ${plus.signature_rejected.reason}` : ''}. Mándanos otra por WhatsApp.</Text>
        </View>
      ) : null}
      {preview ? (
        <View style={styles.preview}>
          <Image source={{ uri: resolveSocialAvatarUrl(preview) }} resizeMode="contain" tintColor={GOLD} style={styles.previewImage} />
          <Text style={styles.previewLabel}>{state === 'pending' ? 'EN REVISIÓN' : 'EN TU CARTA'}</Text>
        </View>
      ) : null}
      {state !== 'pending' ? TIPS.map(([icon, text], i) => (
        <View key={icon} style={styles.step}>
          <View style={styles.stepNo}><Text style={styles.stepNoText}>{i + 1}</Text></View>
          <Ionicons name={icon} size={18} color={GOLD} style={styles.stepIcon} />
          <Text style={styles.stepText}>{text}</Text>
        </View>
      )) : null}
      {state !== 'pending' ? (
        <TouchableOpacity style={styles.whatsappButton} onPress={openWhatsApp} accessibilityRole="button">
          <Ionicons name="logo-whatsapp" size={19} color="#fff" />
          <Text style={styles.whatsappButtonText}>Enviar mi firma por WhatsApp</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button">
        <Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', borderWidth: 1, borderColor: '#5b4a80', backgroundColor: '#1c0f2e', borderRadius: 12, paddingVertical: 12, marginTop: 10 },
  buttonText: { color: GOLD, fontWeight: '800', fontSize: 15 },
  sheet: { alignSelf: 'stretch', backgroundColor: '#150b22', borderWidth: 1, borderColor: '#3b2458', borderRadius: 18, padding: 20, alignItems: 'center' },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 8 },
  lead: { color: '#d4d4d8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 6 },
  whatsapp: { alignSelf: 'stretch', backgroundColor: 'rgba(37,211,102,0.08)', borderWidth: 1, borderColor: 'rgba(37,211,102,0.35)', borderRadius: 12, padding: 12, marginTop: 10 },
  failedText: { color: '#f87171', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  whatsappText: { color: '#d4d4d8', fontSize: 13, lineHeight: 18 },
  whatsappButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', backgroundColor: '#25D366', borderRadius: 12, paddingVertical: 14, marginTop: 14 },
  whatsappButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  rejected: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', backgroundColor: 'rgba(248,113,113,0.1)', borderRadius: 10, padding: 10, marginTop: 8 },
  rejectedText: { flex: 1, color: '#fecaca', fontSize: 13, lineHeight: 18 },
  preview: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#0a0512', borderRadius: 12, borderWidth: 1, borderColor: '#3b2458', paddingVertical: 12, marginTop: 10 },
  previewImage: { width: '80%', height: 70 },
  previewLabel: { color: '#a1a1aa', fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: 6 },
  step: { flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'stretch', marginTop: 12 },
  stepNo: { width: 22, height: 22, borderRadius: 11, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNoText: { color: '#2a1f05', fontWeight: '900', fontSize: 12 },
  stepIcon: { marginLeft: 10, marginTop: 2 },
  stepText: { flex: 1, color: '#e4e4e7', fontSize: 14, lineHeight: 20, marginLeft: 8 },
  loader: { marginTop: 22, marginBottom: 6 },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 18 },
  primary: { flex: 1, flexDirection: 'row', gap: 7, minHeight: 48, borderRadius: 12, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#161109', fontWeight: '900', fontSize: 15 },
  ghost: { flexDirection: 'row', gap: 7, minHeight: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: '#3a3a3e', alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: '#fff', fontWeight: '800' },
  back: { minHeight: 40, justifyContent: 'center', marginTop: 6 },
  backText: { color: '#a1a1aa', fontWeight: '700' },
});
