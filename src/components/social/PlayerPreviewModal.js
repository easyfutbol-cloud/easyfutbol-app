// Vista previa de un jugador al mantener pulsado su avatar (lista de inscritos
// de un partido). Usa el mismo perfil público, así que respeta lo que cada
// jugador decide enseñar; mientras carga muestra el nombre y la foto que ya
// tenemos del partido. Arriba va su portada, como en su perfil (mientras
// carga, el degradado de su color).
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api/client';
import { radii, spacing } from '../../theme';
import { PlayerTitleBadge } from '../engagement/Cosmetics';
import { LookAvatar } from '../plus/look/PlayerLook';
import { hasPlusFrame, lookTitle } from '../../utils/plusLook';
import { SocialAvatar } from './SocialComponents';
import EquippedPlayerCard from '../profile/EquippedPlayerCard';
import ProfileCover from '../profile/ProfileCover';
import { POSITION_LABELS, accentFor, withAlpha } from '../../utils/profileTheme';

const FORM_COLORS = { win: '#2fbf71', draw: '#8a8a8a', loss: '#e5383b' };
const FORM_LETTERS = { win: 'V', draw: 'E', loss: 'D' };

export default function PlayerPreviewModal({ player, onClose, onOpenProfile, friendStatus, onAddFriend }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const userId = player?.id;

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    setData(null);
    setError('');
    setLoading(true);
    api.get(`/player-profile/${userId}`)
      .then((response) => { if (!cancelled) setData(response.data || null); })
      .catch((err) => { if (!cancelled) setError(err.response?.data?.msg || 'No se pudo cargar el perfil'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId]);

  const user = data?.user || {};
  const accent = accentFor(user.profile_accent);
  const name = user.name || player?.username || 'Jugador';
  const isPlus = data ? Boolean(user.is_plus) : Boolean(player?.isPlus);
  const avatar = user.avatar_url || player?.rawAvatar || player?.avatar;
  const position = POSITION_LABELS[user.primary_position];
  const subtitle = [position, user.preferred_location].filter(Boolean).join(' · ');
  const form = (data?.recent_form || []).slice(0, 5);
  const streak = Number(data?.streak?.current || 0);

  return (
    <Modal visible={Boolean(player)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar vista previa">
        <Pressable style={[styles.sheet, { borderColor: withAlpha(accent.color, 0.35) }]} onPress={() => {}}>
          <View style={styles.band}>
            {data ? <ProfileCover code={user.cover_code} extras={user.cover_extras} /> : <LinearGradient colors={accent.banner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
            <LinearGradient colors={['rgba(17,21,27,0)', 'rgba(17,21,27,.6)', '#11151b']} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
          </View>

          <View style={[styles.avatarWrap, hasPlusFrame(user.look) && { marginBottom: 10 }]}>
            <LookAvatar look={user.look} frame={user.cosmetics?.frame} size={84} ring={3} animated>
              <SocialAvatar uri={avatar} name={name} size={84} />
            </LookAvatar>
            {user.shirt_number ? <View style={[styles.shirt, { backgroundColor: accent.color }]}><Text style={styles.shirtText}>{user.shirt_number}</Text></View> : null}
          </View>

          <Text numberOfLines={1} style={[styles.name, isPlus && styles.plusName]}>{name}</Text>
          {user.nickname ? <Text numberOfLines={1} style={[styles.nickname, { color: accent.color }]}>«{user.nickname}»</Text> : null}
          {lookTitle(user.look, user.cosmetics?.title) ? <PlayerTitleBadge title={lookTitle(user.look, user.cosmetics?.title)} style={styles.title} /> : null}
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

          {loading ? (
            <ActivityIndicator color={accent.color} style={{ marginVertical: spacing(2) }} />
          ) : error ? (
            <Text style={styles.error}>{error}</Text>
          ) : data ? (
            <>
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{Number(data.matches_played || 0)}</Text>
                  <Text style={styles.statLabel}>Partidos</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{streak > 0 ? `🔥 ${streak}` : '—'}</Text>
                  <Text style={styles.statLabel}>Racha</Text>
                </View>
              </View>

              {form.length ? (
                <View style={styles.formRow}>
                  <Text style={styles.formLabel}>Últimos partidos</Text>
                  <View style={styles.formDots}>
                    {form.map((item, index) => (
                      <View key={`${item.match_id}-${index}`} style={[styles.formDot, { backgroundColor: FORM_COLORS[item.result] || '#555' }]}>
                        <Text style={styles.formDotText}>{FORM_LETTERS[item.result] || '·'}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {data.card ? (
                <View style={styles.cardWrap}>
                  <EquippedPlayerCard look={user.look} equippedKey={user.equipped_card_key} animated={false} card={data.card} name={name} nickname={user.nickname} avatarUrl={avatar} shirtNumber={user.shirt_number} width={150} compact />
                </View>
              ) : null}
            </>
          ) : null}

          <View style={styles.actions}>
            {friendStatus === 'none' && onAddFriend ? (
              <TouchableOpacity style={styles.secondary} onPress={() => onAddFriend(player)} accessibilityRole="button">
                <Ionicons name="person-add" size={15} color="#fff" />
                <Text style={styles.secondaryText}>Añadir</Text>
              </TouchableOpacity>
            ) : friendStatus === 'sent' ? (
              <View style={[styles.secondary, styles.disabled]}><Text style={styles.secondaryText}>Solicitud enviada</Text></View>
            ) : null}
            <TouchableOpacity style={[styles.primary, { backgroundColor: accent.color }]} onPress={() => onOpenProfile?.(player)} accessibilityRole="button">
              <Text style={styles.primaryText}>Ver perfil</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.72)', alignItems: 'center', justifyContent: 'center', padding: spacing(2) },
  sheet: { width: '100%', maxWidth: 360, backgroundColor: '#11151b', borderRadius: radii.large, borderWidth: 1, overflow: 'hidden', alignItems: 'center', paddingBottom: spacing(2) },
  // Misma proporción que la cabecera del perfil (360x150), para que la portada se lea igual
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 150, overflow: 'hidden' },
  avatarWrap: { marginTop: 90 },
  shirt: { position: 'absolute', right: -4, bottom: 0, minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderWidth: 2, borderColor: '#11151b' },
  shirtText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  name: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: spacing(1), paddingHorizontal: spacing(2) },
  plusName: { color: '#D9DFE8' },
  nickname: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  title: { marginTop: 6 },
  subtitle: { color: '#aaa', fontSize: 13, marginTop: 6 },
  error: { color: '#bbb', fontSize: 13, marginVertical: spacing(2), paddingHorizontal: spacing(2), textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: spacing(1), marginTop: spacing(2), paddingHorizontal: spacing(2), alignSelf: 'stretch' },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,.05)', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  statValue: { color: '#fff', fontSize: 18, fontWeight: '900' },
  statLabel: { color: '#888', fontSize: 11, fontWeight: '700', marginTop: 2 },
  formRow: { marginTop: spacing(1.5), alignItems: 'center' },
  formLabel: { color: '#888', fontSize: 11, fontWeight: '700', marginBottom: 6 },
  formDots: { flexDirection: 'row', gap: 6 },
  formDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  formDotText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  cardWrap: { marginTop: spacing(1.5) },
  actions: { flexDirection: 'row', gap: spacing(1), marginTop: spacing(2), paddingHorizontal: spacing(2), alignSelf: 'stretch' },
  primary: { flex: 1, minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  secondary: { minHeight: 44, borderRadius: 12, paddingHorizontal: spacing(1.5), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,.09)' },
  secondaryText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.6 },
});
