// Portada de una carta legendaria o de evento del álbum (código
// "CARD:<clave>"). Si la carta tiene portada propia (eventCoverArt.js) se
// pinta esa; si no, esta genérica, que usa el mismo diseño que la carta: fondo y decoración de la
// semana a lo ancho, el nombre del evento a la izquierda y, a la derecha, el
// escudo con su ilustración (o su emblema si aún no tiene ilustración).
// Las legendarias se mueven como la carta: su decoración, su ilustración y
// un brillo que cruza toda la portada (CoverSweep).
//
// Hueco libre en el perfil (ver eventCoverArt.js): el avatar tapa el centro de
// abajo, la racha la esquina de arriba a la derecha y el degradado todo lo que
// queda por debajo de y≈100. Por eso el escudo va arriba a la izquierda y el
// nombre a su lado, sin llegar a la racha.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { CARD_BY_KEY } from '../../utils/weeklyCards';
import { INNER, SHIELD } from './PlayerCard';
import { Motif } from './WeeklyCard';
import { WEEKLY_ART } from './weeklyCardArt';
import { CoverSweep, EVENT_COVER_ART, coverSweepDefs } from './eventCoverArt';
import { useLegendClock } from './legendMotion';

const W = 320;
const H = 180;
// Escudo (200x290) colocado en la portada.
const CREST = { x: 16, y: 28, scale: 0.36 };
const TEXT_X = 104;
const TEXT_WIDTH = 112;

/** Parte un nombre largo en dos líneas por el espacio más cercano al centro. */
function splitLabel(label) {
  if (label.length <= 12) return [label];
  const spaces = [...label].map((ch, i) => (ch === ' ' ? i : -1)).filter((i) => i > 0);
  if (!spaces.length) return [label];
  const cut = spaces.reduce((best, i) => (Math.abs(i - label.length / 2) < Math.abs(best - label.length / 2) ? i : best));
  return [label.slice(0, cut).replace(/ ·$/, ''), label.slice(cut + 1).replace(/^· /, '')];
}

export const CARD_COVER_PREFIX = 'CARD:';
export const eventCoverTheme = (code) => (String(code || '').startsWith(CARD_COVER_PREFIX) ? CARD_BY_KEY[code.slice(CARD_COVER_PREFIX.length)] || null : null);

export default function EventCover({ code, idBase, animated = true }) {
  const theme = eventCoverTheme(code);
  const legendary = theme?.level === 'legendary';
  // Las de edición especial (Founders) también se mueven
  const clock = useLegendClock(Boolean(theme) && (legendary || theme.level === 'special') && animated);
  const [size, setSize] = useState(null);
  const id = `${idBase}ev`;
  const seed = theme ? (theme.week || theme.year) * 7 + (theme.sede ? theme.sede.length : 0) : 0;
  const wideMotif = useMemo(() => (theme ? <Motif kind={theme.motif} colors={theme.motifColors} seed={seed + 1} clock={clock} /> : null), [theme, seed, clock]);
  const crestMotif = useMemo(() => (theme ? <Motif kind={theme.motif} colors={theme.motifColors} seed={seed} clock={clock} /> : null), [theme, seed, clock]);
  if (!theme) return null;

  // Portada dibujada a mano para esta carta (eventCoverArt.js), si ya la tiene.
  const custom = theme.art ? EVENT_COVER_ART[theme.art] : null;
  if (custom) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <Defs>
            {custom.defs ? custom.defs(id) : null}
            {coverSweepDefs(id)}
          </Defs>
          {custom.draw(id, clock)}
          <CoverSweep id={id} clock={clock} />
        </Svg>
      </View>
    );
  }

  const art = theme.art ? WEEKLY_ART[theme.art] : null;
  const lines = splitLabel(theme.label);
  const labelSize = Math.min(22, TEXT_WIDTH / (Math.max(...lines.map((l) => l.length)) * 0.76));
  const lineGap = labelSize * 1.05;
  const textTop = lines.length > 1 ? 44 : 54;
  const subY = textTop + (lines.length - 1) * lineGap + 20;
  const sub = `${legendary ? '★ LEGENDARIA' : theme.level === 'special' ? 'EDICIÓN ESPECIAL' : 'EVENTO'} · ${theme.year}`;

  // Emblema (icono) en el centro del escudo: en la carta ahí va el jugador.
  // El SVG recorta con "slice": se calcula dónde cae el escudo en pantalla.
  let emblem = null;
  if (size) {
    const k = Math.max(size.width / W, size.height / H);
    const offX = (size.width - W * k) / 2;
    const offY = (size.height - H * k) / 2;
    const iconSize = 100 * CREST.scale * k;
    emblem = (
      <View pointerEvents="none" style={{ position: 'absolute', left: offX + (CREST.x + 100 * CREST.scale) * k - iconSize / 2, top: offY + (CREST.y + 120 * CREST.scale) * k - iconSize / 2 }}>
        <MaterialCommunityIcons name={theme.icon} size={iconSize} color={theme.accent} style={{ opacity: art ? 0.75 : 0.9 }} />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <Defs>
          <RadialGradient id={`${id}bg`} cx="20%" cy="35%" r="90%">
            <Stop offset="0" stopColor={theme.base[0]} />
            <Stop offset="0.55" stopColor={theme.base[1]} />
            <Stop offset="1" stopColor={theme.base[2]} />
          </RadialGradient>
          <LinearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
            {theme.rim.map((color, i) => <Stop key={i} offset={i / (theme.rim.length - 1)} stopColor={color} />)}
          </LinearGradient>
          <RadialGradient id={`${id}base`} cx="62%" cy="30%" r="80%">
            <Stop offset="0" stopColor={theme.base[0]} />
            <Stop offset="0.5" stopColor={theme.base[1]} />
            <Stop offset="1" stopColor={theme.base[2]} />
          </RadialGradient>
          <RadialGradient id={`${id}glow`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={theme.accent} stopOpacity="0.45" />
            <Stop offset="1" stopColor={theme.accent} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={`${id}line`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={theme.accent} stopOpacity="1" />
            <Stop offset="1" stopColor={theme.accent} stopOpacity="0" />
          </LinearGradient>
          <ClipPath id={`${id}clip`}><Path d={INNER} /></ClipPath>
          {art?.defs ? art.defs(id) : null}
          {coverSweepDefs(id)}
        </Defs>

        {/* Fondo a lo ancho con la decoración de la carta */}
        <Rect width={W} height={H} fill={`url(#${id}bg)`} />
        <G transform="translate(0 -50) scale(1.6)" opacity={0.75}>{wideMotif}</G>
        <Path d={`M150 ${H} L290 -20 L320 -20 L180 ${H} Z`} fill="#fff" fillOpacity={0.05} />

        {/* Nombre del evento */}
        {lines.map((line, i) => (
          <SvgText key={line} x={TEXT_X} y={textTop + i * lineGap} fontSize={labelSize} fontWeight="900" fill="#fff" letterSpacing={0.5}>{line}</SvgText>
        ))}
        <Rect x={TEXT_X} y={subY - 13} width={110} height={1.5} fill={`url(#${id}line)`} />
        <SvgText x={TEXT_X} y={subY} fontSize={8} fontWeight="800" fill={theme.accent} letterSpacing={2}>{sub}</SvgText>

        {/* Escudo de la carta, con su ilustración */}
        <Rect x={CREST.x - 30} y={CREST.y - 20} width={140} height={150} fill={`url(#${id}glow)`} />
        <G transform={`translate(${CREST.x} ${CREST.y}) scale(${CREST.scale})`}>
          <Path d={SHIELD} fill={`url(#${id}rim)`} />
          <Path d={INNER} fill={`url(#${id}base)`} />
          <G clipPath={`url(#${id}clip)`}>
            {crestMotif}
            {art?.back ? art.back(id, clock) : null}
            {art?.over ? art.over(id, clock) : null}
          </G>
          <Path d={INNER} fill="none" stroke={theme.rim[1]} strokeOpacity="0.6" strokeWidth="1" />
          {art?.rim ? art.rim(id, clock) : null}
        </G>
        <CoverSweep id={id} clock={clock} />
      </Svg>
      {emblem}
    </View>
  );
}
