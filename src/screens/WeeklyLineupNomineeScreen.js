// "Estás nominado al 8 de la semana": se llega desde el aviso de nominación o
// desde la pantalla de votar. El vídeo "¡VÓTAME!" se hace solo: la app dibuja
// sus capas, el servidor las anima en un MP4 y se abre Instagram con él.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Linking, Platform, PixelRatio, Share } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { api } from '../api/client';
import { uploadForm } from '../api/upload';
import { BgLayer, CardLayer, FooterLayer, HeadlineLayer, LAYERS, VoteMePoster, voteMeMessage } from '../components/WeeklyLineupVoteMeCard';

const INSTAGRAM_GRADIENT = ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'];
const LAYER_COMPONENTS = { bg: BgLayer, headline: HeadlineLayer, card: CardLayer, footer: FooterLayer };

// Nativos: sin ellos (binarios viejos) se usa el menú de compartir del sistema.
let MediaLibrary = null;
try { MediaLibrary = require('expo-media-library/legacy'); } catch { MediaLibrary = null; }
let FileSystem = null;
try { FileSystem = require('expo-file-system/legacy'); } catch { FileSystem = null; }

const apiBase = () => (api?.defaults?.baseURL || '').replace(/\/+$/, '');
const publicBase = () => apiBase().replace(/\/api\/?$/, '');

async function authHeader() {
  const raw = await AsyncStorage.getItem('token');
  let token = raw;
  try { const parsed = JSON.parse(raw || 'null'); token = parsed?.access_token || parsed?.token || raw; } catch {}
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function WeeklyLineupNomineeScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [pollOpen, setPollOpen] = useState(false);
  const [nomination, setNomination] = useState(null);
  const [videoUri, setVideoUri] = useState(null);
  const [busy, setBusy] = useState(null);
  const layerRefs = useRef({});

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/weekly-lineup/current');
        if (cancelled) return;
        setPollOpen(!!res.data?.poll);
        setNomination(res.data?.my_nomination || null);
      } catch (e) {
        if (!cancelled) Alert.alert('Error', e?.response?.data?.msg || 'No se pudo cargar la votación');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []));

  // Dibuja las capas, las sube y descarga el MP4. Se hace una vez y se reutiliza.
  const ensureVideo = async () => {
    if (videoUri) return videoUri;
    if (!FileSystem) throw new Error('no-file-system');
    const form = new FormData();
    for (const [name, size] of Object.entries(LAYERS)) {
      // width/height van en puntos: así el PNG sale a los píxeles del vídeo.
      const uri = await captureRef(layerRefs.current[name], { format: 'png', result: 'tmpfile', width: size.width / PixelRatio.get(), height: size.height / PixelRatio.get() });
      form.append(name, { uri, type: 'image/png', name: `${name}.png` });
    }
    const res = await uploadForm(`${apiBase()}/weekly-lineup/vote-me-video`, { headers: await authHeader(), body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.url) throw new Error(json.msg || 'No se pudo crear el vídeo');
    const target = `${FileSystem.cacheDirectory}votame-${Date.now()}.mp4`;
    const download = await FileSystem.downloadAsync(`${publicBase()}${json.url}`, target);
    if (download.status !== 200) throw new Error('No se pudo descargar el vídeo');
    setVideoUri(download.uri);
    return download.uri;
  };

  const run = (key, task) => async () => {
    if (busy) return;
    try {
      setBusy(key);
      await task();
    } catch (e) {
      if (e?.message === 'no-file-system') {
        Alert.alert('Actualiza la app', 'Para crear el vídeo necesitas la última versión de EasyFutbol. Mientras, puedes compartir el texto.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Compartir texto', onPress: () => Share.share({ message: voteMeMessage(nomination) }) },
        ]);
        return;
      }
      Alert.alert('Error', e?.message || 'No se pudo preparar el vídeo. Inténtalo de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  const askLibraryPermission = async (writeOnly) => {
    const { granted } = await MediaLibrary.requestPermissionsAsync(writeOnly);
    if (!granted) {
      Alert.alert('Sin acceso a la galería', 'Activa el permiso de Fotos para EasyFutbol en los ajustes del móvil.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
      ]);
    }
    return granted;
  };

  const shareSheet = async (uri) => {
    if (!(await Sharing.isAvailableAsync())) {
      await Share.share({ message: voteMeMessage(nomination) });
      return;
    }
    await Sharing.shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: 'Pedir el voto' });
  };

  const handleInstagram = run('instagram', async () => {
    const uri = await ensureVideo();
    // iOS: se guarda en Fotos y se abre Instagram con el vídeo ya elegido
    // (historia, reel o publicación). Android: menú de compartir, donde sale Instagram.
    if (Platform.OS === 'ios' && MediaLibrary && (await Linking.canOpenURL('instagram://app'))) {
      if (!(await askLibraryPermission(false))) return;
      const asset = await MediaLibrary.createAssetAsync(uri);
      await Linking.openURL(`instagram://library?LocalIdentifier=${encodeURIComponent(asset.id)}`);
      return;
    }
    await shareSheet(uri);
  });

  const handleDownload = run('download', async () => {
    const uri = await ensureVideo();
    if (!MediaLibrary) { await shareSheet(uri); return; }
    if (!(await askLibraryPermission(true))) return;
    await MediaLibrary.saveToLibraryAsync(uri);
    Alert.alert('¡Guardado!', 'Tienes el vídeo en tu galería.');
  });

  const handleMore = run('share', async () => shareSheet(await ensureVideo()));

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#ff5a00" />
      </View>
    );
  }

  if (!pollOpen || !nomination) {
    return (
      <View style={styles.centered}>
        <TouchableOpacity style={styles.backFloating} onPress={() => navigation.goBack()} accessibilityRole="button">
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Ionicons name="star-outline" size={40} color="#444" />
        <Text style={styles.emptyTitle}>{pollOpen ? 'Esta semana no estás nominado' : 'La votación está cerrada'}</Text>
        <Text style={styles.emptySubtitle}>Cuando te nominen al 8 de la semana te avisaremos para que pidas el voto.</Text>
        <TouchableOpacity style={styles.link} onPress={() => navigation.navigate(pollOpen ? 'WeeklyLineupVote' : 'WeeklyLineupResult')}>
          <Text style={styles.linkText}>{pollOpen ? 'Ir a votar →' : 'Ver el último 8 ganador →'}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Capas a tamaño real (en puntos = píxeles / densidad) fuera de la pantalla, solo para capturarlas.
  const captureK = 1 / PixelRatio.get();

  return (
    <View style={styles.container}>
      <View style={styles.offscreen} pointerEvents="none">
        {Object.entries(LAYER_COMPONENTS).map(([name, Layer]) => (
          <View key={name} ref={(ref) => { layerRefs.current[name] = ref; }} collapsable={false} style={{ alignSelf: 'flex-start', backgroundColor: 'transparent' }}>
            <Layer k={captureK} nomination={nomination} />
          </View>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()} accessibilityRole="button">
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>

        <Text style={styles.kicker}>EL 8 DE LA SEMANA</Text>
        <Text style={styles.title}>¡Estás nominado!</Text>
        <Text style={styles.subtitle}>
          Eres candidato a <Text style={styles.strong}>{nomination.position_label.toLowerCase()}</Text>. Te hemos preparado un vídeo para pedir el voto: súbelo a Instagram antes del miércoles a las 19:00.
        </Text>

        <View style={styles.posterWrap}>
          <VoteMePoster width={230} nomination={nomination} />
          <View style={styles.playBadge}>
            <Ionicons name="play" size={13} color="#fff" />
            <Text style={styles.playText}>Vídeo animado · 7 s</Text>
          </View>
        </View>

        <TouchableOpacity onPress={handleInstagram} disabled={!!busy} accessibilityRole="button">
          <LinearGradient colors={INSTAGRAM_GRADIENT} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={styles.button}>
            {busy === 'instagram' ? <ActivityIndicator color="#fff" /> : (
              <>
                <Ionicons name="logo-instagram" size={20} color="#fff" />
                <Text style={styles.buttonText}>Subir a Instagram</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.secondary]} onPress={handleDownload} disabled={!!busy} accessibilityRole="button">
          {busy === 'download' ? <ActivityIndicator color="#fff" /> : (
            <>
              <Ionicons name="download-outline" size={20} color="#fff" />
              <Text style={styles.buttonText}>Descargar vídeo</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.link} onPress={handleMore} disabled={!!busy} accessibilityRole="button">
          <Text style={styles.linkText}>{busy === 'share' ? 'Preparando…' : 'Más opciones para compartir'}</Text>
        </TouchableOpacity>
        {busy ? <Text style={styles.hint}>Creando tu vídeo… tarda unos segundos.</Text> : null}
        <TouchableOpacity style={styles.link} onPress={() => navigation.navigate('WeeklyLineupVote')} accessibilityRole="button">
          <Text style={styles.linkMuted}>Ver la votación</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 48 },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  centered: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backFloating: { position: 'absolute', top: 16, left: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  emptyTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  emptySubtitle: { color: '#888', fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
  kicker: { color: '#ff8c4d', fontSize: 12, fontWeight: '900', letterSpacing: 2 },
  title: { color: '#fff', fontSize: 26, fontWeight: '900', marginTop: 4 },
  subtitle: { color: '#aaa', fontSize: 14, lineHeight: 20, marginTop: 6 },
  strong: { color: '#fff', fontWeight: '800' },
  posterWrap: { alignItems: 'center', marginVertical: 18 },
  playBadge: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  playText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  button: { minHeight: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  secondary: { backgroundColor: '#ff5a00' },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  hint: { color: '#888', fontSize: 12, textAlign: 'center' },
  link: { alignItems: 'center', paddingVertical: 12, marginTop: 2 },
  linkText: { color: '#ff8c4d', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  linkMuted: { color: '#888', fontSize: 13, fontWeight: '700' },
});
