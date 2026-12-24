// Un sobre de Navidad, verde abeto con forro naranja y el icono de lacre. Al
// tocarlo se levanta la solapa, asoma la carta y se despliega para leerla; al
// llegar al final, los organizadores de la sede la firman. Con "Reducir movimiento" se pasa
// directamente a la carta, ya firmada.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useReduceMotion } from '../profile/legendMotion';
import { LetterHeader, SealSprig, Snow, StripeBorder, XMAS } from './ChristmasArt';
import SignatureInk from './SignatureInk';

const ICON_ORANGE = require('../../../assets/wrapped/logo-orange.png');
const ICON_WHITE = require('../../../assets/wrapped/logo-white.png');
const ORANGE = '#ff5a00';
const PAPER = XMAS.paper;
const BAND = 8; // ancho de la orla de rayas
// Estrellas del forro de la solapa y copos del frente del sobre
const STARS = [[150, 34], [118, 62], [182, 62], [86, 88], [150, 78], [214, 88], [56, 110], [116, 106], [184, 106], [244, 110]];
const DOTS = [[26, 52], [34, 100], [20, 146], [62, 122], [60, 176], [104, 150], [118, 184], [150, 168], [196, 150], [182, 186], [240, 122], [242, 176], [274, 52], [266, 100], [280, 146]];
const star = ([x, y], r = 5) => `M${x} ${y - r}L${x + r * 0.26} ${y - r * 0.26}L${x + r} ${y}L${x + r * 0.26} ${y + r * 0.26}L${x} ${y + r}L${x - r * 0.26} ${y + r * 0.26}L${x - r} ${y}L${x - r * 0.26} ${y - r * 0.26}Z`;
const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });
const SCRIPT = Platform.select({ ios: 'Snell Roundhand', default: 'cursive' });

// Dibujo en unidades de 300x200; la solapa cierra en el punto (150, FLAP).
const W = 300;
const H = 200;
const FLAP = 122;
const to = (value, toValue, duration, easing = Easing.inOut(Easing.quad)) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

function Layer({ u, height = H, children }) {
  return <Svg width={W * u} height={height * u} viewBox={`0 0 ${W} ${height}`} style={{ position: 'absolute', left: 0, top: 0 }}>{children}</Svg>;
}

export default function LetterOpening({ name, letter, onOpened, onClose }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [phase, setPhase] = useState('sealed'); // sealed → opening → letter
  const size = Math.min(width - 56, 360);
  const u = size / W;
  const pageWidth = Math.min(width - 32, 440);
  const signWidth = (pageWidth - BAND * 2 - 40 - 12) / 2;
  const [sheet, setSheet] = useState(null); // tamaño de la hoja, para la orla
  const [signing, setSigning] = useState(false);
  const scrollView = useRef(null);
  const scroll = useRef({ y: 0, view: 0, sign: null }).current;
  // La firma empieza cuando se ve, no antes: en móviles pequeños hay que bajar.
  const checkSign = useCallback(() => {
    if (scroll.view && scroll.sign !== null && scroll.y + scroll.view >= scroll.sign) setSigning(true);
  }, [scroll]);
  const v = useRef({
    enter: new Animated.Value(0), float: new Animated.Value(0), seal: new Animated.Value(0),
    flap: new Animated.Value(0), rise: new Animated.Value(0), leave: new Animated.Value(0), sheet: new Animated.Value(0),
  }).current;

  useEffect(() => {
    if (reduceMotion) { v.enter.setValue(1); return undefined; }
    const float = Animated.loop(Animated.sequence([to(v.float, 1, 1900, Easing.inOut(Easing.sin)), to(v.float, 0, 1900, Easing.inOut(Easing.sin))]));
    Animated.spring(v.enter, { toValue: 1, friction: 7, tension: 40, useNativeDriver: true }).start();
    float.start();
    return () => float.stop();
  }, [reduceMotion, v]);

  const open = () => {
    if (phase !== 'sealed') return;
    onOpened?.();
    if (reduceMotion) { v.sheet.setValue(1); setPhase('letter'); return; }
    setPhase('opening');
    Animated.sequence([
      to(v.seal, 1, 220),
      to(v.flap, 1, 620),
      to(v.rise, 1, 620, Easing.out(Easing.cubic)),
      to(v.leave, 1, 420, Easing.in(Easing.quad)),
    ]).start(({ finished }) => {
      if (!finished) return;
      setPhase('letter');
      to(v.sheet, 1, 420, Easing.out(Easing.cubic)).start();
    });
  };

  const between = (value, outputRange, inputRange = [0, 1]) => value.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Fade colors={['#0f2f25', '#081a15', '#040a09']} style={styles.page}>
        {reduceMotion ? null : <Snow width={width} height={height} />}
        {phase !== 'letter' ? (
          <>
            <Animated.View style={[styles.heading, { opacity: between(v.seal, [1, 0]) }]}>
              <Text style={styles.title}>{name ? `${name}, tienes una carta` : 'Tienes una carta'}</Text>
            </Animated.View>

            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Abrir la carta">
              <Animated.View style={{
                width: size, height: H * u,
                opacity: between(v.enter, [0, 1], [0, 0.5]),
                transform: [{ scale: v.enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }, { translateY: between(v.float, [4, -6]) }],
              }}>
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: between(v.leave, [0, height * 0.75]) }] }]}>
                  {/* Interior del sobre, con el forro naranja */}
                  <Layer u={u}><Rect x="0" y="0" width={W} height={H} rx="6" fill="#c24200" /></Layer>
                  {/* La solapa ya levantada, por dentro */}
                  <Animated.View style={{ position: 'absolute', left: 0, top: -FLAP * u, width: size, height: FLAP * u, transformOrigin: 'bottom', transform: [{ scaleY: between(v.flap, [0, 0, 1], [0, 0.5, 1]) }] }}>
                    <Layer u={u} height={FLAP}>
                      <Path d={`M0 ${FLAP} L140 7 Q150 -1 160 7 L300 ${FLAP} Z`} fill={XMAS.pineDark} />
                      <Path d={`M14 ${FLAP} L142 17 Q150 11 158 17 L286 ${FLAP} Z`} fill={ORANGE} />
                      <Path d={STARS.map((p) => star(p)).join('')} fill="#ffe3c4" />
                    </Layer>
                  </Animated.View>
                </Animated.View>

                {/* La carta doblada; el frente del sobre le tapa la parte de abajo */}
                <Animated.View style={[styles.folded, {
                  left: 16 * u, right: 16 * u, top: 12 * u, height: 172 * u,
                  opacity: between(v.leave, [1, 0], [0.6, 1]),
                  transform: [{ translateY: between(v.rise, [0, -84 * u]) }, { scale: between(v.leave, [1, 1.12]) }],
                }]}>
                  <Image source={ICON_ORANGE} resizeMode="contain" style={{ width: 40 * u, height: 38 * u, marginTop: 16 * u }} />
                  <Text style={[styles.foldedTitle, { fontSize: 25 * u }]}>Felices fiestas</Text>
                </Animated.View>

                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: between(v.leave, [0, height * 0.75]) }] }]}>
                  <Layer u={u}>
                    <Defs>
                      <LinearGradient id="letter-front" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#1a5f46" /><Stop offset="1" stopColor="#0f4030" />
                      </LinearGradient>
                    </Defs>
                    <Path d={`M0 6 L150 118 L300 6 V194 Q300 200 294 200 H6 Q0 200 0 194 Z`} fill={XMAS.pine} />
                    <Path d="M2 198 L138 100 Q150 92 162 100 L298 198 Q296 200 294 200 H6 Q4 200 2 198 Z" fill="url(#letter-front)" stroke="#fff" strokeOpacity="0.14" />
                    <Path d={DOTS.map((p) => star(p, 3.6)).join('')} fill={XMAS.gold} opacity="0.75" />
                  </Layer>
                  {/* La solapa cerrada, por fuera */}
                  <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: size, height: FLAP * u, transformOrigin: 'top', transform: [{ scaleY: between(v.flap, [1, 0, 0], [0, 0.5, 1]) }] }}>
                    <Layer u={u} height={FLAP}>
                      <Defs>
                        <LinearGradient id="letter-flap" x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0" stopColor="#175a42" /><Stop offset="1" stopColor="#23775a" />
                        </LinearGradient>
                      </Defs>
                      <Path d={`M0 6 Q0 0 6 0 H294 Q300 0 300 6 L160 ${FLAP - 8} Q150 ${FLAP} 140 ${FLAP - 8} Z`} fill="url(#letter-flap)" stroke={XMAS.gold} strokeOpacity="0.8" strokeWidth="1.4" />
                    </Layer>
                  </Animated.View>
                  {/* Lacre sobre una ramita de abeto */}
                  <Animated.View style={{ position: 'absolute', left: 80 * u, top: 77 * u, opacity: between(v.seal, [1, 0]) }}><SealSprig width={140 * u} /></Animated.View>
                  <Animated.View style={{ position: 'absolute', left: 120 * u, top: 82 * u, width: 60 * u, height: 60 * u, alignItems: 'center', justifyContent: 'center', opacity: between(v.seal, [1, 0]), transform: [{ scale: between(v.seal, [1, 1.35]) }] }}>
                    <Svg width={60 * u} height={60 * u} viewBox="0 0 60 60" style={StyleSheet.absoluteFill}>
                      <Path d="M30 2 C38 1 43 6 49 10 C56 15 59 23 57 31 C56 39 55 46 47 51 C40 57 33 59 25 57 C17 56 9 53 5 45 C1 37 1 29 4 21 C7 12 13 7 20 4 C23 3 27 2 30 2 Z" fill="#e04e00" />
                      <Circle cx="30" cy="30" r="22" fill={ORANGE} stroke="#b83f00" strokeWidth="1.5" />
                    </Svg>
                    <Image source={ICON_WHITE} resizeMode="contain" style={{ width: 30 * u, height: 29 * u }} />
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </Pressable>

            <Animated.View style={[styles.actions, { opacity: between(v.seal, [1, 0]) }]}>
              <TouchableOpacity style={styles.button} onPress={open} accessibilityRole="button"><Text style={styles.buttonText}>Abrir</Text></TouchableOpacity>
              <TouchableOpacity style={styles.later} onPress={onClose} accessibilityRole="button"><Text style={styles.laterText}>Luego</Text></TouchableOpacity>
            </Animated.View>
          </>
        ) : (
          <Animated.View style={[styles.reading, {
            paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, opacity: v.sheet,
            transform: [{ translateY: between(v.sheet, [40, 0]) }, { scale: between(v.sheet, [0.92, 1]) }],
          }]}>
            <View style={styles.sheet} onLayout={(e) => setSheet(e.nativeEvent.layout)}>
              <StripeBorder width={sheet?.width} height={sheet?.height} band={BAND} />
              <ScrollView
                ref={scrollView}
                style={styles.scroll} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false} scrollEventThrottle={32}
                onLayout={(e) => { scroll.view = e.nativeEvent.layout.height; checkSign(); }}
                onScroll={(e) => { scroll.y = e.nativeEvent.contentOffset.y; checkSign(); }}
              >
                <View style={styles.header}><LetterHeader width={Math.min(pageWidth - BAND * 2, 300)} /></View>
                <Text style={styles.greeting} accessibilityRole="header">{letter.greeting(name)}</Text>
                {letter.paragraphs.map((text) => <Text key={text} style={styles.paragraph}>{text}</Text>)}
                <Text style={styles.closing}>{letter.closing}</Text>
                <View style={styles.signatures} onLayout={(e) => { const { y, height: h } = e.nativeEvent.layout; scroll.sign = y + h * 0.7; checkSign(); }}>
                  {letter.signers.map((signer, i) => (
                    <View key={signer.id} style={styles.signer}>
                      <SignatureInk who={signer.id} label={`Firma de ${signer.name}`} width={signWidth} play={signing} delay={450 + i * 2300} duration={2000} still={reduceMotion} />
                      <Text style={styles.signerName}>{signer.name}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
            <TouchableOpacity style={[styles.button, { marginTop: 16 }]} onPress={signing || reduceMotion ? onClose : () => scrollView.current?.scrollToEnd({ animated: true })} accessibilityRole="button"><Text style={styles.buttonText}>{signing || reduceMotion ? 'Cerrar' : 'Seguir leyendo'}</Text></TouchableOpacity>
          </Animated.View>
        )}
      </Fade>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { marginBottom: 56, paddingHorizontal: 28 },
  title: { color: '#fff', fontSize: 26, lineHeight: 32, fontWeight: '800', textAlign: 'center' },
  folded: { position: 'absolute', backgroundColor: PAPER, borderRadius: 4, alignItems: 'center' },
  foldedTitle: { fontFamily: SCRIPT, color: '#2a2320', fontWeight: '700', marginTop: 4 },
  actions: { marginTop: 56, alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 28 },
  button: { backgroundColor: ORANGE, borderRadius: 14, minHeight: 52, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  later: { minHeight: 48, paddingHorizontal: 24, justifyContent: 'center', marginTop: 4 },
  laterText: { color: '#c8cdd4', fontSize: 15, fontWeight: '600' },
  reading: { flexShrink: 1, width: '100%', maxWidth: 472, paddingHorizontal: 16 },
  sheet: { flexShrink: 1, backgroundColor: PAPER, borderRadius: 8, overflow: 'hidden', padding: BAND },
  scroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingHorizontal: 20, paddingBottom: 18 },
  header: { alignItems: 'center', marginHorizontal: -20, marginBottom: 6 },
  greeting: { fontFamily: SERIF, fontSize: 21, lineHeight: 27, fontWeight: '700', color: XMAS.pine, marginBottom: 10 },
  paragraph: { fontFamily: SERIF, fontSize: 15.5, lineHeight: 22.5, color: '#3a322d', marginBottom: 10 },
  closing: { fontFamily: SERIF, fontSize: 16, lineHeight: 23, fontWeight: '700', color: XMAS.pine },
  signatures: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 },
  signer: { alignItems: 'center' },
  signerName: { fontFamily: SERIF, fontSize: 13.5, lineHeight: 20, color: '#2a2320', marginTop: 4 },
});
