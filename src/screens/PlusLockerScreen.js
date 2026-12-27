// Vestuario Plus: el color de tu carta y tu portada Plus, el marco de tu foto y tu
// firma en todas tus cartas, con vista previa al momento. Quien no es Plus puede probarlo; para ponérselo, se suscribe.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api/client';
import { LookAvatar } from '../components/plus/look/PlayerLook';
import { SAMPLE_CARD } from '../components/profile/PlusShowcase';
import EquippedPlayerCard from '../components/profile/EquippedPlayerCard';
import PlusSignatureSheet, { PlusSignatureButton } from '../components/profile/PlusSignatureSheet';
import { CoverArt } from '../components/profile/ProfileCover';
import WeeklyCard from '../components/profile/WeeklyCard';
import { SocialAvatar } from '../components/social/SocialComponents';
import { colors, spacing } from '../theme';
import { paintCover } from '../utils/coverTheme';
import { goBackOrFallback } from '../utils/navigation';
import { FRAME_NAMES, PAINTS, canSign, paintFor } from '../utils/plusLook';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../utils/weeklyCards';

const chosen = (set, signature) => ({ paint: set.paint, frame: FRAME_NAMES[set.frame] ? set.frame : null, sign_all: Boolean(signature?.sign_all) });

function Option({ on, onPress, label, style, children }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[styles.option, on && styles.optionOn, style]} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}>
      {children}
    </TouchableOpacity>
  );
}

// El nombre de lo elegido va en el título: así todo cabe sin perder de vista la carta.
const Section = ({ title, value, hint, children }) => (
  <>
    <Text style={styles.section} accessibilityRole="header">{title}<Text style={styles.value}>{`  ${value}`}</Text></Text>
    <Text style={styles.hint}>{hint}</Text>
    <View style={styles.options}>{children}</View>
  </>
);

/**
 * Tu carta sobre tu portada, como en el perfil, con lo que se está probando.
 * Al tocar el marco (`other`) se enseña la carta que llevas puesta, porque toma
 * sus colores. Al tocar la firma, otra que no sea la Plus, que ya va firmada.
 */
function Preview({ look, me, card, equippedKey, other, unsigned }) {
  const plus = { ...card?.plus, paint: look.paint, ...(unsigned != null && { unsigned }) };
  const shown = card && !card.provisional ? card : SAMPLE_CARD;
  const worn = other === 'sign' && (equippedKey === PLUS_CARD_KEY || !canSign(equippedKey)) ? null : equippedKey;
  const swap = other && worn !== PLUS_CARD_KEY;
  return (
    <View style={styles.preview} accessible accessibilityLabel={swap ? 'Así se ve en la carta que llevas puesta' : 'Así se ven tu carta y tu portada Plus'}>
      <View style={[styles.cover, { borderColor: paintFor(look.paint).m }]}><CoverArt code={`CARD:${PLUS_CARD_KEY}`} extras={{ plus }} /></View>
      {swap ? (
        <EquippedPlayerCard equippedKey={worn} card={shown} look={look} name={me.name || 'Tu nombre'} avatarUrl={me.avatar_url} width={172} />
      ) : (
        <WeeklyCard theme={CARD_BY_KEY[PLUS_CARD_KEY]} card={{ ...shown, plus }} look={look} name={me.name || 'Tu nombre'} avatarUrl={me.avatar_url} width={172} />
      )}
    </View>
  );
}

export default function PlusLockerScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [me, setMe] = useState({});
  const [card, setCard] = useState(null); // su carta de hoy; sin ella se enseña una de muestra
  const [equippedKey, setEquippedKey] = useState(null);
  const [draft, setDraft] = useState(null); // { paint, frame, sign_all } que se está probando
  const [other, setOther] = useState(null); // 'sign' o 'frame': la vista previa enseña otra carta, para verlo en ella
  const [signing, setSigning] = useState(false); // hoja para mandar la firma
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const raw = await AsyncStorage.getItem('user');
      const user = raw ? JSON.parse(raw) : null;
      if (user) setMe(user);
      if (user?.id) api.get(`/player-profile/${user.id}`).then((res) => { setCard(res.data?.card || null); setEquippedKey(res.data?.user?.equipped_card_key || null); }).catch(() => {});
    } catch {}
    try {
      const next = (await api.get('/plus/locker')).data.data;
      setData(next);
      setDraft((current) => current || chosen(next.sets[next.active - 1], next.signature)); // al volver de hacerse Plus sigue lo que probaba
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo abrir tu vestuario');
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const header = (
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver" style={styles.back} onPress={() => goBackOrFallback(navigation)}>
        <Ionicons name="chevron-back" size={22} color="#fff" />
      </TouchableOpacity>
      <Text style={styles.heading} accessibilityRole="header">Vestuario</Text>
    </View>
  );
  if (!data || !draft) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.loading}>
          {error ? (
            <>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity style={styles.retry} onPress={load} accessibilityRole="button"><Text style={styles.retryText}>Reintentar</Text></TouchableOpacity>
            </>
          ) : <ActivityIndicator size="large" color={colors.orange} />}
        </View>
      </View>
    );
  }

  const worn = data.sets[data.active - 1];
  const saved = chosen(worn, data.signature);
  const idle = Object.keys(saved).every((key) => saved[key] === draft[key]);
  const signature = data.signature?.signature_url || null;
  const change = (piece) => { setDraft({ ...draft, ...piece }); setOther('sign_all' in piece ? 'sign' : 'frame' in piece ? 'frame' : null); };

  const save = async () => {
    try {
      setSaving(true);
      const { sign_all, ...pieces } = draft;
      const next = { ...worn, ...pieces };
      await api.put('/plus/locker', { ...next, slot: data.active, ...(data.signature && { sign_all }) });
      paintCover(draft.paint);
      setData((current) => ({ ...current, signature: current.signature && { ...current.signature, sign_all, unsigned: sign_all === saved.sign_all ? current.signature.unsigned : !sign_all }, sets: current.sets.map((set, i) => (i === current.active - 1 ? next : set)) }));
    } catch (e) {
      Alert.alert('Vestuario', e?.response?.data?.msg || 'No se pudo guardar. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <Preview look={{ ...draft, signature: draft.sign_all ? signature : null }} me={me} card={card} equippedKey={equippedKey} other={other} unsigned={draft.sign_all === saved.sign_all ? data.signature?.unsigned : !draft.sign_all} />

        <Section title="Color" value={paintFor(draft.paint).name} hint="De tu carta y tu portada Plus">
          {Object.entries(PAINTS).map(([key, paint]) => (
            <Option key={key} on={draft.paint === key} onPress={() => change({ paint: key })} label={`Color ${paint.name}`} style={styles.color}>
              <LinearGradient colors={[paint.l, paint.l, paint.m, paint.m, paint.x, paint.x]} locations={[0, 0.25, 0.25, 0.68, 0.68, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.swatch} />
            </Option>
          ))}
        </Section>
        <Section title="Marco" value={FRAME_NAMES[draft.frame] || 'Sin marco'} hint="En tu carta, con sus colores; en los partidos, con el tuyo">
          {[null, ...Object.keys(FRAME_NAMES)].map((key) => (
            <Option key={String(key)} on={draft.frame === key} onPress={() => change({ frame: key })} label={key ? `Marco ${FRAME_NAMES[key]}` : 'Sin marco'} style={styles.frame}>
              <LookAvatar look={{ frame: key, paint: draft.paint }} size={38} ring={2}><SocialAvatar uri={me.avatar_url} name={me.name} size={38} /></LookAvatar>
            </Option>
          ))}
        </Section>

        <Text style={styles.section} accessibilityRole="header">Firma</Text>
        {signature ? (
          <View style={styles.sign}>
            <Text style={styles.signText}>En el lugar de tu nombre en todas tus cartas, menos las del Hall of Fame</Text>
            <Switch value={draft.sign_all} onValueChange={(on) => change({ sign_all: on })} trackColor={{ false: '#3a3d45', true: colors.orange }} thumbColor="#fff" accessibilityLabel="Firmar todas mis cartas" />
          </View>
        ) : (
          <>
            <Text style={styles.hint}>
              {!data.is_plus ? 'Con Plus, tu firma va en el lugar de tu nombre en todas tus cartas'
                : data.signature ? 'Mándanosla y podrás ponerla en todas tus cartas' : 'Cuando te llegue tu carta Plus podrás mandarnos tu firma y ponerla en todas'}
            </Text>
            {data.is_plus && data.signature ? <PlusSignatureButton card={{ plus: data.signature }} onPress={() => setSigning(true)} /> : null}
          </>
        )}
      </ScrollView>

      <Modal visible={signing} transparent animationType="fade" onRequestClose={() => setSigning(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSigning(false)}>
          <Pressable onPress={() => {}}><PlusSignatureSheet card={{ plus: data.signature }} name={me.name} onBack={() => setSigning(false)} /></Pressable>
        </Pressable>
      </Modal>

      <View style={styles.footer}>
        {data.is_plus ? (
          <TouchableOpacity style={[styles.cta, idle && styles.ctaIdle]} onPress={save} disabled={idle || saving} accessibilityRole="button" accessibilityState={{ disabled: idle || saving, busy: saving }}>
            {saving ? <ActivityIndicator color="#0a0b0f" /> : <Text style={[styles.ctaText, idle && styles.ctaTextIdle]}>{idle ? 'Lo llevas puesto' : 'Guardar'}</Text>}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.cta} onPress={() => navigation.navigate('Plus')} accessibilityRole="button">
            <Text style={styles.ctaText}>Hazte Plus para ponértelo</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0a0b0f' },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing(3) },
  error: { color: '#d9dfe8', fontSize: 15, textAlign: 'center' },
  retry: { marginTop: 16, minHeight: 44, paddingHorizontal: 20, borderRadius: 14, backgroundColor: '#1b1e25', justifyContent: 'center' },
  retryText: { color: '#fff', fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing(2), paddingTop: 6, paddingBottom: 10 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#191c22', borderWidth: 1, borderColor: '#30343c' },
  heading: { color: '#fff', fontSize: 24, fontWeight: '900' },
  content: { paddingHorizontal: spacing(2), paddingBottom: 20 },
  preview: { height: 278, alignItems: 'center', justifyContent: 'flex-end' },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, height: 196, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  section: { color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 20 },
  hint: { color: '#a3a7b0', fontSize: 13, marginTop: 2, marginBottom: 10 },
  value: { color: '#c9ced8', fontWeight: '700' },
  options: { flexDirection: 'row', gap: 5 },
  option: { flex: 1, borderRadius: 14, backgroundColor: '#17191f', borderWidth: 2, borderColor: '#17191f', alignItems: 'center', justifyContent: 'center' },
  optionOn: { backgroundColor: '#262a33', borderColor: '#f4f4f6' },
  color: { height: 48 },
  frame: { height: 74 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  sign: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 2 },
  signText: { flex: 1, color: '#a3a7b0', fontSize: 13, lineHeight: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', padding: 20 },
  footer: { paddingHorizontal: spacing(2), paddingTop: 10, paddingBottom: 26, borderTopWidth: 1, borderTopColor: '#1b1e25' },
  cta: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.orange },
  ctaIdle: { backgroundColor: '#1b1e25' },
  ctaText: { color: '#0a0b0f', fontSize: 16, fontWeight: '900' },
  ctaTextIdle: { color: '#a3a7b0' },
});
