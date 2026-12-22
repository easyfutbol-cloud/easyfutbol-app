// "Mi informe" en Inicio. Socio Plus: su media de los últimos partidos, unas
// barras y dos accesos (informe y gráficos). Sin Plus: un dato suyo de verdad.
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../api/client';
import { PLUS } from '../plus/plusTheme';

const decimal = (value) => String(value).replace('.', ',');
// Inicio se abre muchas veces y el informe solo cambia al publicar un acta.
// Sin Plus dura menos: si se acaba de suscribir, debe cambiar enseguida.
const FRESH_MS = 10 * 60 * 1000;
const FRESH_LOCKED_MS = 60 * 1000;
let cache = { token: null, at: 0, data: null };
export const clearReportCard = () => { cache = { token: null, at: 0, data: null }; };

export function trendText({ metric, recent, before }) {
  const what = metric === 'saves' ? 'paradas' : 'goles y asistencias';
  const base = `${what} por partido en ${recent.matches === 1 ? 'tu último partido' : `tus últimos ${recent.matches}`}`;
  if (before == null) return `${base}.`;
  if (recent.average === before) return `${base}, igual que antes.`;
  return `${base}. Antes, ${decimal(before)}.`;
}

export default function ReportHomeCard({ navigation, enabled }) {
  const [data, setData] = useState(null);

  useFocusEffect(useCallback(() => {
    if (!enabled) { setData(null); return undefined; }
    let active = true;
    (async () => {
      const token = await AsyncStorage.getItem('token').catch(() => null);
      if (cache.token === token && cache.data && Date.now() - cache.at < (cache.data.locked ? FRESH_LOCKED_MS : FRESH_MS)) { if (active) setData(cache.data); return; }
      const res = await api.get('/plus/report', { params: { summary: 1 } });
      cache = { token, at: Date.now(), data: res.data?.data || null };
      if (active) setData(cache.data);
    })().catch(() => {});
    return () => { active = false; };
  }, [enabled]));

  if (!enabled || !data) return null;
  const open = (tab) => navigation.navigate('PlusReport', { tab });

  if (data.locked) {
    if (!data.teaser) return null;
    return (
      <TouchableOpacity activeOpacity={0.88} onPress={() => open('summary')} accessibilityRole="button" accessibilityLabel={`Mi informe de jugador. ${data.teaser.value} ${data.teaser.text}`}>
        <LinearGradient colors={PLUS.hero} style={[styles.card, styles.row]}>
          <Text style={styles.big}>{data.teaser.value}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Mi informe de jugador</Text>
            <Text style={styles.text}>{data.teaser.text}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={PLUS.accent} />
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  const { summary } = data;
  if (!summary?.recent) return null;
  const max = Math.max(1, ...summary.bars.map((bar) => bar.value));
  return (
    <LinearGradient colors={PLUS.hero} style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">Mi informe de jugador</Text>
      <View style={[styles.row, { marginTop: 8 }]}>
        <Text style={styles.big}>{decimal(summary.recent.average)}</Text>
        <Text style={[styles.text, { flex: 1 }]}>{trendText(summary)}</Text>
        {summary.bars.length > 2 ? (
          <View style={styles.bars} accessible={false} importantForAccessibility="no-hide-descendants">
            {summary.bars.map((bar, i) => <View key={bar.match_id} style={[styles.bar, { height: 3 + (bar.value / max) * 41 }, i === summary.bars.length - 1 && styles.barLast]} />)}
          </View>
        ) : null}
      </View>
      <View style={[styles.row, { marginTop: 14, gap: 8 }]}>
        <TouchableOpacity style={[styles.button, styles.primary]} onPress={() => open('summary')} accessibilityRole="button"><Text style={[styles.buttonText, { color: PLUS.ink }]}>Ver informe</Text></TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={() => open('charts')} accessibilityRole="button"><Ionicons name="bar-chart" size={16} color={PLUS.bright} /><Text style={styles.buttonText}>Gráficos</Text></TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, marginTop: 16, borderWidth: 1, borderColor: PLUS.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: '#fff', fontSize: 17, fontWeight: '900' },
  big: { color: PLUS.bright, fontSize: 38, fontWeight: '900' },
  text: { color: PLUS.muted, fontSize: 14, lineHeight: 19 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 44 },
  bar: { width: 6, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: 'rgba(205,191,232,0.4)' },
  barLast: { backgroundColor: PLUS.accent },
  button: { flex: 1, minHeight: 46, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: PLUS.wash },
  primary: { backgroundColor: PLUS.accent },
  buttonText: { color: PLUS.bright, fontSize: 15, fontWeight: '900' },
});
