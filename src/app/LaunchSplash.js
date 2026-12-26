import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import EquippedPlayerCard from '../components/profile/EquippedPlayerCard';
import { readSplashCard, refreshSplashCard } from '../utils/splashCard';

const APP_LOGO = require('../../assets/Logo.png');

// Pantalla de carga. Si tienes carta (y no la has ocultado en el perfil), sale
// tu carta en grande con el logo debajo; si no, solo el logo. Entra con un
// zoom y, cuando la app está lista, sale encogiéndose mientras el fondo negro
// se desvanece. Se dibuja con el tamaño de la pantalla, sin esperar a que la
// app se coloque: así nunca se queda a media página.
const SPLASH_EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const SPLASH_EASE_IN = Easing.bezier(0.55, 0, 0.75, 0.2);
// Lo que se espera a la carta guardada antes de empezar sin ella.
const CARD_READ_WAIT = 350;
// Con carta se queda un poco más, para que dé tiempo a verla.
const CARD_HOLD = 1100;

export default function LaunchSplash({ ready, onDone }) {
  const { width, height } = useWindowDimensions();
  const background = useRef(new Animated.Value(1)).current;
  const heroScale = useRef(new Animated.Value(0.35)).current;
  const heroOpacity = useRef(new Animated.Value(0)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;
  const [cardData, setCardData] = useState(undefined); // undefined = leyendo
  const [entered, setEntered] = useState(false);

  // Carta guardada en el móvil (al instante) y, de paso, se refresca para la próxima vez.
  useEffect(() => {
    let alive = true;
    const fallback = setTimeout(() => { if (alive) setCardData((v) => (v === undefined ? null : v)); }, CARD_READ_WAIT);
    readSplashCard()
      .then((data) => { if (alive) setCardData((v) => (v === undefined ? data : v)); })
      .catch(() => { if (alive) setCardData((v) => (v === undefined ? null : v)); });
    refreshSplashCard().catch(() => {});
    return () => { alive = false; clearTimeout(fallback); };
  }, []);

  const withCard = Boolean(cardData);

  // Zoom in: la carta (o el logo) crece hasta su tamaño y aparece lo de abajo.
  useEffect(() => {
    if (cardData === undefined) return undefined;
    heroScale.setValue(withCard ? 0.8 : 0.35);
    const zoomIn = Animated.parallel([
      Animated.timing(heroScale, { toValue: 1, duration: withCard ? 650 : 750, easing: SPLASH_EASE_OUT, useNativeDriver: true }),
      Animated.timing(heroOpacity, { toValue: 1, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(footerOpacity, { toValue: 1, duration: 450, delay: withCard ? 380 : 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    zoomIn.start(({ finished }) => { if (finished) setEntered(true); });
    return () => zoomIn.stop();
  }, [cardData, withCard, footerOpacity, heroOpacity, heroScale]);

  // Zoom out: cuando la app está lista, todo se encoge y se desvanece.
  useEffect(() => {
    if (!ready || !entered) return undefined;
    const zoomOut = Animated.sequence([
      Animated.delay(withCard ? CARD_HOLD : 250),
      Animated.parallel([
        Animated.timing(heroScale, { toValue: withCard ? 0.6 : 0.2, duration: 520, easing: SPLASH_EASE_IN, useNativeDriver: true }),
        Animated.timing(heroOpacity, { toValue: 0, duration: 420, delay: 100, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(footerOpacity, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(background, { toValue: 0, duration: 380, delay: 220, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    zoomOut.start(({ finished }) => { if (finished) onDone(); });
    return () => zoomOut.stop();
  }, [ready, entered, withCard, background, footerOpacity, heroOpacity, heroScale, onDone]);

  const cardWidth = Math.min(260, width * 0.64);

  return (
    <Animated.View pointerEvents="none" style={[styles.splashOverlay, { width, height, opacity: background }]}>
      {withCard ? (
        <>
          <Animated.View style={{ opacity: heroOpacity, transform: [{ scale: heroScale }] }}>
            <EquippedPlayerCard
              equippedKey={cardData.equippedKey}
              card={cardData.card}
              name={cardData.name}
              nickname={cardData.nickname}
              avatarUrl={cardData.avatarUrl}
              shirtNumber={cardData.shirtNumber}
              look={cardData.look}
              width={cardWidth}
              animated
            />
          </Animated.View>
          <Animated.View style={[styles.cardFooter, { opacity: footerOpacity }]}>
            <Animated.Image source={APP_LOGO} resizeMode="contain" style={styles.footerLogo} />
            <Animated.Text style={styles.splashCaption}>JUGAR NUNCA FUE TAN FÁCIL</Animated.Text>
          </Animated.View>
        </>
      ) : cardData === null ? (
        <>
          <Animated.Image
            source={APP_LOGO}
            resizeMode="contain"
            style={[styles.splashLogo, { opacity: heroOpacity, transform: [{ scale: heroScale }] }]}
          />
          <Animated.Text style={[styles.splashCaption, { opacity: footerOpacity }]}>JUGAR NUNCA FUE TAN FÁCIL</Animated.Text>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: { position: 'absolute', top: 0, left: 0, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 5000, elevation: 5000 },
  splashLogo: { width: 240, height: 150 },
  splashCaption: { color: '#8c8c8c', fontSize: 11, fontWeight: '900', letterSpacing: 2.2, marginTop: 12 },
  cardFooter: { alignItems: 'center', marginTop: 18 },
  footerLogo: { width: 200, height: 125 },
});
