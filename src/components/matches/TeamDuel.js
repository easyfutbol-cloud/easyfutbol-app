// Duelo de equipos antes del partido: los dos colores chocan con la media de las
// cartas de sus jugadores. Nunca sale la carta de nadie en concreto, solo la media.
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { api } from '../../api/client';
import { buildCardDuel } from '../../utils/cardDuel';
import { trackFeature } from '../../utils/featureUsage';
import { DuelStage } from '../profile/CardDuel';
import { CARD_RATIO, INNER, SHIELD } from '../profile/PlayerCard';
import { SocialAvatar } from '../social/SocialComponents';

const TEAMS = {
  white: { name: 'Blanco', color: '#e6e8ec', rim: ['#ffffff', '#aeb4be', '#ffffff'], base: ['#f4f5f7', '#c9cdd4'], ink: '#15161a', soft: '#50545d' },
  black: { name: 'Negro', color: '#ff5a00', rim: ['#ffb07a', '#ff5a00', '#8a2f00'], base: ['#2a2c32', '#08090b'], ink: '#ffffff', soft: '#b9bbc1' },
};
const MAX_FACES = 8;

/** Titular del resultado, visto por quien mira. Exportado para los tests. */
export function teamResultText(duel, sides, myTeam) {
  if (!duel.winner) return { title: '¡IGUALADOS!', sub: 'Las cartas no se deciden. Toca jugarlo' };
  const team = sides[duel.winner];
  return {
    title: team === myTeam ? '¡SOIS FAVORITOS!' : `FAVORITO: ${TEAMS[team].name.toUpperCase()}`,
    sub: team === myTeam || !myTeam ? 'Según las cartas. Ahora falta jugarlo' : 'Según las cartas. Toca darles la sorpresa',
  };
}

function TeamCard({ team, side, width }) {
  const look = TEAMS[team];
  const u = width / 200;
  const extra = side.players.length - MAX_FACES;
  const faces = side.players.slice(0, extra > 0 ? MAX_FACES - 1 : MAX_FACES);
  return (
    <View style={{ width, height: width * CARD_RATIO }}>
      <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`td-${team}-rim`} x1="0" y1="0" x2="1" y2="1">{look.rim.map((color, i) => <Stop key={i} offset={i / 2} stopColor={color} />)}</LinearGradient>
          <LinearGradient id={`td-${team}-base`} x1="0" y1="0" x2="0.6" y2="1">{look.base.map((color, i) => <Stop key={i} offset={i} stopColor={color} />)}</LinearGradient>
        </Defs>
        <Path d={SHIELD} fill={`url(#td-${team}-rim)`} />
        <Path d={INNER} fill={`url(#td-${team}-base)`} />
        <Path d="M18 150 L150 18 L186 22 L18 190 Z" fill="#fff" opacity={team === 'white' ? 0.35 : 0.05} />
      </Svg>
      <Text style={[styles.cardText, { top: 24 * u, fontSize: 15 * u, color: look.soft }]}>EQUIPO</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cardText, { top: 40 * u, fontSize: 29 * u, color: look.ink }]}>{look.name.toUpperCase()}</Text>
      <Text style={[styles.cardText, { top: 72 * u, fontSize: 70 * u, lineHeight: 80 * u, color: look.ink }]}>{side.card.overall}</Text>
      <Text style={[styles.cardText, { top: 149 * u, fontSize: 12 * u, color: look.soft }]}>MEDIA</Text>
      <View style={[styles.faces, { top: 172 * u, left: 20 * u, right: 20 * u, gap: 4 * u }]}>
        {faces.map((player) => <SocialAvatar key={player.user_id} uri={player.avatar_url} name={player.name} size={33 * u} />)}
        {extra > 0 ? <View style={[styles.more, { width: 33 * u, height: 33 * u, borderRadius: 17 * u }]}><Text style={{ color: '#fff', fontSize: 13 * u, fontWeight: '900' }}>+{extra + 1}</Text></View> : null}
      </View>
    </View>
  );
}

// refreshKey: cambia cuando se apunta o se va alguien, para volver a pedir las medias.
export default function TeamDuel({ matchId, enabled, refreshKey, style }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null); // foto fija del duelo mientras está abierto

  useEffect(() => {
    if (!enabled || !matchId) { setData(null); return undefined; }
    let alive = true;
    // data null = aún no hay 3 jugadores con media en cada equipo; con un servidor antiguo, 404.
    api.get(`/social/matches/${matchId}/team-duel`).then((res) => { if (alive) setData(res.data?.data || null); }).catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, [matchId, enabled, refreshKey]);

  const start = useCallback(() => {
    const me = data.my_team || 'white';
    const sides = { me, them: me === 'white' ? 'black' : 'white' };
    setOpen({ data, sides, duel: buildCardDuel(data[sides.me].card, data[sides.them].card) });
    trackFeature('team_duels');
  }, [data]);

  if (!data && !open) return null;
  const names = open ? { me: `${TEAMS[open.sides.me].name}${open.data.my_team ? ' (tú)' : ''}`, them: TEAMS[open.sides.them].name } : null;
  return (
    <>
      <TouchableOpacity style={[styles.button, style]} onPress={start} disabled={!data} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Duelo de equipos: blanco contra negro según las cartas">
        <Ionicons name="flash" size={20} color="#ff5a00" />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Duelo de equipos</Text>
          <Text style={styles.sub}>¿Quién es favorito según las cartas?</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#8d9097" />
      </TouchableOpacity>
      {open ? (
        <DuelStage
          visible duel={open.duel} heading="DUELO DE EQUIPOS" names={names}
          colors={{ me: TEAMS[open.sides.me].color, them: TEAMS[open.sides.them].color }}
          result={teamResultText(open.duel, open.sides, open.data.my_team)}
          shareResult={teamResultText(open.duel, open.sides, null)}
          shareNames={{ me: TEAMS[open.sides.me].name, them: TEAMS[open.sides.them].name }} shareCta="¿Quién gana?"
          shareMessage={`⚡ Duelo de equipos en EasyFutbol: Blanco ${open.data.white.card.overall} - ${open.data.black.card.overall} Negro. ¿Quién gana?`}
          renderSide={(side, width) => <TeamCard team={open.sides[side]} side={open.data[open.sides[side]]} width={width} />}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: 'rgba(255,90,0,0.12)' },
  title: { color: '#fff', fontSize: 15, fontWeight: '900' },
  sub: { color: '#b9bbc1', fontSize: 13, marginTop: 1 },
  cardText: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontWeight: '900', paddingHorizontal: 12 },
  faces: { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  more: { backgroundColor: '#ff5a00', alignItems: 'center', justifyContent: 'center' },
});
