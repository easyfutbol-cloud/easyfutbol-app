import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';
import { avatarSource } from '../../utils/defaultAvatar';
import PlayerCard, { CARD_RATIO } from '../profile/PlayerCard';
import WeeklyCard from '../profile/WeeklyCard';
import { CARD_BY_KEY, cardWithoutRating } from '../../utils/weeklyCards';

/**
 * La plantilla naranja de "El 8 semanal" con una carta (o foto) por hueco.
 * La usan el resultado de la semana y el resumen de tus votos.
 */
export const TEMPLATE_IMAGE = require('../../../assets/weekly-lineup-template.png');
export const TEMPLATE_ASPECT_RATIO = 1080 / 1350;

// Centro de cada carta sobre la plantilla, en % del ancho/alto de la imagen.
// Las cartas son demasiado altas para cuatro filas rectas, así que van
// escalonadas y una fila puede empezar a la altura de otra sin pisarla. El
// portero acaba justo encima del @easyfutbol_es de la plantilla.
export const POSITION_SPOTS = {
  delantero: [{ top: 0.39, left: 0.31 }, { top: 0.39, left: 0.69 }],
  centrocampista: [{ top: 0.485, left: 0.12 }, { top: 0.485, left: 0.88 }],
  defensa: [{ top: 0.695, left: 0.27 }, { top: 0.585, left: 0.5 }, { top: 0.695, left: 0.73 }],
  portero: [{ top: 0.8, left: 0.5 }],
};

// Ancho de la carta como fracción del ancho real de la plantilla en pantalla,
// para que escale igual en un móvil pequeño que en una tablet.
const CARD_WIDTH_RATIO = 0.185;
// Las cartas de antes del despliegue del backend no llegan: se queda la foto.
const AVATAR_RATIO = 0.105;

function PlayerPin({ player, spot, containerWidth, onOpen }) {
  if (!containerWidth) return null;

  if (player?.card) {
    const cardWidth = containerWidth * CARD_WIDTH_RATIO;
    const cardHeight = cardWidth * CARD_RATIO;
    return (
      <TouchableOpacity
        style={[styles.pin, { top: `${spot.top * 100}%`, left: `${spot.left * 100}%`, width: cardWidth, marginLeft: -cardWidth / 2, marginTop: -cardHeight / 2 }]}
        activeOpacity={0.8}
        disabled={!onOpen}
        onPress={() => onOpen?.(player.user_id)}
        accessibilityRole="button"
        accessibilityLabel={`Ver perfil de ${player.name}`}
      >
        {/* Su carta especial si lleva una puesta, quieta (el campo se comparte como imagen) y en versión
            compacta como la clásica: sin estadísticas y con la sede. */}
        {player.equipped_card_key && CARD_BY_KEY[player.equipped_card_key] ? (
          <WeeklyCard
            theme={CARD_BY_KEY[player.equipped_card_key]}
            card={cardWithoutRating(player.card)}
            name={player.name}
            nickname={player.nickname}
            avatarUrl={player.avatar_url}
            width={cardWidth}
            animated={false}
            compact
            subtitle={player.location}
          />
        ) : (
          <PlayerCard
            compact
            card={player.card}
            name={player.name}
            nickname={player.nickname}
            avatarUrl={player.avatar_url}
            subtitle={player.location}
            nameColor={player.is_plus ? '#D9DFE8' : undefined}
            width={cardWidth}
          />
        )}
      </TouchableOpacity>
    );
  }

  const avatarSize = containerWidth * AVATAR_RATIO;
  const pinStyle = {
    top: `${spot.top * 100}%`,
    left: `${spot.left * 100}%`,
    width: avatarSize * 1.7,
    marginLeft: -(avatarSize * 1.7) / 2,
    marginTop: -avatarSize / 2,
  };
  const avatarStyle = { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 };

  return (
    <TouchableOpacity style={[styles.pin, pinStyle]} activeOpacity={0.8} disabled={!player?.user_id || !onOpen} onPress={() => onOpen?.(player.user_id)} accessibilityRole="button" accessibilityLabel={player ? `Ver perfil de ${player.name}` : undefined}>
      <View style={[styles.avatarRing, avatarStyle]}>
        {player ? (
          <Image source={avatarSource(resolveSocialAvatarUrl(player.avatar_url))} style={styles.avatarImage} />
        ) : (
          <Text style={[styles.avatarInitial, { fontSize: avatarSize * 0.4 }]}>?</Text>
        )}
      </View>
      {player ? (
        <View style={styles.pinLabel}>
          <Text style={[styles.pinName, player.is_plus && styles.plusName, { fontSize: avatarSize * 0.19 }]} numberOfLines={1}>{player.name}</Text>
          {player.location ? <Text style={[styles.pinLocation, { fontSize: avatarSize * 0.15 }]} numberOfLines={1}>{player.location}</Text> : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}


export default function LineupPitch({ lineup, containerWidth, onOpen }) {
  return (
    <>
      <Image source={TEMPLATE_IMAGE} style={styles.templateImage} resizeMode="contain" />
      {Object.entries(POSITION_SPOTS).map(([position, spots]) =>
        spots.map((spot, index) => (
          <PlayerPin
            key={`${position}-${index}`}
            player={(lineup?.[position] || [])[index]}
            spot={spot}
            containerWidth={containerWidth}
            onOpen={onOpen}
          />
        ))
      )}
    </>
  );
}

const styles = StyleSheet.create({
  templateImage: { width: '100%', height: '100%' },
  pin: { position: 'absolute', alignItems: 'center' },
  avatarRing: { backgroundColor: '#1a1a1a', borderWidth: 3, borderColor: '#000', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  avatarInitial: { color: '#fff', fontWeight: '900' },
  pinLabel: { marginTop: 4, backgroundColor: 'rgba(0,0,0,0.72)', borderRadius: 7, paddingHorizontal: 6, paddingVertical: 3, maxWidth: '100%' },
  pinName: { color: '#fff', fontWeight: '800', textAlign: 'center' },
  plusName: { color: '#D9DFE8' },
  pinLocation: { color: 'rgba(255,255,255,0.7)', fontWeight: '700', textAlign: 'center' },
});
