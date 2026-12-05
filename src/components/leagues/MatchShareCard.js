import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';
import { CHART } from './LeagueCharts';
import { Crest } from './LeagueUI';
import LeaguePlayerAvatar from './LeaguePlayerAvatar';
import { getPlayer, getTeam, leagueOfTeam, leagueSponsor } from '../../data/leaguePreviewData';

const APP_LOGO = require('../../../assets/Logo.png');

export const MATCH_STAT_ROWS = [
  ['possession', 'Posesión', (value) => `${value}%`],
  ['shots', 'Tiros', (value) => value],
  ['onTarget', 'A puerta', (value) => value],
  ['saves', 'Paradas', (value) => value],
  ['corners', 'Córners', (value) => value],
  ['fouls', 'Faltas', (value) => value],
  ['yellows', 'Amarillas', (value) => value],
];

// Tarjeta del partido para historias (1080x1920): marcador, goleadores, estadísticas y MVP.
// Se dibuja en píxeles de la tarjeta y se escala con `k`.
function MatchCard({ cardRef, cardWidth, match }) {
  const [width, setWidth] = useState(0);
  const k = width / CARD_WIDTH;
  const home = getTeam(match.homeId);
  const away = getTeam(match.awayId);
  const city = leagueOfTeam(match.homeId);
  const mvp = getPlayer(match.mvpId);
  const stats = match.teamStats;
  const headline = match.homeScore === match.awayScore
    ? 'REPARTO DE PUNTOS'
    : `VICTORIA DE ${(match.homeScore > match.awayScore ? home : away).name.toUpperCase()}`;
  const scorers = (side) => match.events.filter((event) => event.type === 'goal' && event.side === side)
    .map((event) => `${getPlayer(event.playerId).name.split(' ').slice(-1)[0]} ${event.minute}'`);

  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <LinearGradient colors={['#08090C', '#0E1014', '#08090C']} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`${home.color}66`, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.5 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', `${away.color}55`]} start={{ x: 0.3, y: 0.5 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <View style={{ flex: 1, paddingTop: 100 * k, paddingHorizontal: 70 * k }}>
          <View style={[styles.brand, { gap: 18 * k }]}>
            <Image source={APP_LOGO} style={{ width: 64 * k, height: 64 * k, borderRadius: 16 * k }} />
            <Text style={[styles.brandText, { fontSize: 36 * k, letterSpacing: 5 * k }]}>EASYFUTBOL <Text style={{ color: '#FF8A4C' }}>LEAGUE</Text></Text>
          </View>
          <Text style={[styles.meta, { fontSize: 32 * k, marginTop: 26 * k, letterSpacing: 3 * k }]}>{city.name.toUpperCase()} · JORNADA {match.round} · {match.day.toUpperCase()}</Text>

          <View style={[styles.scoreRow, { marginTop: 70 * k }]}>
            <TeamBlock team={home} k={k} />
            <Text style={[styles.score, { fontSize: 190 * k, letterSpacing: -6 * k }]}>{match.homeScore}<Text style={{ color: 'rgba(255,255,255,0.35)' }}>-</Text>{match.awayScore}</Text>
            <TeamBlock team={away} k={k} />
          </View>
          <Text style={[styles.headline, { fontSize: 38 * k, marginTop: 34 * k, letterSpacing: 3 * k }]} numberOfLines={1} adjustsFontSizeToFit>{headline}</Text>
          <View style={[styles.scorers, { marginTop: 26 * k, gap: 30 * k }]}>
            <Text style={[styles.scorerText, { fontSize: 30 * k, lineHeight: 44 * k }]}>{scorers('home').join('\n')}</Text>
            <Text style={[styles.scorerText, styles.right, { fontSize: 30 * k, lineHeight: 44 * k }]}>{scorers('away').join('\n')}</Text>
          </View>

          <View style={[styles.statsBox, { marginTop: 50 * k, padding: 44 * k, borderRadius: 44 * k, gap: 30 * k }]}>
            {MATCH_STAT_ROWS.slice(0, 5).map(([key, label, format]) => {
              const h = stats.home[key];
              const a = stats.away[key];
              const top = Math.max(1, h, a);
              return (
                <View key={key}>
                  <View style={styles.statHead}>
                    <Text style={[styles.statValue, { fontSize: 40 * k, width: 140 * k }, h >= a && styles.statLead]}>{format(h)}</Text>
                    <Text style={[styles.statLabel, { fontSize: 30 * k }]}>{label}</Text>
                    <Text style={[styles.statValue, styles.right, { fontSize: 40 * k, width: 140 * k }, a >= h && styles.statLead]}>{format(a)}</Text>
                  </View>
                  <View style={[styles.statBars, { gap: 10 * k, marginTop: 12 * k }]}>
                    <View style={[styles.track, styles.trackLeft, { height: 16 * k, borderRadius: 8 * k }]}>
                      <View style={{ width: `${(h / top) * 100}%`, backgroundColor: CHART.a, borderRadius: 8 * k }} />
                    </View>
                    <View style={[styles.track, { height: 16 * k, borderRadius: 8 * k }]}>
                      <View style={{ width: `${(a / top) * 100}%`, backgroundColor: CHART.b, borderRadius: 8 * k }} />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={[styles.mvp, { marginTop: 36 * k, padding: 30 * k, borderRadius: 36 * k, gap: 28 * k }]}>
            <LeaguePlayerAvatar name={mvp.name} playerId={mvp.id} size={110 * k} featured />
            <View style={{ flex: 1 }}>
              <Text style={[styles.mvpKicker, { fontSize: 26 * k, letterSpacing: 3 * k }]}>MVP DEL PARTIDO</Text>
              <Text style={[styles.mvpName, { fontSize: 46 * k }]} numberOfLines={1}>{mvp.name}</Text>
              <Text style={[styles.mvpTeam, { fontSize: 28 * k }]}>{getTeam(mvp.teamId).name}</Text>
            </View>
          </View>

          <View style={{ flex: 1 }} />
          {!!leagueSponsor.name && (
            <Text style={[styles.sponsor, { fontSize: 28 * k, letterSpacing: 3 * k }]}>PRESENTADO POR <Text style={styles.sponsorName}>{leagueSponsor.name.toUpperCase()}</Text></Text>
          )}
          <Text style={[styles.cta, { fontSize: 32 * k, marginTop: 18 * k, marginBottom: 90 * k }]}>Sigue la liga en la app de EasyFutbol</Text>
        </View>
      ) : null}
    </View>
  );
}

function TeamBlock({ team, k }) {
  return (
    <View style={styles.teamBlock}>
      <Crest team={team} size={190 * k} />
      <Text numberOfLines={2} style={[styles.teamName, { fontSize: 36 * k, marginTop: 20 * k }]}>{team.name}</Text>
    </View>
  );
}

export default function MatchShareModal({ visible, onClose, match }) {
  const home = getTeam(match.homeId);
  const away = getTeam(match.awayId);
  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      title="Comparte el partido"
      dialogTitle="Compartir el partido"
      fallbackMessage={`⚽ ${home.name} ${match.homeScore}-${match.awayScore} ${away.name} · Jornada ${match.round} de la EasyFutbol League`}
      renderCard={(cardRef, cardWidth) => <MatchCard cardRef={cardRef} cardWidth={cardWidth} match={match} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090C', overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#fff', fontWeight: '900' },
  meta: { color: 'rgba(255,255,255,0.6)', fontWeight: '800', textAlign: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  teamBlock: { width: '30%', alignItems: 'center' },
  teamName: { color: '#fff', fontWeight: '900', textAlign: 'center' },
  score: { color: '#fff', fontWeight: '900', fontVariant: ['tabular-nums'] },
  headline: { color: '#FF8A4C', fontWeight: '900', textAlign: 'center' },
  scorers: { flexDirection: 'row' },
  scorerText: { flex: 1, color: 'rgba(255,255,255,0.7)', fontWeight: '700' },
  right: { textAlign: 'right' },
  statsBox: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  statHead: { flexDirection: 'row', alignItems: 'center' },
  statValue: { color: 'rgba(255,255,255,0.7)', fontWeight: '800' },
  statLead: { color: '#fff', fontWeight: '900' },
  statLabel: { flex: 1, color: 'rgba(255,255,255,0.6)', fontWeight: '700', textAlign: 'center' },
  statBars: { flexDirection: 'row' },
  track: { flex: 1, flexDirection: 'row', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' },
  trackLeft: { flexDirection: 'row-reverse' },
  mvp: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(251,191,36,0.1)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.35)' },
  mvpKicker: { color: '#FBBF24', fontWeight: '900' },
  mvpName: { color: '#fff', fontWeight: '900', marginTop: 4 },
  mvpTeam: { color: 'rgba(255,255,255,0.65)', fontWeight: '700', marginTop: 2 },
  sponsor: { color: 'rgba(255,255,255,0.55)', fontWeight: '800', textAlign: 'center' },
  sponsorName: { color: '#fff', fontWeight: '900' },
  cta: { color: 'rgba(255,255,255,0.75)', fontWeight: '800', textAlign: 'center' },
});
