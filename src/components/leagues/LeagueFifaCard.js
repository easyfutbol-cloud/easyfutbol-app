// Carta estilo FIFA de EasyFutbol con los datos de la liga y su versión para compartir.
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import PlayerCard from '../profile/PlayerCard';
import ShareCardModal, { CARD_HEIGHT, CARD_WIDTH } from '../ShareCardModal';
import LeaguePlayerAvatar from './LeaguePlayerAvatar';
import { Crest } from './LeagueUI';
import { getPlayer, getTeam, leagueOfTeam, leagueSponsor, playerStats } from '../../data/leaguePreviewData';
import { leagueCardOf } from '../../data/leaguePlayerCard';
import { useTeamProfiles } from '../../data/leagueTeamProfiles';
import { CARD_TIERS } from '../../utils/profileTheme';

const APP_LOGO = require('../../../assets/Logo.png');

export default function LeagueFifaCard({ playerId, width = 230, compact = false, showCity = true }) {
  useTeamProfiles();
  const player = getPlayer(playerId);
  const card = leagueCardOf(playerId);
  if (!player || !card) return null;
  return (
    <PlayerCard
      card={card}
      name={player.name}
      nickname={player.nickname}
      shirtNumber={compact ? null : String(player.number)}
      width={width}
      compact={compact}
      subtitle={compact ? getTeam(player.teamId).short : undefined}
      footerLabel={showCity ? leagueOfTeam(player.teamId).name.toUpperCase() : undefined}
      brandLabel="EASYFUTBOL LEAGUE"
      renderAvatar={(size) => <LeaguePlayerAvatar name={player.name} playerId={player.id} size={size} />}
    />
  );
}

function ShareCard({ cardRef, cardWidth, playerId }) {
  const [width, setWidth] = useState(cardWidth || 0);
  const k = width / CARD_WIDTH;
  const player = getPlayer(playerId);
  const team = getTeam(player.teamId);
  const league = leagueOfTeam(player.teamId);
  const card = leagueCardOf(playerId);
  const stats = playerStats[player.id];
  const tier = CARD_TIERS[card.tier];
  const facts = player.position === 'POR'
    ? [[stats.played, 'PJ'], [stats.cleanSheets, 'PORT. A CERO'], [stats.mvps, 'MVP']]
    : [[stats.played, 'PJ'], [stats.goals, 'GOLES'], [stats.assists, 'ASIST.'], [stats.mvps, 'MVP']];

  return (
    <View ref={cardRef} collapsable={false} style={[styles.card, cardWidth ? { width: cardWidth } : null]} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <LinearGradient colors={['#08090C', '#120904', '#08090C']} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`${team.color}55`, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 0.6 }} style={StyleSheet.absoluteFill} />
      {width > 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100 * k, paddingHorizontal: 70 * k }}>
          <View style={[styles.brand, { gap: 18 * k }]}>
            <Image source={APP_LOGO} style={{ width: 64 * k, height: 64 * k, borderRadius: 16 * k }} />
            <Text style={[styles.brandText, { fontSize: 36 * k, letterSpacing: 5 * k }]}>EASYFUTBOL <Text style={{ color: '#FF8A4C' }}>LEAGUE</Text></Text>
          </View>
          <Text style={[styles.meta, { fontSize: 30 * k, marginTop: 26 * k, letterSpacing: 3 * k }]}>
            CARTA {card.provisional ? 'PROVISIONAL' : tier.label} · {league.name.toUpperCase()} · {league.season.toUpperCase()}
          </Text>

          <View style={{ marginTop: 70 * k }}>
            <LeagueFifaCard playerId={playerId} width={680 * k} showCity={false} />
          </View>

          <View style={[styles.team, { marginTop: 60 * k, gap: 18 * k }]}>
            <Crest team={team} size={70 * k} />
            <Text style={[styles.teamName, { fontSize: 44 * k }]}>{team.name}</Text>
          </View>
          <View style={[styles.facts, { marginTop: 40 * k, paddingVertical: 30 * k, borderRadius: 36 * k }]}>
            {facts.map(([value, label]) => (
              <View key={label} style={styles.fact}>
                <Text style={[styles.factValue, { fontSize: 64 * k }]}>{value}</Text>
                <Text style={[styles.factLabel, { fontSize: 22 * k, letterSpacing: 2 * k }]}>{label}</Text>
              </View>
            ))}
          </View>

          <View style={{ flex: 1 }} />
          {!!leagueSponsor.name && (
            <Text style={[styles.sponsor, { fontSize: 28 * k, letterSpacing: 3 * k }]}>PRESENTADO POR <Text style={styles.sponsorName}>{leagueSponsor.name.toUpperCase()}</Text></Text>
          )}
          <Text style={[styles.cta, { fontSize: 32 * k, marginTop: 18 * k, marginBottom: 90 * k }]}>Consigue tu carta en la app de EasyFutbol</Text>
        </View>
      ) : null}
    </View>
  );
}

export function LeagueCardShareModal({ visible, onClose, playerId }) {
  const player = getPlayer(playerId);
  const card = leagueCardOf(playerId);
  if (!player || !card) return null;
  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      title="Comparte la carta"
      dialogTitle="Compartir la carta"
      fallbackMessage={`🃏 ${player.name}: ${card.provisional ? 'carta en juego' : `media ${card.overall}`} en la EasyFutbol League de ${leagueOfTeam(player.teamId).name}`}
      renderCard={(cardRef, cardWidth) => <ShareCard cardRef={cardRef} cardWidth={cardWidth} playerId={playerId} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: CARD_WIDTH / CARD_HEIGHT, backgroundColor: '#08090C', overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#fff', fontWeight: '900' },
  meta: { color: 'rgba(255,255,255,0.6)', fontWeight: '800', textAlign: 'center' },
  team: { flexDirection: 'row', alignItems: 'center' },
  teamName: { color: '#fff', fontWeight: '900' },
  facts: { flexDirection: 'row', alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  fact: { flex: 1, alignItems: 'center' },
  factValue: { color: '#fff', fontWeight: '900' },
  factLabel: { color: 'rgba(255,255,255,0.55)', fontWeight: '800', marginTop: 4 },
  sponsor: { color: 'rgba(255,255,255,0.55)', fontWeight: '800', textAlign: 'center' },
  sponsorName: { color: '#fff', fontWeight: '900' },
  cta: { color: 'rgba(255,255,255,0.75)', fontWeight: '800', textAlign: 'center' },
});
