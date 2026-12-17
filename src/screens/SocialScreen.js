import React, { useCallback, useEffect, useMemo, useState } from 'react';
import CoverBackdrop from '../components/CoverBackdrop';
import { ActivityIndicator, Alert, BackHandler, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import useFocusLoad from '../utils/useFocusLoad';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import { EmptyState, FriendCard, SocialAvatar } from '../components/social/SocialComponents';
import FriendTile from '../components/social/FriendTile';
import TopPlayers from '../components/social/TopPlayers';
import FriendLeaguesList from '../components/social/FriendLeaguesList';
import { isAdminUser } from '../utils/friendLeagueRules';
import { trackFeature } from '../utils/featureUsage';
import WrappedBanner from '../components/wrapped/WrappedBanner';
import SocialHome from '../components/social/SocialHome';

// Social: tus amigos (cuadrícula), tus ligas, los tops de jugadores, invitaciones y
// solicitudes. Al escribir en el buscador se ven resultados en cualquier pestaña.
const SUBTITLES = { allFriends: 'Tus amigos', leagues: 'Ligas', top: 'Top jugadores', invitations: 'Invitaciones', requests: 'Solicitudes' };
const PERIODS = [['month', 'Este mes'], ['season', 'Temporada']];
const LINKED_TABS = ['requests', 'invitations', 'top', 'leagues'];

const matchDate = (value) => new Date(value).toLocaleString('es-ES', {
  weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

export default function SocialScreen({ navigation, route }) {
  const [tab, setTab] = useState(LINKED_TABS.includes(route.params?.tab) ? route.params.tab : 'friends');
  const [data, setData] = useState([]);
  const [friends, setFriends] = useState(null);
  const [leagues, setLeagues] = useState(null);
  const [publicLeagues, setPublicLeagues] = useState([]);
  const [leagueInvites, setLeagueInvites] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [top, setTop] = useState(null);
  const [topPeriod, setTopPeriod] = useState('month');
  const [topScope, setTopScope] = useState('sede');
  const [topCategory, setTopCategory] = useState('goals');
  const [myId, setMyId] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [homeInvites, setHomeInvites] = useState(null);
  const [homeRequests, setHomeRequests] = useState(null);
  const [openMatches, setOpenMatches] = useState(() => new Map());
  const [joinedIds, setJoinedIds] = useState(() => new Set());
  const searching = query.trim().length >= 2;

  useEffect(() => {
    AsyncStorage.getItem('user').then((raw) => {
      const user = raw ? JSON.parse(raw) : null;
      setMyId(user?.id ?? null);
      setIsAdmin(isAdminUser(user));
    }).catch(() => {});
  }, []);
  useEffect(() => {
    const tabParam = route.params?.tab;
    if (LINKED_TABS.includes(tabParam)) setTab(tabParam);
  }, [route.params?.tab]);
  // En una subpantalla (Top, Ligas, listas), el botón atrás de Android vuelve a la portada de Social.
  useEffect(() => {
    if (tab === 'friends') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setTab('friends'); return true; });
    return () => sub.remove();
  }, [tab]);
  useEffect(() => {
    if (tab === 'leagues') trackFeature('friend_leagues');
    if (tab === 'top') trackFeature('social_top');
  }, [tab]);

  const loadSummary = useCallback(() => {
    api.get('/friend-leagues').then((response) => setLeagueInvites(Number(response.data?.pending_invites || 0))).catch(() => setLeagueInvites(0));
  }, []);

  const loadSuggestions = useCallback(async () => {
    try {
      const response = await api.get('/social/suggestions?limit=15');
      setSuggestions((response.data?.items || []).map((item) => ({ ...item, sent: false })));
    } catch (_) {
      setSuggestions([]);
    }
  }, []);

  const addSuggestion = async (item) => {
    try {
      await api.post('/social/requests', { user_id: item.id });
      setSuggestions((prev) => prev.map((s) => (s.id === item.id ? { ...s, sent: true } : s)));
    } catch (error) { Alert.alert('Social', error.response?.data?.msg || 'No se pudo enviar la solicitud'); }
  };

  const shareInvite = async () => {
    try {
      const response = await api.get('/player-profile/me/share');
      await Share.share({ message: `⚽ Juega conmigo en EasyFutbol. Este es mi perfil: ${response.data.url}` });
    } catch (error) { Alert.alert('Invitar', error.response?.data?.msg || 'No se pudo preparar el enlace'); }
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      if (tab === 'friends') {
        // Portada: amigos + lo pendiente + partidos abiertos y los tuyos (para plazas y "Vas").
        const [response, invitesRes, requestsRes, matchesRes, mineRes] = await Promise.all([
          api.get('/social/friends/overview'),
          api.get('/social/match-invitations').catch(() => null),
          api.get('/social/requests/received').catch(() => null),
          api.get('/matches', { params: { only_open: 1 } }).catch(() => null),
          api.get('/me/inscriptions').catch(() => null),
        ]);
        setFriends(response.data?.items || []);
        setHomeInvites(invitesRes?.data?.items || []);
        setHomeRequests(requestsRes?.data?.items || []);
        const listOf = (r) => (Array.isArray(r?.data?.data) ? r.data.data : Array.isArray(r?.data) ? r.data : []);
        setOpenMatches(new Map(listOf(matchesRes).map((m) => [String(m.id), m])));
        setJoinedIds(new Set(listOf(mineRes)
          .filter((i) => ['', 'confirmed', 'confirmado', 'pending'].includes(String(i.status || '').toLowerCase()))
          .map((i) => String(i.match_id))));
      } else if (tab === 'allFriends') {
        const response = await api.get('/social/friends/overview');
        setFriends(response.data?.items || []);
      } else if (tab === 'leagues') {
        const response = await api.get('/friend-leagues');
        setLeagues(response.data?.items || []);
        setPublicLeagues(response.data?.public_items || []);
      } else if (tab === 'top') {
        const response = await api.get('/social/top', { params: { period: topPeriod, scope: topScope } });
        setTop(response.data);
        if (response.data?.scope && response.data.scope !== topScope) setTopScope(response.data.scope);
      } else {
        const response = await api.get(tab === 'invitations' ? '/social/match-invitations' : '/social/requests/received');
        setData(response.data?.items || []);
        if (tab === 'invitations') await loadSummary();
      }
    } catch (error) {
      // Si la lista falla se sigue pudiendo crear una liga o ver el ejemplo.
      if (tab === 'leagues') setLeagues((current) => current || []);
      if (tab !== 'leagues' || error.response?.status !== 404) Alert.alert('Social', error.response?.data?.msg || 'No se pudo cargar esta sección');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, topPeriod, topScope, loadSummary]);

  useFocusLoad(useCallback(() => { load(); loadSummary(); }, [load, loadSummary]));
  useFocusLoad(loadSuggestions);

  // Buscador: resultados con un pequeño retardo mientras se escribe.
  useEffect(() => {
    if (!searching) { setResults(null); return undefined; }
    const timer = setTimeout(async () => {
      try {
        const response = await api.get(`/social/users/search?q=${encodeURIComponent(query.trim())}`);
        setResults(response.data?.items || []);
      } catch (_) { setResults([]); }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, searching]);

  const act = async (path, method = 'patch', body) => {
    try { await api[method](path, body); await load(); await loadSummary(); }
    catch (error) { Alert.alert('Social', error.response?.data?.msg || 'No se pudo completar'); }
  };
  const addFromSearch = async (item) => {
    try {
      await api.post('/social/requests', { user_id: item.id });
      setResults((prev) => (prev || []).map((r) => (r.id === item.id ? { ...r, friendship_status: 'sent' } : r)));
    } catch (error) { Alert.alert('Social', error.response?.data?.msg || 'No se pudo enviar la solicitud'); }
  };

  const openPlayer = (userId) => navigation.navigate('PlayerSocialProfile', { userId });
  const openMatch = (match) => navigation.navigate('Match', { id: match.id, matchId: match.id });

  const category = top?.categories?.find((c) => c.key === topCategory) || top?.categories?.[0];
  const scopes = [['sede', top?.sede ? `Mi sede · ${top.sede}` : 'Mi sede'], ['all', 'Todas las sedes'], ['friends', 'Amigos']];

  const renderInvitation = (item) => {
      const active = ['pending', 'viewed'].includes(item.status);
      const remaining = Math.max(Number(item.capacity || 0) - Number(item.spots_taken || 0), 0);
      const openInvitation = async () => {
        if (item.status === 'pending') {
          try { await api.patch(`/social/match-invitations/${item.id}/view`); }
          catch (_) {}
        }
        navigation.navigate('Match', { id:item.match_id, matchId:item.match_id, invitationId:item.id });
      };
      return <View key={item.id} style={[styles.invitationCard, !active && styles.invitationInactive]}>
        <View style={styles.invitationTop}>
          <SocialAvatar uri={item.sender_avatar} name={item.sender_name} size={46}/>
          <View style={{flex:1}}><Text style={styles.invitationEyebrow}>{active ? 'TE INVITA A JUGAR' : 'INVITACIÓN CERRADA'}</Text><Text style={styles.friendName}>{item.sender_name}</Text></View>
          {item.status === 'pending' ? <View style={styles.newPill}><Text style={styles.newPillText}>NUEVA</Text></View> : null}
        </View>
        <View style={styles.invitationMatch}>
          <Text style={styles.invitationTitle}>{item.title}</Text>
          <Text style={styles.matchDate}>{matchDate(item.starts_at)}</Text>
          <View style={styles.invitationCapacity}><Ionicons name="people-outline" color={remaining ? '#70c98a' : '#d46d6d'} size={15}/><Text style={[styles.capacityText,!remaining&&{color:'#d46d6d'}]}>{remaining ? `${remaining} plazas libres` : 'Partido completo'}</Text></View>
        </View>
        {active ? <View style={styles.invitationActions}>
          <TouchableOpacity disabled={!remaining} style={[styles.openInvite,!remaining&&{opacity:.4}]} onPress={openInvitation}><Text style={styles.openInviteText}>Ver partido</Text><Ionicons name="arrow-forward" color="#080808" size={17}/></TouchableOpacity>
          <TouchableOpacity style={styles.declineInvite} onPress={() => Alert.alert('Rechazar invitación','Esta invitación dejará de aparecer como pendiente.',[{text:'Cancelar',style:'cancel'},{text:'Rechazar',style:'destructive',onPress:()=>act(`/social/match-invitations/${item.id}/decline`)}])}><Text style={styles.declineInviteText}>Rechazar</Text></TouchableOpacity>
        </View> : <Text style={styles.closedStatus}>{item.status === 'declined' ? 'Rechazada' : item.status === 'expired' ? 'Caducada' : 'Vista'}</Text>}
      </View>;
  };

  const openInvitation = async (item) => {
    if (item.status === 'pending') {
      try { await api.patch(`/social/match-invitations/${item.id}/view`); } catch (_) {}
    }
    navigation.navigate('Match', { id: item.match_id, matchId: item.match_id, invitationId: item.id });
  };
  const declineInvitation = (item) => Alert.alert('Rechazar invitación', 'Esta invitación dejará de aparecer como pendiente.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Rechazar', style: 'destructive', onPress: () => act(`/social/match-invitations/${item.id}/decline`) },
  ]);

  const renderHome = () => {
    if (!friends) return <ActivityIndicator color="#ff5a00" style={styles.loading} />;
    return <SocialHome
      friends={friends}
      invitations={homeInvites}
      requests={homeRequests}
      openMatches={openMatches}
      joinedIds={joinedIds}
      suggestions={suggestions.map((item) => ({ ...item, reason: suggestionReason(item) }))}
      leagueInvites={leagueInvites}
      onOpenPlayer={openPlayer}
      onOpenMatch={openMatch}
      onOpenInvitation={openInvitation}
      onDeclineInvitation={declineInvitation}
      onAcceptRequest={(item) => act(`/social/requests/${item.friendship_id}/accept`)}
      onRejectRequest={(item) => act(`/social/requests/${item.friendship_id}/reject`)}
      onSeeInvitations={() => setTab('invitations')}
      onSeeRequests={() => setTab('requests')}
      onAddSuggestion={addSuggestion}
      onQr={() => navigation.navigate('FriendQr', { mode: 'code' })}
      onScan={() => navigation.navigate('FriendQr', { mode: 'scan' })}
      onInvite={shareInvite}
      onTop={() => setTab('top')}
      onLeagues={() => setTab('leagues')}
      onHall={() => navigation.navigate('HallOfFame')}
      onAllFriends={() => setTab('allFriends')}
    />;
  };

  const renderAllFriends = () => {
    if (!friends) return <ActivityIndicator color="#ff5a00" style={styles.loading} />;
    return friends.length
      ? <View style={styles.grid}>{friends.map(friend=><FriendTile key={friend.id} friend={friend} style={styles.gridItem} onPress={()=>openPlayer(friend.id)} onOpenMatch={openMatch}/>)}</View>
      : <EmptyState title="Todavía no tienes amigos" body="Escanea el QR de alguien en el campo o añade a los jugadores que te sugerimos."/>;
  };

  const renderTop = () => <>
    <WrappedBanner navigation={navigation} variant="community" style={{ marginTop: 0, marginBottom: 14 }} />
    <TouchableOpacity style={styles.hallBanner} activeOpacity={.88} onPress={()=>navigation.navigate('HallOfFame')} accessibilityRole="button">
      <Ionicons name="trophy" size={26} color="#f4c95d"/>
      <View style={{flex:1}}><Text style={styles.hallTitle}>Hall of Fame</Text><Text style={styles.hallText}>Récords y clubes de EasyFutbol</Text></View>
      <Ionicons name="chevron-forward" size={18} color="#f4c95d"/>
    </TouchableOpacity>
    <View style={styles.filterRow}>
      {PERIODS.map(([key,label])=><Chip key={key} label={label} active={topPeriod===key} onPress={()=>setTopPeriod(key)}/>)}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
      {scopes.map(([key,label])=><Chip key={key} label={label} small active={topScope===key} onPress={()=>setTopScope(key)}/>)}
    </ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
      {(top?.categories||[]).map(c=><TouchableOpacity key={c.key} onPress={()=>setTopCategory(c.key)} style={[styles.category,category?.key===c.key&&styles.categoryOn]} accessibilityRole="tab" accessibilityState={{selected:category?.key===c.key}}>
        <Text style={styles.categoryEmoji}>{c.emoji}</Text>
        <Text style={[styles.categoryText,category?.key===c.key&&{color:'#fff'}]}>{c.title}</Text>
      </TouchableOpacity>)}
    </ScrollView>
    {loading&&!top?<ActivityIndicator color="#ff5a00" style={styles.loading}/>:<TopPlayers category={category} onOpenPlayer={openPlayer} myId={myId}/>}
  </>;

  const renderList = () => {
    if (loading) return <ActivityIndicator color="#ff5a00" style={styles.loading} />;
    if (!data.length) {
      return tab === 'invitations'
        ? <EmptyState icon="mail-outline" title="No tienes invitaciones" body="Cuando un amigo o una cuadrilla te invite a jugar, aparecerá aquí."/>
        : <EmptyState icon="person-add-outline" title="Sin solicitudes pendientes" body="Cuando alguien quiera añadirte aparecerá aquí."/>;
    }
    return data.map((item) => tab === 'invitations'
      ? renderInvitation(item)
      : <FriendCard key={item.friendship_id} item={item} onPress={()=>openPlayer(item.id)} actionLabel="Aceptar" onAction={() => act(`/social/requests/${item.friendship_id}/accept`)} secondaryLabel="Rechazar" onSecondary={() => act(`/social/requests/${item.friendship_id}/reject`)} />);
  };

  const renderSearch = () => {
    if (!results) return <ActivityIndicator color="#ff5a00" style={styles.loading} />;
    if (!results.length) return <EmptyState icon="search-outline" title="Sin resultados" body="Prueba con otro nombre o correo."/>;
    return <>
      <SectionHeading title="Resultados" hint="Jugadores encontrados por nombre o correo"/>
      {results.map(item=><FriendCard key={item.id} item={item} onPress={()=>openPlayer(item.id)} actionLabel={item.friendship_status==='none'?'Añadir':null} onAction={()=>addFromSearch(item)}/>)}
    </>;
  };

  const renderLeagues = () => {
    if (!leagues) return <ActivityIndicator color="#ff5a00" style={styles.loading} />;
    return <FriendLeaguesList items={leagues} publicItems={publicLeagues} onOpen={(leagueId)=>navigation.navigate('FriendLeagueDetail',{leagueId})} onCreate={()=>navigation.navigate('FriendLeagueEdit')} onOpenDemo={isAdmin?()=>navigation.navigate('FriendLeagueDetail',{demo:true}):null}/>;
  };

  return (
    <View style={styles.page}>
      <CoverBackdrop />
      <View style={styles.topBar}>
        {tab !== 'friends' && !searching ? (
          <TouchableOpacity style={styles.backButton} onPress={() => setTab('friends')} accessibilityRole="button" accessibilityLabel="Volver a Social">
            <Ionicons name="chevron-back" color="#fff" size={22}/>
          </TouchableOpacity>
        ) : null}
        <Text style={[styles.topTitle, tab !== 'friends' && !searching && styles.topTitleSub]} numberOfLines={1}>{searching ? 'Buscar' : SUBTITLES[tab] || 'Social'}</Text>
        {tab === 'friends' || searching ? <>
          <TouchableOpacity style={[styles.topIcon, searchOpen && styles.topIconOn]} onPress={() => { setSearchOpen((v) => !v); setQuery(''); }} accessibilityRole="button" accessibilityLabel={searchOpen ? 'Cerrar búsqueda' : 'Buscar jugadores'}>
            <Ionicons name={searchOpen ? 'close' : 'search'} color="#fff" size={18}/>
          </TouchableOpacity>
          <TouchableOpacity style={styles.topIcon} onPress={() => navigation.navigate('FriendQr', { mode: 'code' })} accessibilityRole="button" accessibilityLabel="Mi QR para añadir amigos">
            <Ionicons name="qr-code-outline" color="#fff" size={18}/>
          </TouchableOpacity>
          <TouchableOpacity style={styles.topIcon} onPress={() => navigation.navigate('SocialPrivacy')} accessibilityRole="button" accessibilityLabel="Privacidad social">
            <Ionicons name="shield-checkmark-outline" color="#fff" size={18}/>
          </TouchableOpacity>
        </> : null}
      </View>
      {searchOpen ? <View style={[styles.search,searching&&styles.searchActive]}><Ionicons name="search" color={searching?'#ff6a1a':'#777'} size={16}/><TextInput value={query} onChangeText={setQuery} autoFocus placeholder="Buscar jugadores por nombre o correo" placeholderTextColor="#666" style={styles.input} autoCapitalize="none" returnKeyType="search" />{query?<TouchableOpacity onPress={()=>setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Borrar búsqueda"><Ionicons name="close-circle" color="#777" size={17}/></TouchableOpacity>:null}</View> : null}
      <ScrollView style={styles.list} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); loadSummary(); loadSuggestions(); }} tintColor="#ff5a00" />}>
        {searching ? renderSearch() : tab === 'friends' ? renderHome() : tab === 'allFriends' ? renderAllFriends() : tab === 'leagues' ? renderLeagues() : tab === 'top' ? renderTop() : renderList()}
      </ScrollView>
    </View>
  );
}

const suggestionReason = (item) => [
  item.matches_together ? `${item.matches_together} ${item.matches_together === 1 ? 'partido' : 'partidos'} contigo` : null,
  item.mutual_friends ? `${item.mutual_friends} ${item.mutual_friends === 1 ? 'amigo' : 'amigos'} en común` : null,
].filter(Boolean).join(' · ');

function SectionHeading({ title, hint }) {
  return <View style={styles.resultsHeading}><Text style={styles.resultsTitle}>{title}</Text>{hint?<Text style={styles.resultsHint}>{hint}</Text>:null}</View>;
}

function Chip({ label, active, onPress, small }) {
  return <TouchableOpacity onPress={onPress} style={[styles.chip,small&&styles.chipSmall,active&&styles.chipOn]} accessibilityRole="button" accessibilityState={{selected:active}}><Text style={[styles.chipText,small&&{fontSize:11},active&&styles.chipTextOn]}>{label}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  page:{flex:1,backgroundColor:'#0b0b0d'}, topBar:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:16,paddingTop:4,paddingBottom:8}, topTitle:{flex:1,color:'#fff',fontSize:30,fontWeight:'900'}, topTitleSub:{fontSize:24}, topIcon:{width:38,height:38,borderRadius:19,backgroundColor:'rgba(255,255,255,0.08)',alignItems:'center',justifyContent:'center'}, topIconOn:{backgroundColor:'#ff5a00'}, backButton:{width:38,height:38,borderRadius:19,backgroundColor:'rgba(255,255,255,0.08)',alignItems:'center',justifyContent:'center'}, search:{marginHorizontal:16,marginTop:2,marginBottom:2,backgroundColor:'#18181b',borderRadius:12,height:40,flexDirection:'row',alignItems:'center',paddingHorizontal:12,gap:7,borderWidth:1,borderColor:'#28282d'},searchActive:{borderColor:'rgba(255,90,0,.55)',backgroundColor:'#1d1815'}, input:{flex:1,color:'#fff',fontSize:14,paddingVertical:0}, list:{flex:1}, content:{padding:16,paddingTop:8,paddingBottom:110},resultsHeading:{marginBottom:12},resultsTitle:{color:'#fff',fontSize:17,fontWeight:'900'},resultsHint:{color:'#77777e',fontSize:11,marginTop:3}, loading:{marginTop:50}, friendName:{color:'#fff',fontSize:16,fontWeight:'900'}, matchDate:{color:'#ff7a32',fontSize:11,fontWeight:'800',marginTop:4,textTransform:'capitalize'}, invitationCard:{backgroundColor:'#17191e',borderRadius:21,borderWidth:1,borderColor:'#30343d',padding:15,marginBottom:11},invitationInactive:{opacity:.58},invitationTop:{flexDirection:'row',alignItems:'center',gap:11},invitationEyebrow:{color:'#ff6a1a',fontSize:8,fontWeight:'900',letterSpacing:1,marginBottom:3},newPill:{backgroundColor:'#ff5a00',borderRadius:9,paddingHorizontal:8,paddingVertical:5},newPillText:{color:'#fff',fontSize:8,fontWeight:'900'},invitationMatch:{marginTop:13,padding:13,borderRadius:15,backgroundColor:'#101216'},invitationTitle:{color:'#fff',fontSize:15,fontWeight:'900'},invitationCapacity:{flexDirection:'row',alignItems:'center',gap:5,marginTop:9},capacityText:{color:'#70c98a',fontSize:10,fontWeight:'800'},invitationActions:{flexDirection:'row',gap:8,marginTop:12},openInvite:{flex:1,minHeight:43,borderRadius:13,backgroundColor:'#ff5a00',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},openInviteText:{color:'#080808',fontWeight:'900',fontSize:12},declineInvite:{minHeight:43,paddingHorizontal:15,borderRadius:13,borderWidth:1,borderColor:'#3b3e46',alignItems:'center',justifyContent:'center'},declineInviteText:{color:'#a8abb2',fontWeight:'800',fontSize:11},closedStatus:{color:'#777b84',fontSize:11,fontWeight:'800',marginTop:12,textAlign:'right'},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:12,marginTop:4},gridItem:{width:'48.3%'},
  hallBanner:{flexDirection:'row',alignItems:'center',gap:13,padding:15,borderRadius:18,backgroundColor:'#1a160c',borderWidth:1,borderColor:'rgba(244,201,93,.4)',marginBottom:14},hallTitle:{color:'#f4c95d',fontSize:16,fontWeight:'900'},hallText:{color:'#b9a878',fontSize:12,fontWeight:'700',marginTop:2},
  filterRow:{flexDirection:'row',gap:8,marginBottom:10},filterScroll:{gap:7,paddingBottom:12},
  chip:{flex:1,height:40,borderRadius:13,backgroundColor:'#17171a',borderWidth:1,borderColor:'#26262b',alignItems:'center',justifyContent:'center'},chipSmall:{flex:0,height:32,paddingHorizontal:12,borderRadius:16},
  chipOn:{backgroundColor:'#ff5a00',borderColor:'#ff5a00'},chipText:{color:'#a5a8ae',fontSize:13,fontWeight:'900'},chipTextOn:{color:'#fff'},
  categoryRow:{gap:8,paddingBottom:14},category:{alignItems:'center',width:84,paddingVertical:10,borderRadius:16,backgroundColor:'#141417',borderWidth:1,borderColor:'#232327'},
  categoryOn:{borderColor:'#ff5a00',backgroundColor:'rgba(255,90,0,.14)'},categoryEmoji:{fontSize:22},categoryText:{color:'#8d9097',fontSize:10,fontWeight:'900',marginTop:5,textAlign:'center'},
});
