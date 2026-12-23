import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Linking, Image, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import { colors, layout, radii, spacing, typography } from '../theme';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import easypassLogo from '../../assets/easypass-logo.png';
import ScreenHeader from '../components/ScreenHeader';
import CoverBackdrop from '../components/CoverBackdrop';
import { Ionicons } from '@expo/vector-icons';
import EasyPassWallet from '../components/easypass/EasyPassWallet';

const ORANGE = '#ff5a00';


// Mismo fondo que el resto de la app (portada del jugador o el de EasyFutbol).
function ScreenBackdrop({ children }) {
  return (
    <View style={styles.screen}>
      <CoverBackdrop />
      {children}
    </View>
  );
}

// '2026-11-29' -> 'domingo 29 de noviembre'
function formatPromoEnd(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return '';
  const weekdays = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const weekday = weekdays[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
  return `${weekday} ${d} de ${months[m - 1]}`;
}

export default function EasyPassScreen() {
  const [packs, setPacks] = useState([]);
  const [sitePromo, setSitePromo] = useState(null);
  const [isPlus, setIsPlus] = useState(false);
  const [locations, setLocations] = useState([]);
  // Sin ciudad hasta que el jugador la elija: se pregunta cada vez que entra para evitar compras en la sede equivocada.
  const [selectedLocationId, setSelectedLocationId] = useState(null);
  const [easyPassBalance, setEasyPassBalance] = useState(0);
  const [balances, setBalances] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [buyingPackId, setBuyingPackId] = useState(null);
  const [giftOpen,setGiftOpen]=useState(false);
  const [giftFriends,setGiftFriends]=useState([]);
  const [giftRecipient,setGiftRecipient]=useState(null);
  const [giftAmount,setGiftAmount]=useState(1);
  const [giftReserved,setGiftReserved]=useState(0);
  const [gifting,setGifting]=useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const navigation = useNavigation();
  const route = useRoute();
  const previousBalanceRef = useRef(null);
  const purchaseInProgressRef = useRef(false);

  const selectedLocation = locations.find((item) => Number(item.id) === Number(selectedLocationId));
  const selectedLocationName = selectedLocation?.name || '';
  const selectedBalance = Number(balances.find((item) => Number(item.locationId ?? item.location_id) === Number(selectedLocationId))?.balance || 0);

  const displayPacks = packs.map((pack) => ({
    ...pack,
    displayAmount: Number(pack?.easyPassAmount ?? pack?.credits ?? 0),
    displayName: `${Number(pack?.easyPassAmount ?? pack?.credits ?? 0)} EasyPass`,
    displayPriceCents: Number(pack?.price_cents || pack?.priceCents || 0),
    displayOriginalPriceCents: Number(pack?.original_price_cents || pack?.price_cents || pack?.priceCents || 0),
  }));


  const BASE = (api?.defaults?.baseURL || '').replace(/\/+$/, '');

  const getStoredToken = async () => {
    const raw = await AsyncStorage.getItem('token');
    let token = raw;
    try {
      const parsed = JSON.parse(raw || 'null');
      token = parsed?.access_token || parsed?.token || raw;
    } catch {}
    return token || null;
  };

  const getAuthHeader = async () => {
    const token = await getStoredToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const load = useCallback(async (showError = true) => {
    setLoading(true);
    try {
      const token = await getStoredToken();

      if (!token) {
        setIsAuthenticated(false);
        setEasyPassBalance(0);
        setPacks([]);
        setLocations([]);
        previousBalanceRef.current = null;
        purchaseInProgressRef.current = false;
        return;
      }

      setIsAuthenticated(true);
      const headers = { Accept: 'application/json', Authorization: `Bearer ${token}` };

      // créditos
      const r1 = await fetch(`${BASE}/me/credits`, { method: 'GET', headers });
      const j1 = await r1.json().catch(() => ({}));
      const nextBalance = Number(j1?.easyPassBalance ?? j1?.credits ?? 0) || 0;
      const previousBalance = previousBalanceRef.current;
      setEasyPassBalance(nextBalance);
      const nextBalances=j1?.easyPassBalances||j1?.easypass_balances||[];
      setBalances(Array.isArray(nextBalances)?nextBalances:[]);

      if (
        purchaseInProgressRef.current &&
        previousBalance !== null &&
        nextBalance > previousBalance
      ) {
        purchaseInProgressRef.current = false;
        Alert.alert(
          'Compra completada',
          `Ya tienes ${nextBalance} EasyPass disponibles.`,
          [
            {
              text: 'Seguir aquí',
              style: 'cancel',
            },
            {
              text: 'Ir a reservar partido',
              onPress: () => {
                const returnTo = route?.params?.returnTo;
                const matchId = route?.params?.matchId;

                if (returnTo === 'Match' && matchId) {
                  navigation.navigate('Match', { matchId });
                }
              },
            },
          ]
        );
      }

      previousBalanceRef.current = nextBalance;

      // sedes
      const rLocations = await fetch(`${BASE}/easypass/locations`, { method: 'GET', headers });
      const jLocations = await rLocations.json().catch(() => ({}));
      const nextLocations = Array.isArray(jLocations?.data) ? jLocations.data : [];
      setLocations(nextLocations);

      const validSelectedLocation = selectedLocationId !== null && nextLocations.some((item) => Number(item.id) === Number(selectedLocationId));
      if (!validSelectedLocation && selectedLocationId !== null) setSelectedLocationId(null);

      // packs por sede (solo cuando ya ha elegido ciudad)
      if (validSelectedLocation) {
        const r2 = await fetch(`${BASE}/easypass/packs?location_id=${selectedLocationId}`, { method: 'GET', headers });
        const j2 = await r2.json().catch(() => ({}));
        setPacks(Array.isArray(j2?.data) ? j2.data : []);
        setSitePromo(j2?.site_promo?.active ? j2.site_promo : null);
        setIsPlus(Boolean(j2?.is_plus));
      } else {
        setPacks([]);
      }

      const rHistory=await fetch(`${BASE}/me/credits/history`,{method:'GET',headers});
      const jHistory=await rHistory.json().catch(()=>({}));
      setHistory(Array.isArray(jHistory?.data)?jHistory.data:[]);
    } catch (e) {
      if (showError) {
        Alert.alert('Error', e?.message || 'No se pudo cargar EasyPass');
      }
    } finally {
      setLoading(false);
    }
  }, [BASE, selectedLocationId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(false); }, [load]));
  // Al salir de la pantalla se olvida la ciudad (ir a Stripe no cuenta: la app solo pasa a segundo plano).
  useFocusEffect(useCallback(() => () => setSelectedLocationId(null), []));

  const buyPack = async (pack) => {
    try {
      setBuyingPackId(pack.id);
      purchaseInProgressRef.current = true;
      const headers = { Accept: 'application/json', ...(await getAuthHeader()) };
      const r = await fetch(`${BASE}/easypass/packs/${pack.id}/checkout`, { method: 'POST', headers });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.checkout_url) throw new Error(j?.msg || 'No se pudo crear el pago');
      await Linking.openURL(j.checkout_url);
      Alert.alert(
        'Pago iniciado',
        'Cuando termines el pago y vuelvas a la app, actualizaremos tu saldo de EasyPass automáticamente.'
      );
    } catch (e) {
      purchaseInProgressRef.current = false;
      Alert.alert('Error', e?.message || 'No se pudo iniciar el pago');
    } finally {
      setBuyingPackId(null);
    }
  };

  const openGift=async()=>{
    if(selectedBalance<1)return Alert.alert('Sin saldo','No tienes EasyPass disponibles en esta ciudad para regalar.');
    try {
      // Si esta comprobación falla, el servidor vuelve a validarlo al enviar el regalo.
      const eligibility=await api.get('/easypass/me/credits/gift/eligibility',{params:{location_id:selectedLocationId}}).catch(()=>null);
      if(eligibility?.data?.can_gift===false)return Alert.alert('Juega tu primer partido',eligibility.data.msg||'Podrás regalar EasyPass cuando hayas jugado tu primer partido.');
      const reserved=Number(eligibility?.data?.reserved||0);
      if(reserved>0&&selectedBalance<=reserved)return Alert.alert('EasyPass personal',eligibility.data.msg);
      setGiftReserved(reserved);
      const response=await api.get('/social/friends',{params:{limit:50}});
      const friends=response.data?.items||[];
      if(!friends.length)return Alert.alert('Añade amigos','Necesitas tener una amistad aceptada para regalar EasyPass.');
      setGiftFriends(friends);setGiftRecipient(friends[0]);setGiftAmount(1);setGiftOpen(true);
    } catch(error){Alert.alert('Regalar EasyPass',error.response?.data?.msg||'No se pudieron cargar tus amigos');}
  };

  const sendGift=async()=>{
    if(!giftRecipient)return;
    if(giftAmount>selectedBalance)return Alert.alert('Saldo insuficiente',`Solo tienes ${selectedBalance} EasyPass en ${selectedLocationName}.`);
    Alert.alert('Confirmar regalo',`Vas a regalar ${giftAmount} EasyPass de ${selectedLocationName} a ${giftRecipient.name}. Esta acción no se puede deshacer.`,[
      {text:'Cancelar',style:'cancel'},
      {text:'Regalar',onPress:async()=>{
        try{setGifting(true);const requestKey=`gift-${Date.now()}-${Math.random().toString(36).slice(2)}`;const response=await api.post('/easypass/me/credits/gift',{recipient_id:giftRecipient.id,location_id:selectedLocationId,amount:giftAmount,request_key:requestKey});setGiftOpen(false);await load(false);Alert.alert('Regalo enviado',response.data?.msg||`${giftRecipient.name} ya tiene sus EasyPass.`);}
        catch(error){Alert.alert('No se pudo enviar',error.response?.data?.msg||'Inténtalo de nuevo');}
        finally{setGifting(false);}
      }}
    ]);
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator color={ORANGE} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <ScreenBackdrop>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader
            eyebrow="EASYPASS"
            title="Juega sin límites"
            description="Compra saldo y reserva tu plaza en los próximos partidos."
          />
          <View style={styles.heroHeader}>
            <View style={styles.heroLogoWrap}>
              <Image source={easypassLogo} style={styles.heroLogo} resizeMode="contain" />
            </View>
            <Text style={styles.title}>EasyPass</Text>
          </View>

          <View style={styles.loginRequiredCard}>
            <Text style={styles.loginRequiredEmoji}>🔐</Text>
            <Text style={styles.loginRequiredTitle}>Necesitas iniciar sesión</Text>
            <Text style={styles.loginRequiredText}>
              Para comprar EasyPass, ver tu saldo o apuntarte a partidos, primero tienes que iniciar sesión o crear una cuenta.
            </Text>

            <View style={styles.loginWarningBox}>
              <Text style={styles.loginWarningTitle}>Aviso</Text>
              <Text style={styles.loginWarningText}>
                Sin sesión iniciada no podemos saber tu saldo ni asociar la compra de EasyPass a tu perfil.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.loginPrimaryBtn}
              onPress={() => navigation.navigate('Access', { mode: 'login' })}
              activeOpacity={0.85}
            >
              <Text style={styles.loginPrimaryBtnText}>Iniciar sesión</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.loginSecondaryBtn}
              onPress={() => navigation.navigate('Access', { mode: 'register' })}
              activeOpacity={0.85}
            >
              <Text style={styles.loginSecondaryBtnText}>Crear cuenta</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </ScreenBackdrop>
    );
  }

  if (selectedLocationId === null) {
    return (
      <ScreenBackdrop>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader
            eyebrow="EASYPASS"
            title="¿Dónde vas a jugar?"
            description="Elige tu ciudad antes de continuar. Cada EasyPass solo sirve en la ciudad donde lo compras."
          />
          <View style={styles.cityGate}>
            {locations.map((location) => {
              const balance = Number(balances.find((item) => Number(item.locationId ?? item.location_id) === Number(location.id))?.balance || 0);
              return (
                <TouchableOpacity
                  key={location.id}
                  style={styles.cityGateBtn}
                  onPress={() => setSelectedLocationId(Number(location.id))}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Elegir ${location.name}`}
                >
                  <View style={styles.cityGateIcon}><Ionicons name="location" color={ORANGE} size={24} /></View>
                  <View style={styles.cityGateCopy}>
                    <Text style={styles.cityGateName}>{location.name}</Text>
                    <Text style={styles.cityGateBalance}>{balance} EasyPass disponibles</Text>
                  </View>
                  <Ionicons name="chevron-forward" color="#777" size={22} />
                </TouchableOpacity>
              );
            })}
            {!locations.length && (
              <Text style={{ color:'#aaa', textAlign:'center', marginTop: 20 }}>No se pudieron cargar las ciudades. Vuelve a intentarlo.</Text>
            )}
          </View>
        </ScrollView>
      </ScreenBackdrop>
    );
  }

  return (
    <ScreenBackdrop>
      <EasyPassWallet
        balance={selectedBalance}
        packs={displayPacks}
        sitePromo={sitePromo ? { ...sitePromo, endLabel: sitePromo.end_date ? formatPromoEnd(sitePromo.end_date) : '' } : null}
        isPlus={isPlus}
        buyingPackId={buyingPackId}
        onBuy={buyPack}
        onGift={openGift}
        onPlus={() => navigation.navigate('Plus')}
        history={history.filter((m) => !m.location_name || m.location_name === selectedLocationName)}
        onRepeat={(movement) => buyPack({ id: movement.pack_id })}
        returnToMatch={route?.params?.returnTo === 'Match' && Boolean(route?.params?.matchId)}
        onBackToMatch={() => navigation.navigate('Match', { matchId: route.params.matchId })}
      />
      <Modal visible={giftOpen} transparent animationType="slide" onRequestClose={()=>setGiftOpen(false)}>
        <View style={styles.giftBackdrop}><View style={styles.giftSheet}>
          <View style={styles.giftHeader}><View><Text style={styles.giftEyebrow}>REGALO ENTRE AMIGOS</Text><Text style={styles.giftTitle}>Regalar EasyPass</Text></View><TouchableOpacity style={styles.giftClose} onPress={()=>setGiftOpen(false)} accessibilityRole="button" accessibilityLabel="Cerrar regalo de EasyPass"><Ionicons name="close" color="#fff" size={22}/></TouchableOpacity></View>
          <Text style={styles.giftDescription}>Se enviarán desde tu saldo de {selectedLocationName}. El destinatario solo podrá usarlos en esa misma sede.</Text>
          <Text style={styles.giftLabel}>DESTINATARIO</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendChoices}>
            {giftFriends.map(friend=><TouchableOpacity key={friend.id} style={[styles.friendChoice,giftRecipient?.id===friend.id&&styles.friendChoiceActive]} onPress={()=>setGiftRecipient(friend)}><View style={styles.friendInitial}><Text style={styles.friendInitialText}>{String(friend.name||'?').slice(0,1).toUpperCase()}</Text></View><Text style={styles.friendName} numberOfLines={1}>{friend.name}</Text></TouchableOpacity>)}
          </ScrollView>
          <Text style={styles.giftLabel}>CANTIDAD</Text>
          <View style={styles.amountChoices}>{[1,2,3,5].filter(value=>value<=selectedBalance-giftReserved).map(value=><TouchableOpacity key={value} style={[styles.amountChoice,giftAmount===value&&styles.amountChoiceActive]} onPress={()=>setGiftAmount(value)}><Text style={[styles.amountChoiceText,giftAmount===value&&styles.amountChoiceTextActive]}>{value}</Text></TouchableOpacity>)}</View>
          <Text style={styles.giftAvailable}>Disponibles para regalar en {selectedLocationName}: {selectedBalance-giftReserved}{giftReserved?' (el de tu primera compra es personal)':''}</Text>
          <TouchableOpacity style={[styles.sendGift,gifting&&{opacity:.55}]} disabled={gifting} onPress={sendGift}><Ionicons name="gift" color="#111" size={19}/><Text style={styles.sendGiftText}>{gifting?'Enviando…':`Regalar ${giftAmount} EasyPass`}</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </ScreenBackdrop>
  );
}

const styles = StyleSheet.create({
  screen:{ flex:1, backgroundColor:colors.background },
  content:{ width:'100%', maxWidth:layout.maxContentWidth, alignSelf:'center', padding:spacing(2), paddingBottom:spacing(6), flexGrow:1 },
  loader:{ flex:1, backgroundColor:colors.background, alignItems:'center', justifyContent:'center' },

  heroHeader:{ flexDirection:'row', alignItems:'center', marginBottom:spacing(2) },
  heroLogoWrap:{ width:72, height:72, borderRadius:radii.large, backgroundColor:'rgba(255,90,0,0.10)', overflow:'hidden', alignItems:'center', justifyContent:'center', marginRight:spacing(1.5), borderWidth:1, borderColor:'rgba(255,90,0,0.35)' },
  heroLogo:{ width:'100%', height:'100%' },
  title:{ color:colors.white, ...typography.heading },


  loginRequiredCard:{
    backgroundColor:'rgba(20,20,24,0.55)',
    borderRadius:radii.large,
    padding: 20,
    borderWidth:1,
    borderColor:'rgba(255,90,0,0.32)',
    marginTop: 10,
    alignItems:'center',
  },
  loginRequiredEmoji:{ fontSize:34, marginBottom: 10 },
  loginRequiredTitle:{ color:'#fff', fontSize:20, fontWeight:'900', textAlign:'center' },
  loginRequiredText:{ color:'#bdbdbd', marginTop: 10, fontSize:14, fontWeight:'700', textAlign:'center', lineHeight:20 },
  loginWarningBox:{
    width:'100%',
    marginTop: 16,
    backgroundColor:'rgba(255,90,0,0.10)',
    borderWidth:1,
    borderColor:'rgba(255,90,0,0.35)',
    borderRadius:14,
    padding: 13,
  },
  loginWarningTitle:{ color:ORANGE, fontWeight:'900', marginBottom: 4, textAlign:'center' },
  loginWarningText:{ color:'#f1f1f1', fontSize:12, fontWeight:'700', lineHeight:18, textAlign:'center' },
  loginPrimaryBtn:{ width:'100%', minHeight:layout.minTouchTarget, marginTop:18, backgroundColor:ORANGE, paddingVertical:13, borderRadius:radii.medium, alignItems:'center', justifyContent:'center' },
  loginPrimaryBtnText:{ color:'#000', fontWeight:'900', fontSize:15 },
  loginSecondaryBtn:{ width:'100%', minHeight:layout.minTouchTarget, marginTop:10, backgroundColor:colors.surfaceElevated, borderWidth:1, borderColor:colors.border, paddingVertical:13, borderRadius:radii.medium, alignItems:'center', justifyContent:'center' },
  loginSecondaryBtnText:{ color:'#fff', fontWeight:'900', fontSize:15 },



  cityGate:{ gap:12, marginTop:spacing(1) },
  cityGateBtn:{ minHeight:88, flexDirection:'row', alignItems:'center', gap:14, backgroundColor:'rgba(20,20,24,0.55)', borderRadius:radii.large, borderWidth:1, borderColor:'rgba(255,90,0,0.35)', padding:16 },
  cityGateIcon:{ width:48, height:48, borderRadius:15, backgroundColor:'rgba(255,90,0,0.12)', alignItems:'center', justifyContent:'center' },
  cityGateCopy:{ flex:1 },
  cityGateName:{ color:'#fff', fontSize:20, fontWeight:'900' },
  cityGateBalance:{ color:'#9f9f9f', fontSize:12, fontWeight:'800', marginTop:4 },



  giftBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,.72)',justifyContent:'flex-end'},giftSheet:{backgroundColor:'#151517',borderTopLeftRadius:28,borderTopRightRadius:28,borderWidth:1,borderColor:'#303034',padding:20,paddingBottom:38},giftHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},giftEyebrow:{color:ORANGE,fontSize:9,fontWeight:'900',letterSpacing:1.1},giftTitle:{color:'#fff',fontSize:23,fontWeight:'900',marginTop:4},giftClose:{width:42,height:42,borderRadius:14,backgroundColor:'#27272b',alignItems:'center',justifyContent:'center'},giftDescription:{color:'#85858b',fontSize:12,lineHeight:18,marginTop:12},giftLabel:{color:'#aaa',fontSize:9,fontWeight:'900',letterSpacing:1,marginTop:20,marginBottom:9},friendChoices:{gap:9},friendChoice:{width:94,minHeight:91,borderRadius:16,backgroundColor:'#202023',borderWidth:1,borderColor:'#2d2d31',alignItems:'center',padding:10},friendChoiceActive:{backgroundColor:'#2e211b',borderColor:'#9c451b'},friendInitial:{width:40,height:40,borderRadius:13,backgroundColor:ORANGE,alignItems:'center',justifyContent:'center'},friendInitialText:{color:'#fff',fontWeight:'900'},friendName:{color:'#ddd',fontSize:10,fontWeight:'800',marginTop:7,maxWidth:76},amountChoices:{flexDirection:'row',gap:9},amountChoice:{width:54,height:48,borderRadius:14,backgroundColor:'#242428',borderWidth:1,borderColor:'#303035',alignItems:'center',justifyContent:'center'},amountChoiceActive:{backgroundColor:ORANGE,borderColor:ORANGE},amountChoiceText:{color:'#aaa',fontSize:17,fontWeight:'900'},amountChoiceTextActive:{color:'#111'},giftAvailable:{color:'#727278',fontSize:10,marginTop:10},sendGift:{minHeight:54,marginTop:20,borderRadius:16,backgroundColor:ORANGE,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},sendGiftText:{color:'#111',fontWeight:'900',fontSize:14},
});
