import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../../api/client';
import { uploadForm } from '../../api/upload';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';

// Firma de la carta Plus: el jugador sube una foto de su firma, el servidor
// la deja en dorado sobre fondo transparente y queda pendiente hasta que un
// admin la aprueba (Panel → Firmas Plus). Aquí se ve en qué punto está.

const GOLD = '#F4C95D';
const BASE = String(api?.defaults?.baseURL || '').replace(/\/+$/, '');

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
    : state === 'rejected' ? 'Vuelve a subir tu firma'
    : 'Enviar mi firma para la carta Plus';
  return (
    <TouchableOpacity onPress={onPress} style={styles.button} accessibilityRole="button" activeOpacity={0.85}>
      <Ionicons name={state === 'pending' ? 'time-outline' : 'create-outline'} size={17} color={GOLD} />
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

const TIPS = [
  ['pencil-outline', 'Firma en un folio blanco con boli o rotulador negro, grande y sin tachones.'],
  ['camera-outline', 'Haz la foto de cerca, recta y con buena luz. Recórtala para que solo salga la firma.'],
  ['shield-checkmark-outline', 'La revisamos y, cuando esté aprobada, aparece en tu carta y te avisamos.'],
];

// Si la foto da problemas, nos la pueden mandar por WhatsApp y la ponemos desde
// Panel → Firmas Plus (botón "Poner firma recibida por WhatsApp").
const WHATSAPP_URL = `https://wa.me/34659152445?text=${encodeURIComponent('Hola, os mando la foto de mi firma para mi carta Plus de EasyFutbol. Mi nombre en la app es: ')}`;

export default function PlusSignatureSheet({ card, onUpdated, onBack }) {
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState(null);
  const plus = card?.plus || {};
  const state = plusSignatureState(card);

  const send = async (uri) => {
    try {
      setUploading(true);
      setFailed(null);
      const raw = await AsyncStorage.getItem('token');
      let token = raw;
      try { const parsed = JSON.parse(raw || 'null'); token = parsed?.access_token || parsed?.token || raw; } catch { /* token en texto */ }
      const form = new FormData();
      form.append('photo', { uri, type: 'image/jpeg', name: 'firma.jpg' });
      const res = await uploadForm(`${BASE}/weekly-cards/me/plus-signature`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.msg || 'No se pudo subir tu firma');
      const { signature_rejected: _rejected, ...rest } = plus;
      onUpdated?.({ ...card, plus: { ...rest, signature_pending: json.pending } });
      Alert.alert('Firma enviada', 'La revisamos y te avisamos cuando esté en tu carta.');
    } catch (e) {
      setFailed(e.message || 'No se pudo subir tu firma');
    } finally {
      setUploading(false);
    }
  };

  const pick = async (camera) => {
    try {
      const options = { mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [3, 1], quality: 0.9 };
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) return Alert.alert('Cámara', 'Activa el permiso de cámara en Ajustes para hacer la foto.');
      }
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]?.uri) return;
      await send(result.assets[0].uri);
    } catch (e) {
      setFailed(e.message || 'No se pudo abrir la cámara');
    }
  };

  const preview = plus.signature_pending?.url || plus.signature_url || null;
  return (
    <View style={styles.sheet}>
      <Ionicons name="create-outline" size={30} color={GOLD} />
      <Text style={styles.title}>Tu firma en la carta</Text>
      <Text style={styles.lead}>
        {state === 'pending' ? 'Ya tenemos tu firma. La estamos revisando y te avisamos cuando aparezca en tu carta.'
          : state === 'signed' ? 'Tu carta ya lleva tu firma. Si quieres cambiarla, sube otra y la revisamos.'
          : 'Tu carta Plus ya va firmada con tu nombre. Si quieres, sube una foto de tu firma real: la revisamos y la ponemos en su lugar.'}
      </Text>
      {state === 'rejected' ? (
        <View style={styles.rejected}>
          <Ionicons name="alert-circle" size={17} color="#f87171" />
          <Text style={styles.rejectedText}>No hemos podido poner tu última firma{plus.signature_rejected?.reason ? `: ${plus.signature_rejected.reason}` : ''}. Prueba con otra foto.</Text>
        </View>
      ) : null}
      {failed || state === 'rejected' ? (
        <View style={styles.whatsapp}>
          {failed ? <Text style={styles.failedText}>{failed}</Text> : null}
          <Text style={styles.whatsappText}>¿La foto te da problemas? Mándanosla por WhatsApp y la ponemos nosotros en tu carta.</Text>
          <TouchableOpacity
            style={styles.whatsappButton}
            onPress={() => Linking.openURL(WHATSAPP_URL).catch(() => Alert.alert('WhatsApp', 'No se pudo abrir WhatsApp. Escríbenos al 659 15 24 45.'))}
            accessibilityRole="button"
          >
            <Ionicons name="logo-whatsapp" size={18} color="#fff" />
            <Text style={styles.whatsappButtonText}>Enviar por WhatsApp</Text>
          </TouchableOpacity>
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
      {uploading ? <ActivityIndicator color={GOLD} style={styles.loader} /> : (
        <View style={styles.row}>
          <TouchableOpacity style={styles.primary} onPress={() => pick(true)} accessibilityRole="button">
            <Ionicons name="camera" size={18} color="#161109" />
            <Text style={styles.primaryText}>{state === 'pending' ? 'Cambiar foto' : 'Hacer foto'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghost} onPress={() => pick(false)} accessibilityRole="button">
            <Ionicons name="images-outline" size={18} color="#fff" />
            <Text style={styles.ghostText}>Galería</Text>
          </TouchableOpacity>
        </View>
      )}
      <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button">
        <Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', borderWidth: 1, borderColor: '#6b5521', backgroundColor: '#1a160c', borderRadius: 12, paddingVertical: 12, marginTop: 10 },
  buttonText: { color: GOLD, fontWeight: '800', fontSize: 15 },
  sheet: { alignSelf: 'stretch', backgroundColor: '#141210', borderWidth: 1, borderColor: '#3d3218', borderRadius: 18, padding: 20, alignItems: 'center' },
  title: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 8 },
  lead: { color: '#d4d4d8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 6 },
  whatsapp: { alignSelf: 'stretch', backgroundColor: 'rgba(37,211,102,0.08)', borderWidth: 1, borderColor: 'rgba(37,211,102,0.35)', borderRadius: 12, padding: 12, marginTop: 10 },
  failedText: { color: '#f87171', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  whatsappText: { color: '#d4d4d8', fontSize: 13, lineHeight: 18 },
  whatsappButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#25D366', borderRadius: 10, paddingVertical: 11, marginTop: 10 },
  whatsappButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  rejected: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', backgroundColor: 'rgba(248,113,113,0.1)', borderRadius: 10, padding: 10, marginTop: 8 },
  rejectedText: { flex: 1, color: '#fecaca', fontSize: 13, lineHeight: 18 },
  preview: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#0b0a08', borderRadius: 12, borderWidth: 1, borderColor: '#3d3218', paddingVertical: 12, marginTop: 10 },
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
