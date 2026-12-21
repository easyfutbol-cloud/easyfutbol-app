// App.js — arranque: comprobación de versión, splash, navegación y notificaciones.
// Las pantallas están en src/app/AppNavigator.js.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ExpoLinking from 'expo-linking';
import { api, setUnauthorizedHandler } from './src/api/client';
import { publishUnreadNotifications } from './src/utils/notificationEvents';
import { syncNotificationBadge } from './src/utils/notifications';
import { trackRoute } from './src/utils/featureUsage';
import AppErrorBoundary from './src/components/AppErrorBoundary';
import { installErrorReporter } from './src/services/errorReporter';
import { navigationRef } from './src/app/navigationRef';
import { checkMinimumAppVersion } from './src/app/versionCheck';
import AppShell from './src/app/AppNavigator';
import ForceUpdateScreen from './src/app/ForceUpdateScreen';
import LaunchSplash from './src/app/LaunchSplash';
import { createOtaUpdater } from './src/app/otaUpdates';

export { navigationRef };

// Notificaciones (opcional)
let Notifications = null;
try {
  Notifications = require('expo-notifications');
} catch (e) {}

// Tema oscuro sin barra superior por defecto
const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: '#0b0b0d' },
};

// Errores no capturados → Panel → Errores de la app (solo en builds, no en desarrollo).
installErrorReporter({
  currentScreen: () => (navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : null),
});

// === Enlaces: reclamar entrada (easyfutbol://claim/<token>), perfil (easyfutbol://jugador/<slug>), liga pública (easyfutbol://liga/<código>) y Hall of Fame (easyfutbol://hall-of-fame) ===
const linking = {
  prefixes: [ExpoLinking.createURL('/'), 'easyfutbol://'],
  config: {
    screens: {
      ClaimTicket: 'claim/:token',
      PlayerSocialProfile: 'jugador/:slug',
      FriendLeagueDetail: 'liga/:code',
      HallOfFame: 'hall-of-fame',
      Match: { path: 'partido/:matchId', parse: { matchId: Number } },
    },
  },
};


export default function App() {

  const [currentRouteName, setCurrentRouteName] = useState(null);
  const [checkingVersion, setCheckingVersion] = useState(true);
  const [forceUpdateData, setForceUpdateData] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const hideSplash = useRef(() => setShowSplash(false)).current;
  const [updating, setUpdating] = useState(false);
  const otaUpdater = useRef(null);
  const handledNotification = useRef(null);
  const pendingNotificationRoute = useRef(null);
  if (!otaUpdater.current) {
    otaUpdater.current = createOtaUpdater({
      getRouteName: () => (navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : null),
      onUpdating: () => setUpdating(true),
    });
  }

  // OTA nueva al abrir o al volver a la app → se descarga y se recarga sola.
  useEffect(() => otaUpdater.current.start(), []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (navigationRef.isReady()) {
        navigationRef.reset({
          index: 0,
          routes: [{ name: 'Access' }],
        });
      }
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const runVersionCheck = async () => {
      const result = await checkMinimumAppVersion();

      if (!mounted) return;

      if (result?.needsUpdate) {
        setForceUpdateData(result);
      }

      setCheckingVersion(false);
    };

    runVersionCheck();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!Notifications) return;
    const refreshUnread=()=>api.get('/social/notifications').then(({data})=>{const count=Number(data.unread_count)||0;publishUnreadNotifications(count);syncNotificationBadge(count);}).catch(()=>{});
    refreshUnread();
    const subReceived = Notifications.addNotificationReceivedListener(refreshUnread);
    const handleResponse = async(response) => {
      // El mismo toque puede llegar por el listener y por la respuesta de arranque.
      const id = response?.notification?.request?.identifier;
      if (id && handledNotification.current === id) return;
      handledNotification.current = id;
      const data = response?.notification?.request?.content?.data || {};
      if (data.screen) {
        const { screen, ...rawParams } = data;
        const params = { ...rawParams };
        if (params.matchId) params.matchId = Number(params.matchId);
        if (params.userId) params.userId = Number(params.userId);
        // Con la app cerrada la navegación aún no está lista: se abre en cuanto lo esté.
        if (navigationRef.isReady()) navigationRef.navigate(screen, params);
        else pendingNotificationRoute.current = { screen, params };
      }
      if(data.notificationId){await api.patch(`/social/notifications/${Number(data.notificationId)}/read`).catch(()=>{});refreshUnread();}
    };
    const subResponse = Notifications.addNotificationResponseReceivedListener(handleResponse);
    // Abrir la app tocando un aviso (estaba cerrada) también lleva a su pantalla.
    // Nunca debe romper el arranque: cualquier fallo aquí se ignora.
    (async () => {
      try {
        const response = Notifications.getLastNotificationResponse
          ? Notifications.getLastNotificationResponse()
          : await Notifications.getLastNotificationResponseAsync?.();
        if (!response?.notification?.request) return;
        try { Notifications.clearLastNotificationResponse ? Notifications.clearLastNotificationResponse() : await Notifications.clearLastNotificationResponseAsync?.(); } catch {}
        await handleResponse(response);
      } catch {
        // sin respuesta de arranque
      }
    })();
    return () => {
      subReceived?.remove?.();
      subResponse?.remove?.();
    };
  }, []);

  const splash = showSplash ? <LaunchSplash ready={!checkingVersion} onDone={hideSplash} /> : null;

  // Mientras se comprueba la versión solo se ve la pantalla de carga.
  if (checkingVersion) {
    return (
      <SafeAreaProvider>
        <View style={styles.splashRoot}>{splash}</View>
      </SafeAreaProvider>
    );
  }

  if (forceUpdateData) {
    return (
      <SafeAreaProvider>
        <View style={styles.splashRoot}>
          <ForceUpdateScreen data={forceUpdateData} />
          {splash}
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={styles.splashRoot}>
        <AppErrorBoundary>
          <NavigationContainer
            theme={navTheme}
            linking={linking}
            ref={navigationRef}
            onReady={() => {
              const pending = pendingNotificationRoute.current;
              if (pending) {
                pendingNotificationRoute.current = null;
                navigationRef.navigate(pending.screen, pending.params);
              }
              const route = navigationRef.getCurrentRoute();
              setCurrentRouteName(route?.name ?? null);
              trackRoute(route?.name);
            }}
            onStateChange={() => {
              const route = navigationRef.getCurrentRoute();
              setCurrentRouteName(route?.name ?? null);
              trackRoute(route?.name);
              otaUpdater.current.applyPending();
            }}
          >
            <AppShell currentRouteName={currentRouteName} />
          </NavigationContainer>
        </AppErrorBoundary>
        {splash}
        {updating ? (
          <View style={styles.updating} accessibilityLiveRegion="polite">
            <ActivityIndicator color="#FF5A00" size="large" />
            <Text style={styles.updatingText}>Actualizando…</Text>
          </View>
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashRoot: { flex: 1, backgroundColor: '#000000' },
  updating: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', gap: 14, zIndex: 100 },
  updatingText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
