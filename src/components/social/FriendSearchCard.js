// Tarjeta privada del perfil: cuántos amigos tienes y un buscador entre ellos.
// La lista se descarga entera la primera vez que tocas el buscador (páginas de
// 50, el máximo de /social/friends) y se filtra en el móvil, sin acentos.
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, typography } from '../../theme';
import { api } from '../../api/client';
import { SocialAvatar } from './SocialComponents';

const ORANGE = '#ff5a00';
const PAGE_SIZE = 50;
const MAX_PAGES = 20;
const MAX_RESULTS = 8;

const normalize = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export default function FriendSearchCard({ friendsCount = 0, groupsCount = 0, pendingCount = 0, onOpenSocial, onOpenFriend }) {
  const [query, setQuery] = useState('');
  const [friends, setFriends] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const loadingRef = useRef(false);

  const loadFriends = async () => {
    if (friends || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError('');
    try {
      const all = [];
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const response = await api.get('/social/friends', { params: { limit: PAGE_SIZE, page } });
        const items = response.data?.items || [];
        all.push(...items);
        if (!response.data?.has_more || items.length < PAGE_SIZE) break;
      }
      setFriends(all);
    } catch {
      setError('No se pudieron cargar tus amigos');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  const results = useMemo(() => {
    const needle = normalize(query);
    if (!needle || !friends) return [];
    return friends.filter((friend) => normalize(friend.name).includes(needle));
  }, [friends, query]);

  const searching = normalize(query).length > 0;

  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.header} onPress={onOpenSocial} activeOpacity={0.84} accessibilityRole="button" accessibilityLabel="Abrir Social">
        <View style={styles.icon}><Ionicons name="people" size={24} color={ORANGE} /></View>
        <View style={{ flex: 1 }}>
          <View style={styles.eyebrowRow}>
            <Text style={styles.eyebrow}>MIS AMIGOS</Text>
            <View style={styles.privatePill}>
              <Ionicons name="lock-closed" size={9} color="#9a9a9a" />
              <Text style={styles.privateText}>Solo lo ves tú</Text>
            </View>
          </View>
          <Text style={styles.count}>
            {Number(friendsCount)} <Text style={styles.countLabel}>{Number(friendsCount) === 1 ? 'amigo' : 'amigos'}</Text>
          </Text>
          <Text style={styles.meta}>{Number(groupsCount)} {Number(groupsCount) === 1 ? 'grupo' : 'grupos'}</Text>
          {pendingCount > 0 ? <Text style={styles.pending}>{pendingCount} novedades pendientes</Text> : null}
        </View>
        <Ionicons name="chevron-forward" color="#888" size={22} />
      </TouchableOpacity>

      {Number(friendsCount) > 0 ? (
        <>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#888" />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              onFocus={loadFriends}
              placeholder="Buscar entre tus amigos"
              placeholderTextColor="#777"
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Buscar entre tus amigos"
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Borrar búsqueda">
                <Ionicons name="close-circle" size={17} color="#777" />
              </TouchableOpacity>
            ) : null}
          </View>

          {searching ? (
            loading ? (
              <View style={styles.stateRow}><ActivityIndicator color={ORANGE} size="small" /><Text style={styles.stateText}>Cargando amigos...</Text></View>
            ) : error ? (
              <TouchableOpacity style={styles.stateRow} onPress={loadFriends} accessibilityRole="button">
                <Text style={styles.stateText}>{error} · <Text style={{ color: ORANGE }}>Reintentar</Text></Text>
              </TouchableOpacity>
            ) : results.length === 0 ? (
              <View style={styles.stateRow}><Text style={styles.stateText}>Ningún amigo coincide con «{query.trim()}»</Text></View>
            ) : (
              <View style={styles.results}>
                {results.slice(0, MAX_RESULTS).map((friend) => (
                  <TouchableOpacity key={friend.id} style={styles.result} onPress={() => onOpenFriend?.(friend)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Ver perfil de ${friend.name}`}>
                    <SocialAvatar uri={friend.avatar_url} name={friend.name} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.resultName, Boolean(Number(friend.is_plus || 0)) && styles.plusName]}>{friend.name}</Text>
                      {friend.preferred_location ? <Text numberOfLines={1} style={styles.resultMeta}>{friend.preferred_location}</Text> : null}
                    </View>
                    <Ionicons name="chevron-forward" color="#666" size={18} />
                  </TouchableOpacity>
                ))}
                {results.length > MAX_RESULTS ? (
                  <Text style={styles.more}>y {results.length - MAX_RESULTS} más · afina la búsqueda</Text>
                ) : null}
              </View>
            )
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'rgba(17,21,27,0.94)', borderRadius: radii.large, padding: spacing(2), marginBottom: spacing(2), borderWidth: 1, borderColor: 'rgba(255,90,0,.35)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 46, height: 46, borderRadius: 15, backgroundColor: 'rgba(255,90,0,.16)', alignItems: 'center', justifyContent: 'center' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  eyebrow: { color: ORANGE, ...typography.overline },
  privatePill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,.07)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  privateText: { color: '#9a9a9a', fontSize: 10, fontWeight: '700' },
  count: { color: colors.white, fontSize: 26, fontWeight: '900', marginTop: 2 },
  countLabel: { fontSize: 15, fontWeight: '700', color: '#ddd' },
  meta: { color: '#aaa', fontSize: 13 },
  pending: { color: ORANGE, fontWeight: '800', marginTop: 5 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, backgroundColor: '#1b1b1b', borderRadius: 12, paddingHorizontal: 12, minHeight: 44, borderWidth: 1, borderColor: '#262626' },
  searchInput: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 10 },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingHorizontal: 4 },
  stateText: { color: '#999', fontSize: 13 },
  results: { marginTop: 8 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 48 },
  resultName: { color: '#fff', fontSize: 15, fontWeight: '700' },
  plusName: { color: '#F4C95D' },
  resultMeta: { color: '#888', fontSize: 12, marginTop: 1 },
  more: { color: '#888', fontSize: 12, paddingTop: 4, paddingHorizontal: 4 },
});
