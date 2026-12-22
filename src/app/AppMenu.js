import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import { menuController } from '../navigation/menuController';
import { isLeagueRoute } from '../navigation/leagueNavigation';
import { publishUnreadNotifications, subscribeUnreadNotifications } from '../utils/notificationEvents';
import { syncNotificationBadge } from '../utils/notifications';
import { navigationRef } from './navigationRef';

const ORANGE = '#ff5a00';

// --- Botón + Menú hamburguesa persistente (arriba derecha) ---
const FULLSCREEN_STORY_ROUTES = new Set(['Wrapped', 'CommunityWrapped']);

export default function AppMenu({ currentRouteName }) {
  const insets = useSafeAreaInsets();

  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // Exponer controlador global
  useEffect(() => {
    menuController.open = () => setOpen(true);
    menuController.close = () => setOpen(false);
    return () => {
      menuController.open = () => {};
      menuController.close = () => {};
    };
  }, []);

  // Carga/refresh de sesión
  const refreshAuth = async () => {
    try {
      const raw = await AsyncStorage.getItem('user');
      if (!raw) {
        setIsLogged(false);
        setIsAdmin(false);
        setUnreadNotifications(0);
        return;
      }
      const user = JSON.parse(raw);
      const admin =
        user?.role === 'admin' ||
        user?.is_admin === true ||
        (Array.isArray(user?.permissions) && user.permissions.includes('admin'));
      setIsLogged(true);
      setIsAdmin(!!admin);
      api.get('/social/notifications').then(({data})=>{const count=Number(data.unread_count)||0;setUnreadNotifications(count);publishUnreadNotifications(count);syncNotificationBadge(count);}).catch(()=>setUnreadNotifications(0));
    } catch {
      setIsLogged(false);
      setIsAdmin(false);
      setUnreadNotifications(0);
    }
  };

  useEffect(() => {
    refreshAuth();
  }, [currentRouteName]); // refresca al cambiar de ruta

  useEffect(()=>subscribeUnreadNotifications(setUnreadNotifications),[]);

  // En Access y VerifyEmail no mostramos ni botón ni modal
  if (currentRouteName === 'Access' || currentRouteName === 'VerifyEmail') return null;

  const baseItems = [
    ...(isLogged ? [{ label: 'Notificaciones', screen: 'Notifications', icon:'notifications-outline', badge:unreadNotifications }] : []),
    ...(isLogged ? [{ label: 'El 8 de la semana', screen: 'WeeklyLineupVote' }] : []),
    { label: 'Torneos', screen: 'HomeTournament' },
    ...(isLogged ? [{ label: 'Racha y retos', screen: 'Challenges' }] : []),
    { label: 'Estadísticas', screen: 'Stats' },
    { label: 'Preguntas frecuentes', screen: 'Faq' },
  ];

  const adminItems = [
    { label: 'Abrir panel de administración', screen: 'AdminPanel' },
  ];

  const goTo = (screen) => {
    setOpen(false);
    if (navigationRef.isReady()) {
      navigationRef.navigate(screen);
    }
  };

  return (
    <>
      {/* Botón flotante: oculto en Home (tapa el avatar) y en la liga (tiene su propia barra) */}
      {/* En los wrapped (historias a pantalla completa) taparía la X de cerrar. */}
      {currentRouteName !== 'Home' && !isLeagueRoute(currentRouteName) && !FULLSCREEN_STORY_ROUTES.has(currentRouteName) && (
        <View
          pointerEvents="box-none"
          style={[
            styles.menuBtnWrapper,
            { top: (insets.top || (Platform.OS === 'android' ? 24 : 0)) + 8 },
          ]}
        >
          <TouchableOpacity
            accessibilityLabel="Abrir menú de navegación"
            onPress={() => setOpen(true)}
            style={styles.menuBtn}
            activeOpacity={0.85}
          >
            <View style={styles.bar} />
            <View style={[styles.bar, { width: 14 }]} />
            <View style={[styles.bar, { width: 10 }]} />
          </TouchableOpacity>
        </View>
      )}

      {/* Modal del menú (se puede abrir también desde el avatar de Home) */}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Cerrar menú">
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.panel,
              { marginTop: (insets.top || (Platform.OS === 'android' ? 24 : 0)) + 8 },
            ]}
          >
            <Text style={styles.panelTitle}>Navegación</Text>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.menuScrollContent}>

            {baseItems.map((it) => (
              <Pressable key={it.screen} onPress={() => goTo(it.screen)} style={styles.item} accessibilityRole="button" accessibilityLabel={it.badge > 0 ? `${it.label}, ${it.badge} sin leer` : it.label}>
                <Ionicons name={it.icon || 'chevron-forward-circle-outline'} size={19} color={ORANGE} />
                <Text style={styles.itemText}>{it.label}</Text>
                {it.badge>0&&<View style={styles.menuBadge}><Text style={styles.menuBadgeText}>{it.badge>99?'99+':it.badge}</Text></View>}
              </Pressable>
            ))}

            {isAdmin && (
              <>
                <View style={styles.sectionTag}>
                  <Text style={styles.sectionTagText}>ADMIN</Text>
                </View>
                {adminItems.map((it) => (
                  <Pressable key={it.screen} onPress={() => goTo(it.screen)} style={styles.item} accessibilityRole="button">
                    <Ionicons name="shield-checkmark-outline" size={19} color={ORANGE} />
                    <Text style={styles.itemText}>{it.label}</Text>
                  </Pressable>
                ))}
              </>
            )}

            <View style={styles.divider} />
            {!isLogged && (
              <Pressable onPress={() => goTo('Access')} style={styles.item} accessibilityRole="button">
                <Text style={styles.itemText}>Iniciar sesión / Acceso</Text>
              </Pressable>
            )}

            <View style={styles.menuFooter}>
              <Pressable onPress={() => goTo('PrivacyPolicy')} hitSlop={8} accessibilityRole="link">
                <Text style={styles.privacyLink}>Política de privacidad</Text>
              </Pressable>
            </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  menuBtnWrapper: {
    position: 'absolute',
    right: 12,
    zIndex: 1000,
  },
  menuBtn: {
    width: 40,
    height: 40,
    backgroundColor: ORANGE,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  bar: {
    width: 18,
    height: 2,
    backgroundColor: '#0b0b0d',
    borderRadius: 2,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'flex-end',
  },
  panel: {
    width: 260,
    marginRight: 10,
    backgroundColor: '#131316',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    maxHeight: '90%',
  },
  menuScrollContent: {
    paddingBottom: 4,
  },
  panelTitle: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
    marginBottom: 6,
    opacity: 0.9,
  },
  sectionTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,90,0,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 6,
    marginBottom: 2,
  },
  sectionTagText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  item: {
    paddingVertical: 10,
    borderRadius: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemText: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  menuBadge:{minWidth:24,height:24,borderRadius:12,backgroundColor:ORANGE,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
  menuBadgeText:{color:'#fff',fontSize:10,fontWeight:'900'},
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginVertical: 8,
  },
  menuFooter: {
    marginTop: 8,
    paddingTop: 8,
    alignItems: 'center',
  },
  privacyLink: {
    color: '#9a9aa0',
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
