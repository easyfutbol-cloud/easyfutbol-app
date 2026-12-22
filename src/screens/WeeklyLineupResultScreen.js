import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Share } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { api } from '../api/client';
import LineupPitch, { TEMPLATE_ASPECT_RATIO } from '../components/weeklyLineup/LineupPitch';

function parseDateOnly(value) {
  const str = String(value ?? '');
  // mysql2 devuelve las columnas DATE como Date, que Express serializa a ISO
  // completo ("2026-09-14T00:00:00.000Z") — no hay que volver a añadirle hora.
  if (str.length > 10) return new Date(str);
  return new Date(`${str}T12:00:00Z`);
}

function formatWeek(weekStart, weekEnd) {
  const opts = { day: '2-digit', month: '2-digit' };
  const start = parseDateOnly(weekStart).toLocaleDateString('es-ES', opts);
  const end = parseDateOnly(weekEnd).toLocaleDateString('es-ES', opts);
  return `${start} - ${end}`;
}

function buildShareText(poll, winners) {
  const lines = [`⚽ El 8 de la semana · ${formatWeek(poll.week_start, poll.week_end)}`, ''];
  const section = (label, list) => {
    lines.push(`${label}: ${(list || []).map((p) => p.name).join(', ') || '—'}`);
  };
  section('Portero', winners.portero);
  section('Defensa', winners.defensa);
  section('Centrocampistas', winners.centrocampista);
  section('Delanteros', winners.delantero);
  return lines.join('\n');
}

export default function WeeklyLineupResultScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [poll, setPoll] = useState(null);
  const [winners, setWinners] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const shareCardRef = useRef(null);

  const fetchResult = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/weekly-lineup/latest-result');
      setPoll(res.data?.poll || null);
      setWinners(res.data?.winners || null);
      setLoadError(null);
    } catch (e) {
      setLoadError(e?.response?.data?.msg || 'Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchResult();
    }, [fetchResult])
  );

  const handleShare = async () => {
    if (!poll || !winners) return;
    try {
      setSharing(true);
      const canShareImage = shareCardRef.current && (await Sharing.isAvailableAsync());
      if (canShareImage) {
        const uri = await captureRef(shareCardRef, { format: 'png', quality: 0.95 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir el 8 de la semana' });
        return;
      }
    } catch (e) {
      // si falla la captura, seguimos con el share de texto de siempre
    } finally {
      setSharing(false);
    }
    try {
      await Share.share({ message: buildShareText(poll, winners) });
    } catch {
      // cancelado por el usuario
    }
  };

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#ff5a00" />
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    );
  }

  if (!poll || !winners) {
    return (
      <View style={styles.centeredContainer}>
        <TouchableOpacity style={styles.backRowFloating} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={18} color="#ccc" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Ionicons name={loadError ? 'cloud-offline-outline' : 'trophy-outline'} size={40} color={loadError ? '#aaa' : '#444'} />
        <Text style={styles.emptyTitle}>{loadError ? 'No se ha podido cargar el 8' : 'Todavía no hay ningún 8 publicado'}</Text>
        <Text style={[styles.emptySubtitle, loadError && styles.errorSubtitle]}>{loadError || 'En cuanto se cierre la primera votación semanal aparecerá aquí.'}</Text>
        {loadError ? (
          <TouchableOpacity style={styles.retryButton} onPress={fetchResult} accessibilityRole="button">
            <Text style={styles.shareButtonText}>Reintentar</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={18} color="#ccc" />
        <Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>
      <Text style={styles.screenSubtitle}>{formatWeek(poll.week_start, poll.week_end)}</Text>

      {/* Las esquinas redondeadas van por fuera: la vista que se captura es recta,
          si no al compartir salen las esquinas transparentes (en blanco). */}
      <View style={styles.templateRound}>
        <View
          ref={shareCardRef}
          collapsable={false}
          style={styles.templateWrap}
          onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
        >
          <LineupPitch lineup={winners} containerWidth={containerWidth} onOpen={(userId) => navigation.navigate('PlayerSocialProfile', { userId })} />
        </View>
      </View>

      <TouchableOpacity style={styles.shareButton} onPress={handleShare} disabled={sharing}>
        {sharing ? <ActivityIndicator color="#fff" /> : (
          <>
            <Ionicons name="share-outline" size={18} color="#fff" />
            <Text style={styles.shareButtonText}>Compartir</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, paddingBottom: 40 },
  centeredContainer: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 12, color: '#fff', fontSize: 16 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  backRowFloating: { position: 'absolute', top: 16, left: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { color: '#ccc', fontSize: 13, fontWeight: '700' },
  emptyTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  emptySubtitle: { color: '#888', fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
  errorSubtitle: { color: '#ccc' },
  retryButton: { backgroundColor: '#ff5a00', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 26, marginTop: 18 },
  screenSubtitle: { color: '#999', fontSize: 13, marginBottom: 14, textAlign: 'center' },
  templateRound: { borderRadius: 16, overflow: 'hidden' },
  templateWrap: { width: '100%', aspectRatio: TEMPLATE_ASPECT_RATIO, overflow: 'hidden', backgroundColor: '#c1410a' },
  shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#ff5a00', borderRadius: 14, paddingVertical: 15, marginTop: 20 },
  shareButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
