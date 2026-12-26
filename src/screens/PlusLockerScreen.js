// Vestuario Plus: placa, marco animado, pintura, título, celebración de gol y
// contador, en tres conjuntos y con vista previa al momento. Quien no es Plus puede probárselo todo; para ponérselo, se suscribe.
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { api } from '../api/client';
import { LookAvatar, PlateArt, PlayerPlate } from '../components/plus/look/PlayerLook';
import { SocialAvatar } from '../components/social/SocialComponents';
import { GoalBurst } from '../components/plus/look/GoalCelebration';
import { CoverArt } from '../components/profile/ProfileCover';
import { SAMPLE_CARD } from '../components/profile/PlusShowcase';
import WeeklyCard from '../components/profile/WeeklyCard';
import { colors, spacing } from '../theme';
import { paintCover } from '../utils/coverTheme';
import { goBackOrFallback } from '../utils/navigation';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../utils/weeklyCards';
import { COUNTERS, FRAME_NAMES, GOALS, PAINTS, PLATE_NAMES, available, capital, monthName, paintFor, pieceName, sameLook } from '../utils/plusLook';

const TABS = [['plate', 'Placa'], ['frame', 'Marco'], ['paint', 'Pintura'], ['title', 'Título'], ['goal', 'Gol'], ['counter', 'Contador']];

function Option({ on, onPress, label, style, children, disabled }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.85} style={[styles.option, on && styles.optionOn, style]} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }} accessibilityLabel={label}>
      {children}
    </TouchableOpacity>
  );
}
const Label = ({ on, children }) => <Text numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{children}</Text>;

function Row({ on, name, hint, onPress, right }) {
  return (
    <Option on={on} onPress={onPress} style={styles.titleRow} label={`${name}. ${hint}`}>
      <View style={styles.flex}>
        <Text style={styles.titleName}>{name}</Text>
        <Text style={[styles.titleHint, on && styles.titleHintOn]}>{hint}</Text>
      </View>
      {right}
    </Option>
  );
}

/** Acceso a la pieza del mes desde las pestañas de placas y marcos. */
function MonthlyBanner({ monthly, onPress }) {
  const piece = monthly?.current || monthly?.next;
  if (!piece) return null;
  const { current } = monthly;
  const month = capital(monthName(piece.month_number));
  const title = current ? `Pieza de ${monthName(piece.month_number)}: ${pieceName(piece.code)}` : 'Pieza del mes';
  const hint = !current ? `La próxima, en ${month.toLowerCase()}` : current.owned ? 'Ya es tuya' : `Llevas ${current.played} de ${current.target} partidos`;
  const paint = paintFor(current ? piece.paint : 'titanio');
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[styles.monthly, { borderColor: paint.m, backgroundColor: paint.d }]} accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`}>
      <Ionicons name="gift" size={20} color={paint.l} />
      <View style={styles.flex}>
        <Text style={styles.titleName} numberOfLines={1}>{title}</Text>
        <Text style={[styles.titleHint, styles.titleHintOn]}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </TouchableOpacity>
  );
}

/** En la pestaña de pintura: la carta y la portada Plus con el color que se está probando. */
function PaintedCard({ look, me, card }) {
  const plus = { ...card?.plus, paint: look.paint };
  const shown = card && !card.provisional ? card : SAMPLE_CARD;
  return (
    <View style={styles.painted} accessible accessibilityLabel="Tu carta y tu portada Plus con esta pintura">
      <View style={styles.paintedCover}><CoverArt code={`CARD:${PLUS_CARD_KEY}`} extras={{ plus }} /></View>
      <WeeklyCard theme={CARD_BY_KEY[PLUS_CARD_KEY]} card={{ ...shown, plus }} look={look} name={me.name || 'Tu nombre'} avatarUrl={me.avatar_url} width={132} />
    </View>
  );
}

function Stage({ paint }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[paint.d, '#0a0b0f']} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" viewBox="0 0 390 312" preserveAspectRatio="xMidYMid slice">
        <Path d="M96 0L20 216H190L128 0ZM262 0L200 216H370L294 0Z" fill={paint.m} opacity={0.16} />
        <Path d="M92 0h40v6H92ZM258 0h40v6h-40Z" fill={paint.l} />
        <Path d="M0 212H390V312H0Z" fill="#101217" />
        <Path d="M60 212L-40 312M125 212L80 312M195 212V312M265 212L310 312M330 212L430 312M0 238H390M0 274H390" stroke="#242832" strokeWidth={1.5} fill="none" />
        <Ellipse cx={195} cy={204} rx={112} ry={19} fill={paint.x} />
        <Ellipse cx={195} cy={199} rx={112} ry={19} fill="#1b1e25" stroke={paint.m} strokeWidth={2.5} />
      </Svg>
    </View>
  );
}

export default function PlusLockerScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const [data, setData] = useState(null);
  const [me, setMe] = useState({});
  const [card, setCard] = useState(null); // su media de hoy, para enseñar la carta Plus pintada
  const [drafts, setDrafts] = useState(null); // los tres conjuntos tal como se están editando
  const [slot, setSlot] = useState(1);
  const [burst, setBurst] = useState(null); // { id, goal } mientras suena la celebración
  const [stage, setStage] = useState(null);
  const [tab, setTab] = useState('plate');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loaded = useRef(null); // los conjuntos tal como están guardados
  const load = useCallback(async () => {
    setError('');
    try {
      const raw = await AsyncStorage.getItem('user');
      const user = raw ? JSON.parse(raw) : null;
      if (user) setMe(user);
      // Sin la media se enseña una carta de muestra.
      if (user?.id) api.get(`/player-profile/${user.id}`).then((res) => setCard(res.data?.card || null)).catch(() => {});
    } catch {}
    try {
      const res = await api.get('/plus/locker');
      setData(res.data.data);
      const { active, sets } = res.data.data;
      const before = loaded.current;
      if (!before) setSlot(active);
      loaded.current = sets;
      // Al volver de otra pantalla se conserva lo que se estaba probando; lo
      // demás se actualiza (la pieza del mes se puede poner desde la suya).
      setDrafts((current) => (current && before ? sets.map((item, i) => (sameLook(current[i], before[i]) ? item : current[i])) : sets));
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo abrir tu vestuario');
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const back = (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver" style={styles.back} onPress={() => goBackOrFallback(navigation)}>
      <Ionicons name="chevron-back" size={22} color="#fff" />
    </TouchableOpacity>
  );
  if (!data || !drafts) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>{back}<Text style={styles.heading} accessibilityRole="header">Vestuario</Text></View>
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

  const draft = drafts[slot - 1];
  const paint = paintFor(draft.paint);
  const titles = data.titles || [];
  const look = { ...draft, title: titles.find((t) => t.code === draft.title)?.label || null, counter: (draft.counter && data.counters?.[draft.counter]) || null };
  const changed = !sameLook(draft, data.sets[slot - 1]);
  const worn = data.active === slot;
  const set = (key, value) => setDrafts((current) => current.map((item, i) => (i === slot - 1 ? { ...item, [key]: value } : item)));
  const play = (goal) => setBurst((current) => ({ id: (current?.id || 0) + 1, goal }));
  const pickSet = (next) => { setBurst(null); setSlot(next); };

  const save = async () => {
    try {
      setSaving(true);
      await api.put('/plus/locker', { ...draft, slot });
      paintCover(draft.paint);
      loaded.current = loaded.current.map((item, i) => (i === slot - 1 ? draft : item));
      setData((current) => ({ ...current, active: slot, sets: current.sets.map((item, i) => (i === slot - 1 ? draft : item)) }));
    } catch (e) {
      Alert.alert('Vestuario', e?.response?.data?.msg || 'No se pudo guardar. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const idle = worn && !changed;
  const owned = data.monthly?.owned || [];
  const monthlyBanner = <MonthlyBanner monthly={data.monthly} onPress={() => navigation.navigate('PlusMonthly')} />;

  const none = (key, label, style) => (
    <Option key="none" on={!draft[key]} onPress={() => set(key, null)} label={label} style={[styles.none, style]}><Label on={!draft[key]}>{label}</Label></Option>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {back}
        <Text style={[styles.heading, styles.flex]} accessibilityRole="header" numberOfLines={1}>Vestuario</Text>
        <View style={styles.sets}>
          {[1, 2, 3].map((n) => (
            <TouchableOpacity key={n} onPress={() => pickSet(n)} disabled={saving} style={[styles.set, slot === n && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: slot === n }} accessibilityLabel={`Conjunto ${n}${data.is_plus && data.active === n ? ', lo llevas puesto' : ''}`}>
              <Text style={[styles.tabText, slot === n && styles.tabTextOn]}>{n}</Text>
              {data.is_plus && data.active === n ? <View style={styles.worn} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.stage} onLayout={({ nativeEvent: { layout } }) => setStage({ width: layout.width, height: layout.height })}>
        <Stage paint={paint} />
        <View style={styles.hero}>
          {tab === 'paint' ? <PaintedCard look={look} me={me} card={card} /> : (
            <LookAvatar look={look} size={116} ring={4} animated>
              <SocialAvatar uri={me.avatar_url} name={me.name} size={116} />
            </LookAvatar>
          )}
        </View>
        {look.plate
          ? <PlayerPlate look={look} name={me.name || 'Tu nombre'} avatarUrl={me.avatar_url} height={78} animated />
          : <View style={styles.bare}><Text style={styles.bareName} numberOfLines={1}>{me.name || 'Tu nombre'}</Text>{look.title ? <Text style={[styles.bareTitle, { color: paint.l }]}>{look.title}</Text> : null}</View>}
        {burst ? <GoalBurst key={burst.id} goal={burst.goal} paint={draft.paint} width={stage?.width || width} height={stage?.height || 304} onDone={() => setBurst(null)} /> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsRow} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
        {TABS.map(([key, name]) => (
          <TouchableOpacity key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === key }}>
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={styles.flex} contentContainerStyle={styles.options}>
        {tab === 'plate' ? (
          <>
            {monthlyBanner}
            {available(PLATE_NAMES, owned).map(([key, name]) => (
              <Option key={key} on={draft.plate === key} onPress={() => set('plate', key)} label={`Placa ${name}`} style={styles.half}>
                <PlateArt plate={key} paint={draft.paint} radius={11} style={styles.plateThumb} />
                <Label on={draft.plate === key}>{name}</Label>
              </Option>
            ))}
            {none('plate', 'Sin placa', styles.full)}
          </>
        ) : null}
        {tab === 'frame' ? (
          <>
            {monthlyBanner}
            {available(FRAME_NAMES, owned).map(([key, name]) => (
              <Option key={key} on={draft.frame === key} onPress={() => set('frame', key)} label={`Marco ${name}`} style={styles.third}>
                <View style={styles.frameThumb}>
                  <LookAvatar look={{ frame: key, paint: draft.paint }} size={50} ring={3}><SocialAvatar uri={me.avatar_url} name={me.name} size={50} /></LookAvatar>
                </View>
                <Label on={draft.frame === key}>{name}</Label>
              </Option>
            ))}
            {none('frame', 'Sin marco', styles.full)}
          </>
        ) : null}
        {tab === 'paint' ? (
          <>
            <Text style={styles.note}>También cambia el color de tu carta Plus y de tu portada Plus.</Text>
            {Object.entries(PAINTS).map(([key, item]) => (
              <Option key={key} on={draft.paint === key} onPress={() => set('paint', key)} label={`Pintura ${item.name}`} style={styles.quarter}>
                <LinearGradient colors={[item.l, item.l, item.m, item.m, item.x, item.x]} locations={[0, 0.25, 0.25, 0.68, 0.68, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.swatch} />
                <Label on={draft.paint === key}>{item.name}</Label>
              </Option>
            ))}
          </>
        ) : null}
        {tab === 'title' ? (
          <>
            {titles.map((title) => {
              const on = draft.title === title.code;
              const locked = !title.unlocked;
              return (
                <Option key={title.code} on={on} disabled={locked} onPress={() => set('title', title.code)} style={styles.titleRow} label={`${title.label}. ${title.requirement}${locked ? `. Llevas ${title.progress} de ${title.target}` : ''}`}>
                  <View style={styles.flex}>
                    <Text style={[styles.titleName, on && styles.labelOn, locked && styles.locked]}>{title.label}</Text>
                    <Text style={[styles.titleHint, on && styles.titleHintOn]}>{title.requirement}</Text>
                  </View>
                  {locked ? <><Text style={styles.progress}>{title.progress}/{title.target}</Text><Ionicons name="lock-closed" size={14} color="#a3a7b0" /></> : on ? <Ionicons name="checkmark-circle" size={20} color="#fff" /> : null}
                </Option>
              );
            })}
            {none('title', 'Sin título', styles.full)}
          </>
        ) : null}
        {tab === 'goal' ? (
          <>
            <Text style={styles.note}>Sale con tus estadísticas cuando marcas, y quien jugó contigo puede verla en el resumen del partido. Toca una para probarla.</Text>
            {Object.entries(GOALS).map(([key, item]) => (
              <Row key={key} on={draft.goal === key} name={item.name} hint={item.hint} onPress={() => { set('goal', key); play(key); }} right={<Ionicons name="play" size={18} color={paint.l} />} />
            ))}
            {none('goal', 'Sin celebración', styles.full)}
          </>
        ) : null}
        {tab === 'counter' ? (
          <>
            <Text style={styles.note}>Un número en tu placa que sube partido a partido. Se ve en las alineaciones y no se reinicia si cambias de conjunto.</Text>
            {Object.entries(COUNTERS).map(([key, item]) => (
              <Row key={key} on={draft.counter === key} name={item.name} hint={item.hint} onPress={() => set('counter', key)} right={<Text style={styles.count}>{data.counters?.[key]?.value ?? 0}</Text>} />
            ))}
            {none('counter', 'Sin contador', styles.full)}
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {data.is_plus ? (
          <TouchableOpacity style={[styles.cta, idle && styles.ctaIdle]} onPress={save} disabled={idle || saving} accessibilityRole="button" accessibilityState={{ disabled: idle || saving, busy: saving }}>
            {saving ? <ActivityIndicator color="#0a0b0f" /> : <Text style={[styles.ctaText, idle && styles.ctaTextIdle]}>{idle ? 'Lo llevas puesto' : worn ? 'Guardar cambios' : changed ? 'Guardar y ponérmelo' : `Ponerme el conjunto ${slot}`}</Text>}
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
  stage: { overflow: 'hidden', paddingHorizontal: spacing(2), paddingBottom: 14 },
  hero: { height: 212, alignItems: 'center', justifyContent: 'center' },
  painted: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  paintedCover: { position: 'absolute', left: 0, right: 0, top: 8, height: 170, borderRadius: 16, overflow: 'hidden' },
  bare: { minHeight: 78, alignItems: 'center', justifyContent: 'center' },
  bareName: { color: '#fff', fontSize: 20, fontWeight: '900' },
  bareTitle: { fontSize: 13, fontWeight: '800', marginTop: 3 },
  sets: { flexDirection: 'row', gap: 6 },
  set: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17191f' },
  worn: { position: 'absolute', bottom: 6, width: 14, height: 3, borderRadius: 2, backgroundColor: '#35d07f' },
  note: { width: '100%', color: '#a3a7b0', fontSize: 13, lineHeight: 18, paddingHorizontal: 2, paddingBottom: 4 },
  count: { color: '#fff', fontSize: 18, fontWeight: '900' },
  tabsRow: { flexGrow: 0 },
  tabs: { flexGrow: 1, flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingVertical: 10 },
  tab: { flexGrow: 1, paddingHorizontal: 7, minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17191f' },
  tabOn: { backgroundColor: '#f4f4f6' },
  tabText: { color: '#d9dfe8', fontSize: 13, fontWeight: '800' },
  tabTextOn: { color: '#0a0b0f' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: spacing(2), paddingBottom: 14 },
  option: { borderRadius: 16, backgroundColor: '#17191f', padding: 4, borderWidth: 2, borderColor: '#17191f' },
  optionOn: { backgroundColor: '#262a33', borderColor: '#f4f4f6' },
  half: { flexBasis: '47%', flexGrow: 1 },
  third: { flexBasis: '30%', flexGrow: 1, alignItems: 'center' },
  quarter: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', paddingTop: 12 },
  full: { width: '100%' },
  monthly: { width: '100%', minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 9 },
  none: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  plateThumb: { height: 42 },
  frameThumb: { height: 84, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 48, height: 48, borderRadius: 24 },
  label: { color: '#d9dfe8', fontSize: 13, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 5 },
  labelOn: { color: '#fff' },
  titleRow: { width: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 9 },
  titleName: { color: '#fff', fontSize: 15, fontWeight: '900' },
  titleHint: { color: '#a3a7b0', fontSize: 12, marginTop: 2 },
  titleHintOn: { color: '#d9dfe8' },
  locked: { color: '#a3a7b0' },
  progress: { color: '#a3a7b0', fontSize: 13, fontWeight: '800' },
  footer: { paddingHorizontal: spacing(2), paddingTop: 10, paddingBottom: 26, borderTopWidth: 1, borderTopColor: '#1b1e25' },
  cta: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.orange },
  ctaIdle: { backgroundColor: '#1b1e25' },
  ctaText: { color: '#0a0b0f', fontSize: 16, fontWeight: '900' },
  ctaTextIdle: { color: '#a3a7b0' },
});
