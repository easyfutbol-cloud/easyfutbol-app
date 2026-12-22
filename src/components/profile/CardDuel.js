// Duelo de cartas a pantalla completa: las dos entran desde los lados, chocan y
// se juegan los atributos uno a uno. Todo se mueve en capas nativas. Tocar la
// pantalla salta al resultado; con "Reducir movimiento" se enseña directamente.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import EquippedPlayerCard from './EquippedPlayerCard';
import { Rays } from './CardProgressReveal';
import { CARD_RATIO } from './PlayerCard';
import { useReduceMotion } from './legendMotion';
import { DuelShareModal } from './CardStories';
import { buildCardDuel, duelResultText } from '../../utils/cardDuel';
import { trackFeature } from '../../utils/featureUsage';

const ME = '#ff5a00';
const THEM = '#e6e8ec';
const SPARKS = 16;
const ROUND_MS = 620;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const run = (animation) => new Promise((resolve) => { animation.start(() => resolve()); });
const to = (value, toValue, duration, easing = Easing.out(Easing.quad)) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
const spring = (value, toValue, friction = 6, tension = 90) => Animated.spring(value, { toValue, friction, tension, useNativeDriver: true });

function useValues() {
  return useRef({
    enter: new Animated.Value(0), // 0 fuera de la pantalla, 1 en su sitio, >1 encima del rival
    flash: new Animated.Value(0),
    shake: new Animated.Value(0),
    vs: new Animated.Value(0),
    sparks: new Animated.Value(0),
    meHit: new Animated.Value(0), // 1 = embiste, -1 = recibe el golpe
    themHit: new Animated.Value(0),
    final: new Animated.Value(0),
    spin: new Animated.Value(0),
  }).current;
}

/**
 * El escenario del duelo, para dos cartas o dos equipos. duel: buildCardDuel().
 * names y colors: { me, them }. renderSide(side, width, animated) pinta cada lado,
 * tanto aquí como en la imagen para compartir. result y shareResult: { title, sub }.
 */
export function DuelStage({ visible, duel, heading, names, colors = { me: ME, them: THEM }, result, shareResult = result, shareNames = names, shareCta, shareMessage, renderSide, onClose }) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const cardWidth = Math.max(96, Math.min((width - 60) / 2, 190, (height - 440) / CARD_RATIO));
  const [sharing, setSharing] = useState(false);

  const v = useValues();
  const rows = useRef(duel.rounds.map(() => new Animated.Value(0))).current;
  const [round, setRound] = useState(-1); // último asalto resuelto
  const [done, setDone] = useState(false);
  const [replay, setReplay] = useState(0);
  const skip = useRef(null);

  const finish = useCallback(() => {
    setRound(duel.rounds.length - 1);
    setDone(true);
  }, [duel]);

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    const everything = [...Object.values(v), ...rows];
    everything.forEach((value) => { value.stopAnimation(); value.setValue(0); });
    setRound(-1);
    setDone(false);
    const spin = Animated.loop(Animated.timing(v.spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }));

    const showResult = (animated) => {
      [v.flash, v.shake, v.sparks, v.meHit, v.themHit].forEach((value) => { value.stopAnimation(); value.setValue(0); });
      [v.enter, v.vs, ...rows].forEach((value) => { value.stopAnimation(); value.setValue(1); });
      finish();
      if (!animated) { v.final.setValue(1); return; }
      spin.start();
      v.flash.setValue(0.7);
      v.sparks.setValue(0);
      Animated.parallel([to(v.flash, 0, 420), to(v.sparks, 1, 900), spring(v.final, 1, 5, 60)]).start();
    };
    skip.current = () => { if (!cancelled) { cancelled = true; showResult(true); } };

    if (reduceMotion) {
      showResult(false);
      skip.current = null;
      return () => { cancelled = true; };
    }

    (async () => {
      await wait(250);
      if (cancelled) return;
      // Entran, cogen carrerilla y chocan
      await run(to(v.enter, 0.86, 520, Easing.out(Easing.cubic)));
      if (cancelled) return;
      await run(to(v.enter, 0.74, 260, Easing.inOut(Easing.quad)));
      if (cancelled) return;
      await run(to(v.enter, 1.13, 150, Easing.in(Easing.cubic)));
      if (cancelled) return;
      v.flash.setValue(0.95);
      to(v.flash, 0, 380).start();
      to(v.sparks, 1, 800).start();
      spring(v.vs, 1, 4, 110).start();
      Animated.sequence([1, -1, 0.7, -0.5, 0].map((value) => to(v.shake, value, 55, Easing.linear))).start();
      spring(v.enter, 1, 5, 70).start();
      await wait(900);

      for (let i = 0; i < duel.rounds.length; i += 1) {
        if (cancelled) return;
        const { winner, key } = duel.rounds[i];
        const last = key === 'overall';
        if (last) { await wait(320); if (cancelled) return; }
        spring(rows[i], 1, 7, 80).start();
        await wait(230);
        if (cancelled) return;
        setRound(i);
        if (winner) {
          const hits = winner === 'me' ? [v.meHit, v.themHit] : [v.themHit, v.meHit];
          Animated.parallel([
            Animated.sequence([to(hits[0], 1, 110, Easing.in(Easing.quad)), spring(hits[0], 0, 6, 90)]),
            Animated.sequence([Animated.delay(90), to(hits[1], -1, 90), spring(hits[1], 0, 5, 90)]),
          ]).start();
        }
        await wait(ROUND_MS - 230);
      }
      await wait(380);
      if (cancelled) return;
      cancelled = true;
      showResult(true);
    })();

    return () => {
      cancelled = true;
      skip.current = null;
      spin.stop();
      everything.forEach((value) => value.stopAnimation());
    };
  }, [visible, replay, duel, reduceMotion, finish, rows, v]);

  const score = round >= 0 ? duel.rounds[round].score : { me: 0, them: 0 };
  const burst = width * 1.5;
  const cardHeight = cardWidth * CARD_RATIO;

  const cardStyle = (side) => {
    const dir = side === 'me' ? -1 : 1;
    const hit = side === 'me' ? v.meHit : v.themHit;
    const won = duel.winner === side;
    const lost = duel.winner && !won;
    return {
      zIndex: won ? 2 : 1,
      opacity: v.final.interpolate({ inputRange: [0, 1], outputRange: [1, lost ? 0.42 : 1], extrapolate: 'clamp' }),
      transform: [
        { translateX: v.enter.interpolate({ inputRange: [0, 1, 1.2], outputRange: [dir * width * 0.8, 0, -dir * 14] }) },
        { translateX: hit.interpolate({ inputRange: [-1, 0, 1], outputRange: [dir * 10, 0, -dir * 16] }) },
        { translateY: v.final.interpolate({ inputRange: [0, 1], outputRange: [0, lost ? 10 : 0] }) },
        { rotate: v.enter.interpolate({ inputRange: [0, 0.74, 1, 1.2], outputRange: [`${dir * 26}deg`, `${dir * 7}deg`, '0deg', `${-dir * 3}deg`] }) },
        { rotate: hit.interpolate({ inputRange: [-1, 0, 1], outputRange: [`${dir * 5}deg`, '0deg', `${-dir * 4}deg`] }) },
        { scale: v.final.interpolate({ inputRange: [0, 1], outputRange: [1, won ? 1.1 : lost ? 0.86 : 1] }) },
      ],
    };
  };

  const renderCard = (side) => (
    <Animated.View style={[{ width: cardWidth, height: cardHeight }, cardStyle(side)]}>
      {renderSide(side, cardWidth, done && duel.winner === side)}
    </Animated.View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <LinearGradient colors={['#2a0f02', '#0a0a0c', '#16181d']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.page}>
        <Pressable style={styles.body} onPress={() => skip.current?.()} disabled={done} accessibilityLabel={done ? undefined : 'Saltar al resultado'}>
          <View style={styles.header}>
            {done ? (
              <Animated.View style={{ alignItems: 'center', opacity: v.final, transform: [{ scale: v.final.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] }) }] }} accessibilityLiveRegion="polite">
                <Text style={[styles.result, duel.winner === 'me' && { color: colors.me }]} numberOfLines={1} adjustsFontSizeToFit>{result.title}</Text>
                <Text style={styles.resultSub}>{result.sub}</Text>
              </Animated.View>
            ) : <Text style={styles.heading}>{heading}</Text>}
          </View>

          <Animated.View style={[styles.arena, { height: cardHeight, transform: [{ translateX: v.shake.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) }] }]}>
            {done && duel.winner ? (
              <Animated.View pointerEvents="none" style={[styles.rays, {
                width: burst, height: burst, top: cardHeight / 2 - burst / 2,
                left: width / 2 + (duel.winner === 'me' ? -1 : 1) * (cardWidth / 2 + 6) - burst / 2,
                opacity: v.final.interpolate({ inputRange: [0, 1], outputRange: [0, 0.4], extrapolate: 'clamp' }),
                transform: [{ rotate: v.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
              }]}>
                <Rays color={colors[duel.winner]} size={burst} />
              </Animated.View>
            ) : null}
            {renderCard('me')}
            <View style={styles.gap} />
            {renderCard('them')}
            <View pointerEvents="none" style={styles.center}>
              {Array.from({ length: SPARKS }, (_, i) => {
                const angle = (i / SPARKS) * Math.PI * 2 + (i % 3) * 0.2;
                const reach = 90 + (i % 4) * 34;
                return (
                  <Animated.View key={i} style={[styles.spark, {
                    backgroundColor: i % 3 === 0 ? '#fff' : i % 3 === 1 ? ME : '#ffb347',
                    opacity: v.sparks.interpolate({ inputRange: [0, 0.02, 0.5, 1], outputRange: [0, 1, 0.9, 0] }),
                    transform: [
                      { translateX: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * reach] }) },
                      { translateY: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * reach] }) },
                      { scale: v.sparks.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.3] }) },
                    ],
                  }]} />
                );
              })}
              <Animated.View style={[styles.vs, {
                opacity: Animated.multiply(v.vs.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), v.final.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' })),
                transform: [{ scale: v.vs.interpolate({ inputRange: [0, 1], outputRange: [3, 1] }) }, { rotate: '-8deg' }],
              }]}>
                <Text style={styles.vsText}>VS</Text>
              </Animated.View>
            </View>
          </Animated.View>

          <View style={styles.scoreRow} accessible accessibilityLabel={`${names.me} ${score.me}, ${names.them} ${score.them}`}>
            <Text style={styles.scoreName} numberOfLines={1}>{names.me}</Text>
            <Text style={[styles.score, { color: colors.me }]}>{score.me}</Text>
            <Text style={styles.scoreDash}>–</Text>
            <Text style={[styles.score, { color: colors.them }]}>{score.them}</Text>
            <Text style={[styles.scoreName, styles.right]} numberOfLines={1}>{names.them}</Text>
          </View>

          <View style={styles.rounds}>
            {duel.rounds.map((item, index) => (
              <RoundRow key={item.key} item={item} progress={rows[index]} solved={index <= round} colors={colors} />
            ))}
          </View>
        </Pressable>

        <View style={styles.footer}>
          {done ? (
            <>
              <TouchableOpacity onPress={() => setReplay((n) => n + 1)} style={[styles.button, styles.secondary]} accessibilityRole="button"><Text style={styles.buttonText}>Repetir</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => { setSharing(true); trackFeature('duel_shares'); }} style={[styles.button, { flex: 1.25, backgroundColor: ME }]} accessibilityRole="button"><Text style={styles.buttonText}>Compartir</Text></TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={[styles.button, styles.secondary]} accessibilityRole="button"><Text style={styles.buttonText}>Cerrar</Text></TouchableOpacity>
            </>
          ) : <Text style={styles.skip}>Toca para saltar</Text>}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: v.flash }]} />
      </LinearGradient>
      {/* Dentro del Modal del duelo: en iOS un Modal solo se abre encima de otro si va dentro. */}
      <DuelShareModal visible={sharing} onClose={() => setSharing(false)} duel={duel} names={shareNames} colors={colors} result={shareResult} cta={shareCta} message={shareMessage} renderSide={renderSide} />
    </Modal>
  );
}

// player: { card, equippedKey, name, nickname, avatarUrl, shirtNumber }
export default function CardDuel({ visible, me, them, onClose }) {
  const duel = useMemo(() => buildCardDuel(me.card, them.card), [me.card, them.card]);
  const rivalName = String(them.name || 'Rival').split(' ')[0];
  const result = duelResultText(duel, rivalName);
  const sides = { me, them };
  const renderSide = (side, width, animated) => {
    const player = sides[side];
    return <EquippedPlayerCard equippedKey={player.equippedKey} card={player.card} name={player.name} nickname={player.nickname} avatarUrl={player.avatarUrl} shirtNumber={player.shirtNumber} width={width} animated={animated} />;
  };
  return (
    <DuelStage
      visible={visible} duel={duel} heading="DUELO DE CARTAS" names={{ me: 'Tú', them: rivalName }} result={result}
      // Fuera de la app "tu carta" no se entiende: en la imagen habla quien la comparte.
      shareResult={duel.winner === 'me' ? { title: '¡GANA MI CARTA!', sub: null } : duel.winner ? { ...result, sub: null } : { ...result, sub: 'Nuestras cartas están igualadas' }}
      shareNames={{ me: 'Yo', them: rivalName }} shareCta="¿Y tu carta?"
      shareMessage={`⚡ Duelo de cartas en EasyFutbol: mi ${me.card.overall} contra el ${them.card.overall} de ${rivalName}. ¿Y la tuya?`}
      renderSide={renderSide} onClose={onClose}
    />
  );
}

// De 45 (mínimo de la carta) a 99 (tope)
const barSize = (value) => Math.max(0.06, Math.min(1, (value - 40) / 59));

function RoundRow({ item, progress, solved, colors }) {
  const side = (value, color, who) => {
    const lost = solved && item.winner && item.winner !== who;
    return (
      <View style={[styles.track, who === 'me' && styles.trackMe]}>
        <Animated.View style={[styles.fill, {
          width: `${barSize(value) * 100}%`, backgroundColor: color, opacity: lost ? 0.3 : 1,
          transformOrigin: who === 'me' ? 'right' : 'left',
          transform: [{ scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }],
        }]} />
      </View>
    );
  };
  const number = (value, who) => <Text style={[styles.value, who === 'them' && styles.right, solved && item.winner && item.winner !== who && styles.lost]}>{value}</Text>;
  return (
    <Animated.View style={[styles.round, { opacity: progress }]} accessible accessibilityLabel={`${item.label}: ${item.mine} a ${item.theirs}`}>
      {number(item.mine, 'me')}
      {side(item.mine, colors.me, 'me')}
      <Text style={[styles.label, item.key === 'overall' && styles.labelFinal]} numberOfLines={1} adjustsFontSizeToFit>{item.label}</Text>
      {side(item.theirs, colors.them, 'them')}
      {number(item.theirs, 'them')}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  body: { flex: 1, justifyContent: 'center' },
  header: { height: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginBottom: 18 },
  heading: { color: '#fff', fontSize: 20, fontWeight: '900' },
  result: { color: '#fff', fontSize: 30, fontWeight: '900', textAlign: 'center' },
  resultSub: { color: '#c9cbd0', fontSize: 14, fontWeight: '700', marginTop: 2 },
  arena: { flexDirection: 'row', justifyContent: 'center' },
  gap: { width: 12 },
  rays: { position: 'absolute' },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  spark: { position: 'absolute', width: 9, height: 9, borderRadius: 5 },
  vs: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#0a0a0c', borderWidth: 3, borderColor: ME, alignItems: 'center', justifyContent: 'center' },
  vsText: { color: '#fff', fontSize: 21, fontWeight: '900', fontStyle: 'italic' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 20, paddingHorizontal: 22 },
  scoreName: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '800' },
  score: { fontSize: 42, lineHeight: 48, fontWeight: '900', minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
  scoreDash: { color: '#6b6e76', fontSize: 26, fontWeight: '800', marginHorizontal: 8 },
  right: { textAlign: 'right' },
  rounds: { paddingHorizontal: 22, marginTop: 8 },
  round: { flexDirection: 'row', alignItems: 'center', height: 27 },
  value: { width: 30, color: '#fff', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  lost: { color: '#7d8087' },
  track: { flex: 1, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' },
  trackMe: { alignItems: 'flex-end' },
  fill: { height: 7, borderRadius: 4 },
  label: { width: 92, textAlign: 'center', color: '#d6d7db', fontSize: 13, fontWeight: '800', paddingHorizontal: 6 },
  labelFinal: { color: '#fff', fontSize: 15, fontWeight: '900' },
  footer: { height: 104, flexDirection: 'row', gap: 10, paddingHorizontal: 22, alignItems: 'flex-start', justifyContent: 'center' },
  button: { flex: 1, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#2a2c32' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  skip: { color: '#a5a8ae', fontSize: 13, fontWeight: '700', marginTop: 12 },
});
