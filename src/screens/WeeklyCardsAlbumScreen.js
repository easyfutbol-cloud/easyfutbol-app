import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { StackActions, useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { api } from '../api/client';
import WeeklyCard from '../components/profile/WeeklyCard';
import FlipCard from '../components/profile/FlipCard';
import CardBack from '../components/profile/CardBack';
import PackArt from '../components/profile/PackArt';
import PackOpening from '../components/profile/PackOpening';
import { markPackOpened, openedPacks, pendingPacks } from '../utils/cardPacks';
import { albumCardBack } from '../utils/cardBack';
import { SHIELD } from '../components/profile/PlayerCard';
import { hasCoverArt } from '../components/profile/ProfileCover';
import { FinDeAnoAlbumSlot } from '../components/profile/FinDeAnoTeaser';
import { HofSignatureButton, HofSignatureHelp, hofNeedsSignature } from '../components/profile/HofSignatureHelp';
import PlusSignatureSheet, { PlusSignatureButton } from '../components/profile/PlusSignatureSheet';
import { teaserPhase } from '../components/profile/finDeAnoTeaserDates';
import ReyesTeaser, { ReyesAlbumSlot, ReyesTeaserModal } from '../components/profile/ReyesTeaser';
import { REYES_WEEK, reyesPhase, reyesStatus } from '../components/profile/reyesTeaserDates';
import {
  CARD_BY_KEY, MONTH_NAMES, PLUS_CARD_KEY, POSITION_NAMES, VIA_LABELS, albumMonths, currentWeekStart, isSpecialCard, keyFor, shortDate, slotState,
} from '../utils/weeklyCards';

// Álbum de cartas semanales: un hueco por semana. Las ganadas se ven con la
// media de entonces; las perdidas quedan en gris; las futuras, con "?".
// Con userId en los parámetros se ve el álbum de otro jugador (solo lectura).

const ORANGE = '#ff5a00';
const GOLD = '#ffd56b';
const MONTHS = albumMonths();

function Shield({ width, fill, stroke, dashed, children }) {
  return (
    <View style={{ width, height: width * 1.45, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={width} height={width * 1.45} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Path d={SHIELD} fill={fill} stroke={stroke} strokeWidth={dashed ? 5 : 3} strokeDasharray={dashed ? '14 10' : undefined} />
      </Svg>
      {children}
    </View>
  );
}

/** Hueco de la carta Plus para quien no es Plus: lleva a la pantalla del Plus. */
function PlusLockedSlot({ width, onPress }) {
  return (
    <TouchableOpacity style={[styles.slot, { width }]} onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Carta Plus: hazte Plus para tenerla">
      <Shield width={width} fill="#0e0c08" stroke="#c9992e">
        <Ionicons name="lock-closed" size={18} color="#f2cf75" />
        <Text style={styles.plusSlotTitle}>Carta Plus</Text>
        <Text style={styles.plusSlotCta}>Hazte Plus</Text>
      </Shield>
      <Text style={styles.slotLabel} numberOfLines={1}>Plus</Text>
      <Text style={styles.slotSpecial}>Edición especial</Text>
    </TouchableOpacity>
  );
}

/** "oct 2026" a partir de "2026-10-14". */
const monthYear = (day) => {
  const [y, m] = String(day || '').split('-').map(Number);
  return y && m ? `${MONTH_NAMES[m - 1].toLowerCase()} ${y}` : null;
};

function Slot({ slot, state, owned, theme, width, mine, equipped, player, onOpen, sealed = false, onUnpack, onReyes, label: customLabel }) {
  const label = customLabel || (slot.week ? `Sem ${slot.week} · ${shortDate(slot.week_start)}` : 'Fin de año');
  // Reyes sin ganar: se ve el diseño y, al tocarlo, cómo conseguirla
  const reyes = Boolean(onReyes) && mine && state !== 'earned' && slot.week_start === REYES_WEEK && Boolean(reyesPhase());
  let body;
  if (reyes) {
    body = <ReyesAlbumSlot width={width} name={player.name} avatarUrl={player.avatarUrl} />;
  } else if (state !== 'earned' && slot.week === null && teaserPhase()) {
    // Fin de año aún sin repartir: silueta hasta el 20 de diciembre, luego el diseño.
    body = <FinDeAnoAlbumSlot width={width} name={player.name} avatarUrl={player.avatarUrl} />;
  } else if (sealed) {
    body = <PackArt width={width} tone={theme?.key === PLUS_CARD_KEY ? 'plus' : 'brand'} />;
  } else if (state === 'earned') {
    body = (
      <View>
        <WeeklyCard theme={theme} card={owned.card} name={player.name} nickname={player.nickname} avatarUrl={player.avatarUrl} width={width} animated={false} />
        {equipped ? <View style={styles.equippedBadge}><Ionicons name="checkmark" size={12} color="#000" /></View> : null}
      </View>
    );
  } else if (state === 'current') {
    body = (
      <Shield width={width} fill="#1b1b1e" stroke={ORANGE} dashed>
        <Ionicons name="hourglass-outline" size={20} color={ORANGE} />
        <Text style={styles.slotStrong}>Esta semana</Text>
        <Text style={styles.slotSmall} numberOfLines={2}>{theme?.title}</Text>
      </Shield>
    );
  } else if (state === 'missed') {
    body = (
      <Shield width={width} fill="#202023" stroke="#2c2c30">
        <Ionicons name="close-circle-outline" size={20} color="#55555c" />
        <Text style={[styles.slotSmall, { color: '#6b6b73' }]}>{mine ? 'No jugaste' : 'Sin carta'}</Text>
      </Shield>
    );
  } else {
    body = (
      <Shield width={width} fill="#141416" stroke="#232326">
        <Text style={styles.slotQuestion}>?</Text>
      </Shield>
    );
  }
  return (
    <TouchableOpacity
      style={[styles.slot, { width }]}
      onPress={reyes ? onReyes : sealed ? () => onUnpack(owned) : state === 'earned' ? () => onOpen(owned) : undefined}
      disabled={state !== 'earned' && !reyes}
      activeOpacity={0.85}
      accessibilityRole={state === 'earned' || reyes ? 'button' : 'text'}
      accessibilityLabel={reyes ? 'Carta de Reyes: ver cómo conseguirla' : sealed ? 'Abrir tu carta nueva' : state === 'earned' ? `Ver la carta ${theme?.title}` : `${label}: ${state === 'missed' ? 'sin carta' : state === 'current' ? 'esta semana' : 'por llegar'}`}
    >
      {body}
      <Text style={styles.slotLabel} numberOfLines={1}>{sealed ? 'Sin abrir' : label}</Text>
      {sealed ? <Text style={styles.slotSpecial}>Toca para abrirla</Text> : null}
      {reyes ? <Text style={styles.slotLegend}>Cómo conseguirla</Text> : theme?.level === 'legendary' && !sealed && state !== 'future' ? <Text style={styles.slotLegend}>Legendaria</Text> : null}
      {theme?.level === 'special' && !sealed ? <Text style={styles.slotSpecial}>Edición especial</Text> : null}
    </TouchableOpacity>
  );
}

function CurrentWeek({ current, position, positionFrom, challenges, onChoosePosition }) {
  if (!current) return null;
  let text;
  if (current.earned) text = '¡Ya tienes la carta de esta semana! Mírala en el álbum.';
  else if (current.welcome) text = 'Si has jugado algún partido en 2026, esta carta es tuya. Te llegará en cuanto se reparta.';
  else text = `Juega 2 partidos esta semana (llevas ${current.matches_played})${current.challenge ? `, o cumple tu reto de ${POSITION_NAMES[current.challenge.position].toLowerCase()}: ${current.challenge.text.toLowerCase()}.` : '.'}`;
  return (
    <View style={[styles.currentBox, current.legendary && { borderColor: GOLD }]}>
      <View style={styles.rowBetween}>
        <Text style={styles.currentKicker}>ESTA SEMANA · HASTA EL {shortDate(current.ends_on).toUpperCase()}</Text>
        {current.legendary ? <Text style={styles.legendTag}>Legendaria</Text> : null}
      </View>
      <Text style={styles.currentTitle}>{current.title}</Text>
      <Text style={styles.currentText}>{text}</Text>
      {!current.earned && !current.welcome ? (
        <View style={styles.progressRow}>
          {[0, 1].map((i) => <View key={i} style={[styles.progressDot, i < current.matches_played && { backgroundColor: ORANGE }]} />)}
          <Text style={styles.progressText}>{Math.min(current.matches_played, 2)} de 2 partidos</Text>
        </View>
      ) : null}
      {positionFrom ? <Text style={styles.currentNote}>Tu nueva posición cuenta para el reto desde el lunes {shortDate(positionFrom)}.</Text> : null}
      {!position ? (
        <TouchableOpacity onPress={onChoosePosition} style={styles.positionButton} accessibilityRole="button">
          <Ionicons name="shirt-outline" size={16} color="#fff" />
          <Text style={styles.positionButtonText}>Elige tu posición para tener reto semanal</Text>
        </TouchableOpacity>
      ) : null}
      {!position && challenges ? (
        <Text style={styles.currentNote}>
          {Object.entries(challenges).map(([pos, text]) => `${POSITION_NAMES[pos]}: ${text.toLowerCase()}`).join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

export default function WeeklyCardsAlbumScreen({ navigation, route }) {
  const otherId = route.params?.userId || null;
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [album, setAlbum] = useState(null);
  const [player, setPlayer] = useState({ name: route.params?.name || '', nickname: route.params?.nickname || null, avatarUrl: route.params?.avatarUrl || null });
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  // Hall of Fame sin firma: la ventana de la carta pasa a explicar cómo mandarla
  const [signHelp, setSignHelp] = useState(false);
  // Carta Plus: el dueño sube su firma (la aprobamos desde el panel)
  const [signPlus, setSignPlus] = useState(false);
  const closeOpen = () => { setOpen(null); setSignHelp(false); setSignPlus(false); };
  const [saving, setSaving] = useState(false);
  const [reyesOpen, setReyesOpen] = useState(false);
  // Cartas nuevas sin abrir: en el álbum salen como sobre. unpacking: las que se abren ahora.
  const [sealed, setSealed] = useState([]);
  const [unpacking, setUnpacking] = useState([]);
  const offered = useRef(false);
  const userIdRef = useRef(null);
  const mine = !otherId;

  const load = useCallback(async () => {
    try {
      setError(null);
      if (mine) {
        const stored = await AsyncStorage.getItem('user');
        const user = stored ? JSON.parse(stored) : null;
        userIdRef.current = user?.id || null;
        if (user) setPlayer((p) => ({ ...p, name: p.name || user.name, avatarUrl: p.avatarUrl || user.avatar_url || null, nickname: p.nickname || user.nickname || null }));
      }
      const res = await api.get(mine ? '/weekly-cards/me' : `/weekly-cards/players/${otherId}`);
      if (mine) {
        const pending = pendingPacks(res.data?.cards, await openedPacks(userIdRef.current));
        setSealed(pending.map((card) => card.key));
        // Al entrar (p. ej. desde el aviso de carta conseguida) se abren directamente, una vez.
        if (pending.length && !offered.current) setUnpacking(pending);
        offered.current = true;
      }
      setAlbum(res.data);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo cargar el álbum');
    }
  }, [mine, otherId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const weekly = useMemo(() => (album?.cards || []).filter((c) => !isSpecialCard(c.key)), [album]);
  const specials = useMemo(() => (album?.cards || []).filter((c) => isSpecialCard(c.key)), [album]);
  // Quien no es Plus ve el hueco de la carta Plus (is_plus llega del servidor; sin él no se enseña)
  const plusOwned = specials.find((c) => c.key === PLUS_CARD_KEY) || null;
  const showPlusSlot = mine && album?.is_plus === false && !specials.some((c) => c.key === PLUS_CARD_KEY);
  const byWeek = useMemo(() => Object.fromEntries(weekly.map((c) => [c.week_start, c])), [weekly]);
  const currentWeek = album?.current?.week_start || currentWeekStart();
  const tile = Math.floor((screenWidth - 32 - 2 * 12) / 3);
  const legendaries = weekly.filter((c) => CARD_BY_KEY[c.key]?.level === 'legendary').length;
  const total = weekly.length;

  const equip = async (key) => {
    try {
      setSaving(true);
      const res = await api.put('/weekly-cards/me/equipped', { card_key: key });
      setAlbum((a) => ({ ...a, equipped_card_key: res.data.equipped_card_key }));
      if (key) offerMatchingCover(key);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo cambiar tu carta');
    } finally {
      setSaving(false);
    }
  };

  // Carta con portada propia (legendaria, evento, Founders): ofrece ponerse
  // también la portada, a juego. Si falla la consulta, no se pregunta nada.
  const offerMatchingCover = async (key) => {
    try {
      const res = await api.get('/player-profile/me/covers');
      const cover = (res.data?.covers || []).find((c) => c.card_key === key && c.unlocked);
      if (!cover || !hasCoverArt(cover.code) || res.data?.equipped === cover.code) return;
      Alert.alert(
        '¿Portada a juego?',
        `Tu carta ${cover.name} tiene su propia portada. ¿Quieres ponerte también la portada para que vayan a juego?`,
        [
          { text: 'Ahora no', style: 'cancel' },
          {
            text: 'Sí, ponérmela',
            onPress: () => api.put('/player-profile/me/cover', { code: cover.code })
              .catch((e) => Alert.alert('Portada', e?.response?.data?.msg || 'No se pudo cambiar la portada')),
          },
        ]
      );
    } catch { /* sin portadas (servidor antiguo o sin red): no se ofrece */ }
  };

  const opened = (key) => {
    markPackOpened(userIdRef.current, key);
    setSealed((keys) => keys.filter((k) => k !== key));
  };
  const packSlot = (owned) => ({ sealed: Boolean(owned) && sealed.includes(owned.key), onUnpack: (card) => setUnpacking([card]) });

  const goMatches = () => {
    const exists = navigation.getState()?.routes?.some((r) => r.name === 'Matchs');
    navigation.dispatch(exists ? StackActions.popTo('Matchs') : StackActions.push('Matchs'));
  };
  const goPosition = () => navigation.navigate('SportProfile');

  const signed = album?.signature ? { signature: album.signature } : null; // firma todas sus cartas (Plus)
  const openTheme = open ? CARD_BY_KEY[open.key] : null;
  const openWidth = open ? Math.min(screenWidth - 80, 300, (screenHeight - (mine && (hofNeedsSignature(open.card) || open.key === PLUS_CARD_KEY) ? 470 : 400)) / 1.45) : 0;
  return (
    <View style={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityLabel="Volver"><Ionicons name="chevron-back" size={24} color="#fff" /></TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{mine ? 'Mi álbum 2027' : `Álbum de ${player.name || 'jugador'}`}</Text>
        <View style={{ width: 36 }} />
      </View>
      {!album && !error ? <ActivityIndicator color={ORANGE} style={{ marginTop: 40 }} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {album ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.count}>{total} de 53 cartas{legendaries ? ` · ${legendaries} ${legendaries === 1 ? 'legendaria' : 'legendarias'}` : ''}{specials.length ? ` · ${specials.length} edición especial` : ''}</Text>
          <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.round((total / 53) * 100)}%` }]} /></View>
          {mine ? (
            <Text style={styles.rules}>Cada semana hay una carta nueva. Es tuya si juegas 2 partidos o cumples el reto de tu posición en uno, también en las legendarias. La que no consigas esa semana, se pierde.</Text>
          ) : null}
          {mine ? (
            <CurrentWeek current={album.current} position={album.position} positionFrom={album.position_counts_from} challenges={album.challenges} onChoosePosition={goPosition} />
          ) : null}
          {mine ? <ReyesTeaser album={album} name={player.name} avatarUrl={player.avatarUrl} onMatches={goMatches} onPosition={goPosition} /> : null}
          {specials.length || showPlusSlot ? (
            <View style={styles.month}>
              <View style={styles.rowBetween}>
                <Text style={styles.monthTitle}>Edición especial</Text>
                <Text style={[styles.monthCount, { color: '#ffb07a' }]}>No cuentan para las 53</Text>
              </View>
              <View style={styles.grid}>
                {specials.map((owned) => (
                  <Slot key={owned.key} slot={{ week: null, week_start: owned.week_start }} state="earned" owned={owned} theme={CARD_BY_KEY[owned.key]} width={tile} mine={mine} {...packSlot(owned)}
                    equipped={owned.key === album.equipped_card_key} player={player} onOpen={setOpen}
                    label={owned.card?.founder_no ? `${CARD_BY_KEY[owned.key].title} · Nº ${owned.card.founder_no}` : owned.card?.hof?.no ? `${CARD_BY_KEY[owned.key].title} · Nº ${owned.card.hof.no}` : CARD_BY_KEY[owned.key].title} />
                ))}
                {showPlusSlot ? <PlusLockedSlot width={tile} onPress={() => navigation.navigate('Plus')} /> : null}
              </View>
              {/* Enviar la firma sin tener que abrir la carta Plus */}
              {mine && plusOwned ? <PlusSignatureButton card={plusOwned.card} onPress={() => { setOpen(plusOwned); setSignPlus(true); }} /> : null}
            </View>
          ) : null}
          {MONTHS.map((month) => {
            const got = month.slots.filter((s) => byWeek[s.week_start]).length;
            return (
              <View key={month.id} style={styles.month}>
                <View style={styles.rowBetween}>
                  <Text style={styles.monthTitle}>{month.title}</Text>
                  <Text style={[styles.monthCount, got === month.slots.length && { color: GOLD }]}>{got} de {month.slots.length}</Text>
                </View>
                <View style={styles.grid}>
                  {month.slots.map((slot) => {
                    const owned = byWeek[slot.week_start] || null;
                    const state = slotState(slot, owned, currentWeek);
                    const theme = CARD_BY_KEY[owned?.key || keyFor(slot.week, album.sede)];
                    return (
                      <Slot key={slot.week_start} slot={slot} state={state} owned={owned} theme={theme} width={tile} mine={mine} {...packSlot(owned)}
                        equipped={owned && owned.key === album.equipped_card_key} player={player} onOpen={setOpen} onReyes={() => setReyesOpen(true)} />
                    );
                  })}
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      <ReyesTeaserModal visible={reyesOpen} onClose={() => setReyesOpen(false)} name={player.name} avatarUrl={player.avatarUrl} status={reyesStatus(album)} onMatches={goMatches} onPosition={goPosition} />
      <PackOpening
        item={unpacking[0]} player={player} look={signed} equippedKey={album?.equipped_card_key} left={unpacking.length - 1}
        onOpened={opened}
        onEquipped={(key) => setAlbum((a) => ({ ...a, equipped_card_key: key }))}
        onNext={() => setUnpacking((list) => list.slice(1))} onLater={() => setUnpacking([])}
      />
      <Modal visible={Boolean(open)} transparent animationType="fade" onRequestClose={closeOpen}>
        <Pressable style={styles.modalBackdrop} onPress={closeOpen}>
          {open && signPlus ? (
            <Pressable style={styles.modalBody} onPress={() => {}}>
              <PlusSignatureSheet card={open.card} name={player.name} onBack={() => setSignPlus(false)} />
            </Pressable>
          ) : open && signHelp ? (
            <Pressable style={styles.modalBody} onPress={() => {}}>
              <HofSignatureHelp onBack={() => setSignHelp(false)} />
            </Pressable>
          ) : open && openTheme ? (
            <Pressable style={styles.modalBody} onPress={() => {}}>
              {openTheme.level === 'legendary' ? <Text style={styles.legendTag}>Legendaria</Text> : null}
              {openTheme.level === 'special' ? <Text style={styles.specialTag}>Edición especial</Text> : null}
              <FlipCard key={open.key} width={openWidth} hint label={`${openTheme.title}, media ${open.card?.overall}`}
                back={<CardBack theme={openTheme} card={open.card} name={player.nickname || player.name} back={albumCardBack({ card: open.card, theme: openTheme })} width={openWidth} />}>
                <WeeklyCard theme={openTheme} card={open.card} name={player.name} nickname={player.nickname} avatarUrl={player.avatarUrl} width={openWidth} look={signed} animated />
              </FlipCard>
              <Text style={styles.modalTitle}>{openTheme.title}</Text>
              <Text style={styles.modalSub}>{openTheme.week ? `Semana ${openTheme.week} · ${openTheme.dates}` : open.key === PLUS_CARD_KEY ? (monthYear(open.card?.plus?.since) ? `Plus desde ${monthYear(open.card.plus.since)} · ${openTheme.dates}` : openTheme.dates) : open.card?.founder_no ? `Founder Nº ${open.card.founder_no} · ${openTheme.dates}` : open.card?.hof?.no ? `${openTheme.title} Nº ${open.card.hof.no} · ${openTheme.dates}` : open.card?.club ? openTheme.dates : 'Carta especial · 2026'}</Text>
              <Text style={styles.modalSub}>{VIA_LABELS[open.via] || ''} · media de entonces</Text>
              {mine ? (
                album.equipped_card_key === open.key ? (
                  <>
                    <View style={[styles.primary, { backgroundColor: '#2a2a2e' }]}><Text style={styles.primaryText}>La llevas puesta</Text></View>
                    <TouchableOpacity onPress={() => equip(null)} disabled={saving} style={styles.secondary} accessibilityRole="button">
                      <Text style={styles.secondaryText}>Volver a la carta clásica</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity onPress={() => equip(open.key)} disabled={saving} style={styles.primary} accessibilityRole="button">
                    {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Ponérmela en el perfil</Text>}
                  </TouchableOpacity>
                )
              ) : null}
              {mine ? <Text style={styles.modalHint}>En tu perfil se verá con este diseño y tu media de hoy.</Text> : null}
              {mine && hofNeedsSignature(open.card) ? <HofSignatureButton onPress={() => setSignHelp(true)} /> : null}
              {mine && open.key === PLUS_CARD_KEY ? <PlusSignatureButton card={open.card} onPress={() => setSignPlus(true)} /> : null}
              <TouchableOpacity onPress={closeOpen} style={styles.close} accessibilityRole="button"><Text style={styles.secondaryText}>Cerrar</Text></TouchableOpacity>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 56, paddingHorizontal: 12, paddingBottom: 10 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#fff', fontSize: 19, fontWeight: '800', textAlign: 'center' },
  content: { paddingHorizontal: 16, paddingBottom: 60 },
  error: { color: '#f87171', textAlign: 'center', marginTop: 30, paddingHorizontal: 24 },
  count: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 4 },
  bar: { height: 7, backgroundColor: '#232326', borderRadius: 4, marginTop: 8, overflow: 'hidden' },
  barFill: { height: 7, backgroundColor: ORANGE, borderRadius: 4 },
  rules: { color: '#a1a1aa', fontSize: 13, lineHeight: 19, marginTop: 12 },
  currentBox: { borderWidth: 1, borderColor: '#3a2416', backgroundColor: 'rgba(20,20,24,0.55)', borderRadius: 14, padding: 14, marginTop: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  currentKicker: { color: '#fdba74', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  currentTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 4 },
  currentText: { color: '#d4d4d8', fontSize: 14, lineHeight: 20, marginTop: 6 },
  currentNote: { color: '#a1a1aa', fontSize: 12, lineHeight: 17, marginTop: 8 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  progressDot: { width: 22, height: 8, borderRadius: 4, backgroundColor: '#3f3f46', marginRight: 6 },
  progressText: { color: '#a1a1aa', fontSize: 12, marginLeft: 4 },
  positionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: ORANGE, borderRadius: 10, paddingVertical: 10, marginTop: 12 },
  positionButtonText: { color: '#fff', fontWeight: '800', marginLeft: 8 },
  legendTag: { color: '#3f2a06', backgroundColor: GOLD, fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', alignSelf: 'center' },
  month: { marginTop: 22 },
  monthTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  monthCount: { color: '#a1a1aa', fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  slot: { alignItems: 'center' },
  slotLabel: { color: '#a1a1aa', fontSize: 11, marginTop: 5 },
  slotSpecial: { color: '#ffb07a', fontSize: 10, fontWeight: '800', marginTop: 1 },
  specialTag: { color: '#2a0f00', backgroundColor: '#ffb07a', fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', alignSelf: 'center' },
  slotLegend: { color: GOLD, fontSize: 10, fontWeight: '800', marginTop: 1 },
  slotStrong: { color: '#fdba74', fontSize: 12, fontWeight: '800', marginTop: 6 },
  slotSmall: { color: '#d4d4d8', fontSize: 11, marginTop: 3, textAlign: 'center', paddingHorizontal: 10 },
  plusSlotTitle: { color: '#f2cf75', fontSize: 12, fontWeight: '800', marginTop: 6 },
  plusSlotCta: { color: '#d4d4d8', fontSize: 11, marginTop: 3, textDecorationLine: 'underline' },
  slotQuestion: { color: '#3a3a40', fontSize: 34, fontWeight: '900' },
  equippedBadge: { position: 'absolute', top: 6, left: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalBody: { alignItems: 'center', width: '100%', maxWidth: 380, gap: 6 },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 10 },
  modalSub: { color: '#a1a1aa', fontSize: 13, textAlign: 'center' },
  modalHint: { color: '#71717a', fontSize: 12, textAlign: 'center', marginTop: 2 },
  primary: { backgroundColor: ORANGE, borderRadius: 12, paddingVertical: 13, alignItems: 'center', alignSelf: 'stretch', marginTop: 12 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondary: { paddingVertical: 10, alignItems: 'center', alignSelf: 'stretch' },
  secondaryText: { color: '#d4d4d8', fontWeight: '700' },
  close: { paddingVertical: 10, alignItems: 'center', alignSelf: 'stretch' },
});
