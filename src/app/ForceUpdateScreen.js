import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const ORANGE = '#ff5a00';

export default function ForceUpdateScreen({ data }) {
  const storeUrl = data?.storeUrl;

  const openStore = async () => {
    try {
      if (storeUrl) {
        await Linking.openURL(storeUrl);
      }
    } catch (error) {
      console.log('open store error:', error?.message || error);
      // eslint-disable-next-line no-alert
      alert('No se pudo abrir la tienda. Busca EasyFutbol en App Store o Google Play.');
    }
  };

  return (
    <View style={forceUpdateStyles.container}>
      <View style={forceUpdateStyles.card}>
        <Text style={forceUpdateStyles.badge}>Nueva versión</Text>
        <Text style={forceUpdateStyles.title}>Actualiza la app</Text>
        <Text style={forceUpdateStyles.text}>
          {data?.message ||
            'Hay una nueva versión disponible. Actualiza EasyFutbol para continuar.'}
        </Text>

        <TouchableOpacity style={forceUpdateStyles.button} onPress={openStore} activeOpacity={0.85}>
          <Text style={forceUpdateStyles.buttonText}>Actualizar ahora</Text>
        </TouchableOpacity>

        <Text style={forceUpdateStyles.footer}>
          Versión instalada: {data?.currentVersion || '-'} · Versión mínima: {data?.minVersion || '-'}
        </Text>
      </View>
    </View>
  );
}

const forceUpdateStyles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0b0b0d',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#cfcfcf',
    fontSize: 15,
    fontWeight: '700',
  },
  container: {
    flex: 1,
    backgroundColor: '#0b0b0d',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    backgroundColor: '#131316',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,90,0,0.6)',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  badge: {
    color: ORANGE,
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  title: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 12,
  },
  text: {
    color: '#d0d0d0',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginBottom: 22,
  },
  button: {
    width: '100%',
    backgroundColor: ORANGE,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 14,
  },
  buttonText: {
    color: '#0b0b0d',
    fontSize: 16,
    fontWeight: '900',
  },
  footer: {
    color: '#8f8f95',
    fontSize: 12,
    textAlign: 'center',
  },
});
