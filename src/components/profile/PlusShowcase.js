import { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../../api/client';
import { radii, spacing, typography } from '../../theme';
import { CoverArt } from './ProfileCover';
import WeeklyCard from './WeeklyCard';
import PlusSignatureSheet, { PlusSignatureButton } from './PlusSignatureSheet';
import { CARD_BY_KEY, PLUS_CARD_KEY } from '../../utils/weeklyCards';

const COVER_CODE = `CARD:${PLUS_CARD_KEY}`;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// Para quien aún no tiene media: una carta de muestra para que vea el diseño.
const SAMPLE_CARD = {
  overall: 84, tier: 'gold', position: 'forward', matches_played: 20,
  attributes: [
    { key: 'g', label: 'GOL', value: 86 }, { key: 'a', label: 'ASI', value: 78 }, { key: 'p', label: 'PAR', value: 61 },
    { key: 'v', label: 'VIC', value: 82 }, { key: 'm', label: 'MVP', value: 80 }, { key: 'e', label: 'EXP', value: 79 },
  ],
};

const sinceText = (since) => {
  const [y, m] = String(since || '').split('-').map(Number);
  return y && m ? `${MONTHS[m - 1]} ${y}` : null;
};

// Escaparate de la pantalla Plus: la portada Plus con la carta del jugador
// encima, como en su perfil. Si ya la tiene, puede ponérselas desde aquí.
export default function PlusShowcase({ isMember }) {
  const [width, setWidth] = useState(0);
  const [player, setPlayer] = useState(null);
  const [card, setCard] = useState(null);
  const [owned, setOwned] = useState(null);
  const [equipped, setEquipped] = useState(null);
  const [saving, setSaving] = useState(false);
  const [signHelp, setSignHelp] = useState(false);

  const load = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem('user');
      const user = stored ? JSON.parse(stored) : null;
      if (!user?.id) return;
      setPlayer({ name: user.name, nickname: user.nickname || null, avatarUrl: user.avatar_url || null });
      const [albumRes, profileRes] = await Promise.allSettled([
        api.get('/weekly-cards/me'),
        api.get(`/player-profile/${user.id}`),
      ]);
      if (albumRes.status === 'fulfilled') {
        setOwned((albumRes.value.data?.cards || []).find((c) => c.key === PLUS_CARD_KEY) || null);
        setEquipped(albumRes.value.data?.equipped_card_key || null);
      }
      if (profileRes.status === 'fulfilled') setCard(profileRes.value.data?.card || null);
    } catch {
      // Sin datos se enseña la carta de muestra.
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const theme = CARD_BY_KEY[PLUS_CARD_KEY];
  if (!theme) return null;
  const base = owned?.card || (card && !card.provisional ? card : null);
  const since = owned?.card?.plus?.since || null;
  const coverH = Math.round(width * 9 / 16);
  const cardW = Math.min(200, Math.round(width * 0.54));
  const overlap = Math.round(coverH * 0.42);
  const wearing = equipped === PLUS_CARD_KEY;

  const wear = async () => {
    try {
      setSaving(true);
      await api.put('/weekly-cards/me/equipped', { card_key: PLUS_CARD_KEY });
      await api.put('/player-profile/me/cover', { code: COVER_CODE }).catch(() => {});
      setEquipped(PLUS_CARD_KEY);
    } catch {
      // Si falla, el botón sigue ahí para reintentar.
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      <Text style={styles.eyebrow}>EDICIÓN ESPECIAL · SOLO PLUS</Text>
      <Text style={styles.title}>Tu carta y tu portada Plus</Text>
      {width ? (
        <View style={{ height: coverH - overlap + cardW * 1.45 }}>
          <View style={[styles.cover, { width, height: coverH }]}>
            <CoverArt code={COVER_CODE} animated extras={since ? { plus: { since } } : null} />
          </View>
          <View style={[styles.cardSlot, { top: coverH - overlap }]} pointerEvents="none">
            <WeeklyCard theme={theme} card={base || SAMPLE_CARD} name={player?.name || 'Tu nombre'} nickname={player?.nickname} avatarUrl={player?.avatarUrl} width={cardW} animated />
          </View>
        </View>
      ) : null}
      <Text style={styles.text}>
        {owned
          ? `Es tuya${sinceText(since) ? ` desde ${sinceText(since)}` : ''}: animada y con tu media real. La conservas mientras sigas siendo Plus.`
          : isMember
          ? 'Tu carta llegará a tu álbum después de tu primer partido, con aviso incluido.'
          : `Una carta que solo tienen los Plus${base ? ', con tu media real' : ''}, y su portada a juego con "Miembro desde". Te llega al hacerte Plus y es tuya mientras lo seas.`}
      </Text>
      {owned ? (
        <TouchableOpacity style={[styles.wear, wearing && styles.wearDone]} onPress={wear} disabled={saving || wearing} accessibilityRole="button">
          <Ionicons name={wearing ? 'checkmark-circle' : 'sparkles'} size={18} color={wearing ? '#F4C95D' : '#161109'} />
          <Text style={[styles.wearText, wearing && styles.wearTextDone]}>{wearing ? 'La llevas puesta' : saving ? 'Poniéndola…' : 'Ponerme carta y portada'}</Text>
        </TouchableOpacity>
      ) : null}
      {owned ? <PlusSignatureButton card={owned.card} onPress={() => setSignHelp(true)} /> : null}
      <Modal visible={signHelp} transparent animationType="fade" onRequestClose={() => setSignHelp(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSignHelp(false)}>
          <Pressable onPress={() => {}}>
            <PlusSignatureSheet
              card={owned?.card}
              onBack={() => setSignHelp(false)}
              onUpdated={(card) => { setOwned((o) => (o ? { ...o, card } : o)); setSignHelp(false); }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing(2.5) },
  eyebrow: { color: '#F4C95D', ...typography.overline },
  title: { color: '#fff', ...typography.heading, marginTop: 3, marginBottom: spacing(1.25) },
  cover: { borderRadius: radii.medium, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(244,201,93,0.45)' },
  cardSlot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  text: { color: 'rgba(255,255,255,0.78)', ...typography.body, textAlign: 'center', marginTop: spacing(1) },
  wear: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#F4C95D', borderRadius: radii.medium, marginTop: spacing(1.25) },
  wearDone: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(244,201,93,0.45)' },
  wearText: { color: '#161109', ...typography.bodyStrong, fontWeight: '900' },
  wearTextDone: { color: '#F4C95D' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', padding: 20 },
});
