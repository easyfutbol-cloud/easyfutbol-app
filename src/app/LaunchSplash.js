import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';

const APP_LOGO = require('../../assets/Logo.png');

// Pantalla de carga: el logo entra con un zoom (crece) y, cuando la app está
// lista, sale con otro zoom (se encoge) mientras el fondo negro se desvanece.
// Se dibuja con el tamaño de la pantalla, sin esperar a que la app se coloque:
// así nunca se queda a media página.
const SPLASH_EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const SPLASH_EASE_IN = Easing.bezier(0.55, 0, 0.75, 0.2);

export default function LaunchSplash({ ready, onDone }) {
  const { width, height } = useWindowDimensions();
  const background = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.35)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const captionOpacity = useRef(new Animated.Value(0)).current;
  const [entered, setEntered] = useState(false);

  // Zoom in: el logo crece hasta su tamaño y aparece el lema.
  useEffect(() => {
    const zoomIn = Animated.parallel([
      Animated.timing(logoScale, { toValue: 1, duration: 750, easing: SPLASH_EASE_OUT, useNativeDriver: true }),
      Animated.timing(logoOpacity, { toValue: 1, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(captionOpacity, { toValue: 1, duration: 450, delay: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    zoomIn.start(({ finished }) => { if (finished) setEntered(true); });
    return () => zoomIn.stop();
  }, [captionOpacity, logoOpacity, logoScale]);

  // Zoom out: cuando la app está lista, el logo se encoge y todo se desvanece.
  useEffect(() => {
    if (!ready || !entered) return undefined;
    const zoomOut = Animated.sequence([
      Animated.delay(250),
      Animated.parallel([
        Animated.timing(logoScale, { toValue: 0.2, duration: 520, easing: SPLASH_EASE_IN, useNativeDriver: true }),
        Animated.timing(logoOpacity, { toValue: 0, duration: 420, delay: 100, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(captionOpacity, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(background, { toValue: 0, duration: 380, delay: 220, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    zoomOut.start(({ finished }) => { if (finished) onDone(); });
    return () => zoomOut.stop();
  }, [ready, entered, background, captionOpacity, logoOpacity, logoScale, onDone]);

  return (
    <Animated.View pointerEvents="none" style={[styles.splashOverlay, { width, height, opacity: background }]}>
      <Animated.Image
        source={APP_LOGO}
        resizeMode="contain"
        style={[styles.splashLogo, { opacity: logoOpacity, transform: [{ scale: logoScale }] }]}
      />
      <Animated.Text style={[styles.splashCaption, { opacity: captionOpacity }]}>JUGAR NUNCA FUE TAN FÁCIL</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: { position: 'absolute', top: 0, left: 0, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 5000, elevation: 5000 },
  splashLogo: { width: 240, height: 150 },
  splashCaption: { color: '#8c8c8c', fontSize: 11, fontWeight: '900', letterSpacing: 2.2, marginTop: 12 },
});
