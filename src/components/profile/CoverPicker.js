// Selector de portada en "Editar perfil": las libres y las que ya has ganado
// arriba (no se pueden subir fotos); debajo, las que faltan con su reto y tu progreso.
import React, { memo } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CoverArt, DEFAULT_COVER, hasCoverArt } from './ProfileCover';

const ORANGE = '#ff5a00';

function Thumb({ selected, locked, onPress, children, label, badge }) {
  // badge: 'trophy' (ganada con un reto) o 'star' (de una carta del álbum)
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.thumbWrap} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}>
      <View style={[styles.thumb, selected && styles.thumbSelected]}>
        {children}
        {locked ? <View style={styles.lockOverlay}><Ionicons name="lock-closed" size={18} color="#fff" /></View> : null}
        {selected ? <View style={styles.check}><Ionicons name="checkmark" size={12} color="#fff" /></View> : null}
        {badge ? <View style={styles.badge}><Ionicons name={badge} size={10} color="#fff" /></View> : null}
      </View>
      <Text style={styles.thumbLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

function CoverPicker({ covers, eventCovers, equipped, onSelect, onOpenAlbum }) {
  // La app puede ir por delante del catálogo: solo se enseñan las que sabe dibujar.
  const known = (covers || []).filter((cover) => hasCoverArt(cover.code));
  // Las de cartas del álbum, las más especiales, van primero.
  const available = [...known.filter((cover) => cover.unlocked && cover.event).reverse(), ...known.filter((cover) => cover.unlocked && !cover.event)];
  const locked = known.filter((cover) => !cover.unlocked);
  const selected = known.some((cover) => cover.unlocked && cover.code === equipped) ? equipped : DEFAULT_COVER;

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {available.map((cover) => (
          <Thumb key={cover.code} label={cover.name} selected={selected === cover.code} badge={cover.event ? 'star' : cover.free ? null : 'trophy'} onPress={() => onSelect(cover.code)}>
            <CoverArt code={cover.code} extras={cover.extras} />
          </Thumb>
        ))}
      </ScrollView>

      {eventCovers?.total ? (
        <TouchableOpacity style={styles.eventRow} onPress={onOpenAlbum} activeOpacity={0.85} disabled={!onOpenAlbum} accessibilityRole="button">
          <Ionicons name="albums-outline" size={20} color={ORANGE} />
          <View style={{ flex: 1 }}>
            <Text style={styles.lockedName}>Portadas de evento · {eventCovers.owned}/{eventCovers.total}</Text>
            <Text style={styles.lockedReq}>Cada carta legendaria o de evento que ganes en el álbum trae su portada.</Text>
          </View>
          {onOpenAlbum ? <Ionicons name="chevron-forward" size={18} color="#777" /> : null}
        </TouchableOpacity>
      ) : null}

      {locked.length ? (
        <>
          <Text style={styles.subLabel}>Gana más portadas jugando</Text>
          {locked.map((cover) => {
            const pct = cover.target ? Math.round((cover.progress / cover.target) * 100) : 0;
            return (
              <TouchableOpacity
                key={cover.code}
                style={styles.lockedRow}
                activeOpacity={0.85}
                onPress={() => Alert.alert(cover.name, `${cover.requirement}.\nLlevas ${cover.progress} de ${cover.target}.`)}
                accessibilityLabel={`${cover.name}, bloqueada. ${cover.requirement}. ${cover.progress} de ${cover.target}`}
              >
                <View style={styles.lockedThumb}>
                  <CoverArt code={cover.code} />
                  <View style={styles.lockOverlay}><Ionicons name="lock-closed" size={14} color="#fff" /></View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lockedName}>{cover.name}</Text>
                  <Text style={styles.lockedReq}>{cover.requirement}</Text>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${pct}%` }]} /></View>
                </View>
                <Text style={styles.progressText}>{cover.progress}/{cover.target}</Text>
              </TouchableOpacity>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingVertical: 4 },
  thumbWrap: { width: 112 },
  thumb: { width: 112, aspectRatio: 16 / 9, borderRadius: 10, overflow: 'hidden', backgroundColor: '#171719', borderWidth: 2, borderColor: '#29292d' },
  thumbSelected: { borderColor: ORANGE },
  thumbLabel: { color: '#ddd', fontSize: 11, fontWeight: '600', marginTop: 4 },
  lockOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', bottom: 4, left: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: '#1d1410', borderWidth: 1, borderColor: '#3a2416' },
  subLabel: { color: '#aaa', fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#29292d' },
  lockedThumb: { width: 72, aspectRatio: 16 / 9, borderRadius: 8, overflow: 'hidden' },
  lockedName: { color: '#fff', fontSize: 13, fontWeight: '700' },
  lockedReq: { color: '#999', fontSize: 12, marginTop: 1 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: '#29292d', marginTop: 6, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: ORANGE },
  progressText: { color: '#ccc', fontSize: 12, fontWeight: '700', minWidth: 42, textAlign: 'right' },
});

export default memo(CoverPicker);
