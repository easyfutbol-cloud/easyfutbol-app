import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../../api/client';
import { DEFAULT_AVATAR } from '../../utils/defaultAvatar';
import { PLUS } from '../plus/plusTheme';

const TEAM = { white: 'Blancas', black: 'Negras' };
const SHIRT = { white: 'camiseta blanca', black: 'camiseta negra' };
// Solo se explican los bloqueos que un Plus puede encontrarse.
const EXPLAINED = ['MULTIPLE_SEATS', 'SUSPENDED', 'UNDONE', 'LIMIT'];

const avatarSource = (uri) => {
  if (!uri) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(uri)) return { uri };
  return { uri: `${String(api?.defaults?.baseURL || '').replace(/\/api\/?$/, '')}${uri}` };
};

function Shirts({ from, to }) {
  const shirt = (color) => (
    <View style={[styles.shirt, color === 'white' ? styles.shirtWhite : styles.shirtBlack]}>
      <Ionicons name="shirt" size={17} color={color === 'white' ? '#0d0d0f' : '#fff'} />
    </View>
  );
  return (
    <View style={styles.shirts} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shirt(from)}<Ionicons name="arrow-forward" size={14} color={PLUS.muted} />{shirt(to)}
    </View>
  );
}

function PlusTag() {
  return <View style={styles.tag}><Text style={styles.tagText}>PLUS</Text></View>;
}

/** Cambio de equipo en la ficha del partido: pedirlo (Plus), ver el estado o cederle el sitio a otro. */
export default function TeamChangeCard({ matchId, enabled, currentColor, refreshKey, onChanged, onPlus }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef({});
  seen.current = { currentColor, onChanged };
  const told = useRef(null);

  const load = useCallback(async () => {
    if (!enabled || !matchId) return;
    try {
      const { data } = await api.get(`/matches/${matchId}/team-change`);
      const next = data?.data || null;
      setState(next);
      // Alguien aceptó mientras no mirabas: la pantalla aún enseña el equipo de antes.
      const { currentColor: shown, onChanged: notify } = seen.current;
      if (next?.color && shown && next.color !== shown && told.current !== next.color) {
        told.current = next.color;
        notify?.();
      }
    } catch {
      setState(null);
    }
  }, [enabled, matchId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load, refreshKey]);

  if (!enabled || !state) return null;

  const run = async (request, { silent = false } = {}) => {
    try {
      setBusy(true);
      const { data } = await request();
      if (!silent && data?.msg) Alert.alert('Cambio de equipo', data.msg);
      if (data?.moved || data?.color) onChanged?.();
    } catch (error) {
      Alert.alert('Cambio de equipo', error?.response?.data?.msg || 'No se pudo hacer el cambio. Inténtalo de nuevo.');
    } finally {
      await load();
      setBusy(false);
    }
  };

  const ask = () => Alert.alert(
    `Pasarte a ${TEAM[state.to_color]}`,
    state.slot_free
      ? `Hay sitio: te cambiamos ahora mismo y jugarás con ${SHIRT[state.to_color]}.`
      : `Avisaremos a los jugadores de ${TEAM[state.to_color]}. Si alguien quiere cambiarte el sitio, os cambiamos a los dos y te lo decimos.\n\nNo es seguro que salga: hasta entonces sigues en tu equipo. Se cierra ${state.cutoff_hours} horas antes del partido.`,
    [
      { text: 'Ahora no', style: 'cancel' },
      { text: state.slot_free ? 'Cambiarme' : 'Pedir el cambio', onPress: () => run(() => api.post(`/matches/${matchId}/team-change`)) },
    ]
  );

  const withdraw = () => Alert.alert('Retirar la solicitud', 'Dejaremos de buscarte un cambio y seguirás en tu equipo.', [
    { text: 'Seguir buscando', style: 'cancel' },
    { text: 'Retirar', style: 'destructive', onPress: () => run(() => api.delete(`/matches/${matchId}/team-change`), { silent: true }) },
  ]);

  const accept = (item) => Alert.alert(
    `Cambiar el sitio a ${item.name}`,
    `Pasarás a ${TEAM[item.your_new_color]}: lleva ${SHIRT[item.your_new_color]}. El cambio se hace al momento.`,
    [
      { text: 'Ahora no', style: 'cancel' },
      { text: 'Cambiar el sitio', onPress: () => run(() => api.post(`/team-changes/${item.id}/accept`)) },
    ]
  );

  const incoming = (state.incoming || []).map((item) => (
    <View key={item.id} style={[styles.card, styles.incoming]}>
      <View style={styles.row}>
        <Image source={avatarSource(item.avatar_url)} defaultSource={DEFAULT_AVATAR} style={styles.avatar} />
        <View style={styles.copy}>
          <Text style={styles.title}>{`${item.name} quiere tu sitio`}</Text>
          <Text style={styles.text}>{`Tú pasarías a ${TEAM[item.your_new_color]} y ganas ${state.reward} EasyPoints. Decides tú.`}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.button, styles.orange]} onPress={() => accept(item)} disabled={busy} accessibilityRole="button">
          <Text style={styles.orangeText}>Cambiar el sitio</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.ghost]} onPress={() => run(() => api.post(`/team-changes/${item.id}/decline`), { silent: true })} disabled={busy} accessibilityRole="button">
          <Text style={styles.ghostText}>No, gracias</Text>
        </TouchableOpacity>
      </View>
    </View>
  ));

  let own = null;
  if (state.mine) {
    own = (
      <View style={styles.card}>
        <View style={styles.row}>
          <Shirts from={state.color} to={state.to_color} />
          <View style={styles.copy}>
            <Text style={styles.title}>{`Buscando cambio a ${TEAM[state.mine.to_color]}`}</Text>
            <Text style={styles.text}>Te avisamos en cuanto alguien acepte. Mientras, sigues en tu equipo.</Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.button, styles.ghost, styles.single]} onPress={withdraw} disabled={busy} accessibilityRole="button">
          <Text style={styles.ghostText}>Retirar solicitud</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (!state.block || state.block === 'NOT_PLUS') {
    const locked = state.block === 'NOT_PLUS';
    own = (
      <TouchableOpacity style={[styles.card, styles.row]} onPress={locked ? onPlus : ask} disabled={busy} accessibilityRole="button"
        accessibilityLabel={locked ? 'Cambiar de equipo, ventaja de EasyFutbol Plus' : `Cambiarme a ${TEAM[state.to_color]}`}>
        <Shirts from={state.color} to={state.to_color} />
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{`¿Te pasas a ${TEAM[state.to_color]}?`}</Text>
            {locked ? <PlusTag /> : null}
          </View>
          <Text style={styles.text}>
            {locked ? 'Con Plus, la app busca a alguien que te cambie el sitio.' : state.slot_free ? 'Hay sitio: el cambio es inmediato.' : 'Buscamos a alguien que te cambie el sitio.'}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={PLUS.accent} /> : <Ionicons name="chevron-forward" size={18} color={PLUS.accent} />}
      </TouchableOpacity>
    );
  } else if (state.is_plus && EXPLAINED.includes(state.block)) {
    own = (
      <View style={[styles.card, styles.row]}>
        <Ionicons name="swap-horizontal" size={20} color={PLUS.muted} />
        <View style={styles.copy}>
          <Text style={styles.title}>Cambio de equipo</Text>
          <Text style={styles.text}>{state.block_msg}</Text>
        </View>
      </View>
    );
  }

  return <>{incoming}{own}</>;
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 20, backgroundColor: PLUS.ink, borderWidth: 1, borderColor: PLUS.line, marginBottom: 12 },
  incoming: { backgroundColor: '#1a1310', borderColor: '#FF5A00' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { color: '#fff', fontSize: 15, fontWeight: '900' },
  text: { color: PLUS.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#22252b' },
  shirts: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shirt: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  shirtWhite: { backgroundColor: '#f4f4f4', borderColor: '#fff' },
  shirtBlack: { backgroundColor: '#0b0b0d', borderColor: '#55555c' },
  tag: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: PLUS.accent },
  tagText: { color: PLUS.deep, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  button: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  single: { flex: 0, marginTop: 12 },
  orange: { flex: 1.4, backgroundColor: '#FF5A00' },
  orangeText: { color: '#0d0d0f', fontSize: 14, fontWeight: '900' },
  ghost: { borderWidth: 1, borderColor: 'rgba(255,255,255,.18)' },
  ghostText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
