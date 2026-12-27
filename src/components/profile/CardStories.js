// Imágenes 1080x1920 para compartir: el resultado de un duelo y la carta que
// acaba de salir del sobre. Se dibujan en píxeles de la historia y se escalan con `k`.
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';
import WeeklyCard from './WeeklyCard';
import { canSign } from '../../utils/plusLook';

const LOGO = require('../../../assets/Logo.png');
const ORANGE = '#ff5a00';

/** Marco común: logo, titular, contenido y enlace. children recibe la escala k. */
function StoryFrame({ cardRef, cardWidth, title, titleColor = '#fff', sub, glow = ORANGE, colors = ['#2a0f02', '#0d0e11', '#08090b'], cta, children }) {
  const [width, setWidth] = useState(0);
  const k = width / CARD_WIDTH;
  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <LinearGradient colors={colors} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 90 * k, paddingHorizontal: 70 * k }}>
          <Svg width={width} height={width * 1.3} viewBox="0 0 100 130" style={{ position: 'absolute', left: 0, top: 260 * k }}>
            <Defs><RadialGradient id="storyGlow" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={glow} stopOpacity="0.42" /><Stop offset="1" stopColor={glow} stopOpacity="0" /></RadialGradient></Defs>
            <Rect x="0" y="0" width="100" height="130" fill="url(#storyGlow)" />
          </Svg>
          <Image source={LOGO} style={{ width: 120 * k, height: 120 * k, borderRadius: 28 * k }} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.title, { color: titleColor, fontSize: 104 * k, marginTop: 34 * k }]}>{title}</Text>
          {sub ? <Text numberOfLines={2} style={[styles.sub, { fontSize: 42 * k, marginTop: 10 * k }]}>{sub}</Text> : null}
          <View style={styles.middle}>{children(k)}</View>
          <Text style={[styles.cta, { fontSize: 46 * k }]}>{cta}</Text>
          <Text style={[styles.link, { fontSize: 38 * k, marginTop: 10 * k, marginBottom: 100 * k }]}>easyfutbol.es</Text>
        </View>
      ) : null}
    </View>
  );
}

export function DuelShareModal({ visible, onClose, duel, names, colors, result, cta, message, renderSide }) {
  const cell = (item, who, k) => {
    const lost = item.winner && item.winner !== who;
    return <Text style={[styles.number, { width: 150 * k, fontSize: 50 * k, color: lost ? '#6f727a' : colors[who], textAlign: who === 'me' ? 'left' : 'right' }]}>{who === 'me' ? item.mine : item.theirs}</Text>;
  };
  return (
    <ShareCardModal
      visible={visible} onClose={onClose} title="Comparte el duelo" dialogTitle="Compartir el duelo" fallbackMessage={message}
      renderCard={(cardRef, cardWidth) => (
        <StoryFrame cardRef={cardRef} cardWidth={cardWidth} title={result.title} titleColor={duel.winner === 'me' ? colors.me : '#fff'} sub={result.sub} cta={cta}>
          {(k) => (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 26 * k }}>
                {['me', 'them'].map((side) => {
                  const lost = duel.winner && duel.winner !== side;
                  return <View key={side} style={{ opacity: lost ? 0.55 : 1 }}>{renderSide(side, (lost ? 350 : 410) * k, false)}</View>;
                })}
              </View>
              <View style={[styles.score, { marginTop: 20 * k }]}>
                <Text numberOfLines={1} style={[styles.name, { fontSize: 42 * k }]}>{names.me}</Text>
                <Text style={[styles.points, { fontSize: 120 * k, lineHeight: 136 * k, color: colors.me }]}>{duel.score.me}</Text>
                <Text style={[styles.points, { fontSize: 70 * k, color: '#6b6e76', marginHorizontal: 26 * k }]}>–</Text>
                <Text style={[styles.points, { fontSize: 120 * k, lineHeight: 136 * k, color: colors.them }]}>{duel.score.them}</Text>
                <Text numberOfLines={1} style={[styles.name, { fontSize: 42 * k, textAlign: 'right' }]}>{names.them}</Text>
              </View>
              <View style={{ alignSelf: 'stretch', paddingHorizontal: 90 * k, marginTop: 8 * k }}>
                {duel.rounds.map((item) => (
                  <View key={item.key} style={styles.row}>
                    {cell(item, 'me', k)}
                    <Text style={[styles.label, { fontSize: 38 * k, lineHeight: 60 * k }]}>{item.label}</Text>
                    {cell(item, 'them', k)}
                  </View>
                ))}
              </View>
            </>
          )}
        </StoryFrame>
      )}
    />
  );
}

export function NewCardShareModal({ visible, onClose, theme, card, player, look = null }) {
  return (
    <ShareCardModal
      visible={visible} onClose={onClose} title="Comparte tu carta" dialogTitle="Compartir mi carta"
      fallbackMessage={`🃏 ¡Carta nueva en mi álbum de EasyFutbol: ${theme.title}!`}
      renderCard={(cardRef, cardWidth) => (
        <StoryFrame cardRef={cardRef} cardWidth={cardWidth} title="¡CARTA NUEVA!" sub={look?.signature && canSign(theme.key) ? `${theme.title} · ${player.nickname || player.name}` : theme.title} titleColor={theme.accent} glow={theme.rim[1]} colors={[theme.base[0], theme.base[1], '#08090b']} cta="Juega y gánate la tuya">
          {(k) => <WeeklyCard theme={theme} card={card} name={player.name} nickname={player.nickname} avatarUrl={player.avatarUrl} width={760 * k} look={look} animated={false} />}
        </StoryFrame>
      )}
    />
  );
}

/** El mes del informe Plus. data: un mes del informe; label: "Diciembre 2026". */
export function ReportShareModal({ visible, onClose, data, label }) {
  const rows = [['Partidos', data.matches], ['Victorias', data.wins], ['Goles', data.goals], ['Asistencias', data.assists], ['Paradas', data.saves], ['MVP', data.mvps], ['Jugadas que cambiaron el marcador', data.decisive]]
    .filter(([name, value]) => value > 0 || name === 'Partidos');
  return (
    <ShareCardModal
      visible={visible} onClose={onClose} title="Comparte tu mes" dialogTitle="Compartir mi mes" fallbackMessage={`📊 Mi ${label} en EasyFutbol: ${data.matches} partidos, ${data.goals} goles y ${data.assists} asistencias.`}
      renderCard={(cardRef, cardWidth) => (
        <StoryFrame cardRef={cardRef} cardWidth={cardWidth} title={label} titleColor="#ede6fa" sub="Mi informe Plus" glow="#7d6ca3" colors={['#3b2458', '#160b25', '#0a0512']} cta="Descubre tu informe en EasyFutbol">
          {(k) => rows.map(([name, value]) => (
            <View key={name} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 40 * k, minHeight: 142 * k, gap: 30 * k }}>
              <Text numberOfLines={2} style={{ flex: 1, color: '#fff', fontSize: 52 * k, fontWeight: '800' }}>{name}</Text>
              <Text style={{ color: '#ede6fa', fontSize: 104 * k, fontWeight: '900' }}>{value}</Text>
            </View>
          ))}
        </StoryFrame>
      )}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090b', overflow: 'hidden' },
  title: { fontWeight: '900', textAlign: 'center', alignSelf: 'stretch' },
  sub: { color: '#d6d7db', fontWeight: '800', textAlign: 'center' },
  middle: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  score: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  name: { flex: 1, color: '#fff', fontWeight: '900' },
  points: { fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center' },
  number: { fontWeight: '900' },
  label: { flex: 1, color: '#d6d7db', fontWeight: '800', textAlign: 'center' },
  cta: { color: '#fff', fontWeight: '800' },
  link: { color: ORANGE, fontWeight: '800' },
});
