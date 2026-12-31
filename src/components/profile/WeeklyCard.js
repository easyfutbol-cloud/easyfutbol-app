// Carta de la semana: el mismo escudo que la carta de jugador (PlayerCard),
// pero con el diseño de esa semana del calendario (weeklyCardCalendar2027) y
// la media congelada como estaba al ganarla. El rango de entonces va en el pie.
//
// theme: entrada del calendario (colores, decoración, emblema, nivel).
// card: foto de la carta al ganarla ({ overall, tier, position, attributes, matches_played }).
import React, { useMemo } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SocialAvatar, resolveSocialAvatarUrl } from '../social/SocialComponents';
import { CARD_TIERS, POSITION_SHORT } from '../../utils/profileTheme';
import { CARD_RATIO, INNER, SHIELD } from './PlayerCard';
import { NativeSweep, Piece, weeklyArt } from './weeklyCardArt';
import CardPhoto from '../plus/look/CardPhoto';
import CardSignature from '../plus/look/CardSignature';
import { canSign, cardPaint, hasPlusFrame } from '../../utils/plusLook';
import { PLUS_CARD_KEY } from '../../utils/weeklyCards';
import { paintedTheme } from '../../utils/plusTint';
import { AnimatedPath, twinkle, useNativeLegendClock } from './legendMotion';

const TIER_NAMES = { bronze: 'BRONCE', silver: 'PLATA', gold: 'ORO', elite: 'ÉLITE' };

// Números "aleatorios" fijos por carta: la decoración no cambia entre pantallas.
function seeded(seed) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const star4 = (x, y, r) => `M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z`;
const heart = (x, y, s) => `M${x} ${y + s * 0.9} C ${x - s * 1.4} ${y - s * 0.1} ${x - s * 0.7} ${y - s * 1.1} ${x} ${y - s * 0.35} C ${x + s * 0.7} ${y - s * 1.1} ${x + s * 1.4} ${y - s * 0.1} ${x} ${y + s * 0.9} Z`;
const FLAMES = [
  'M-10 300 C 20 220 0 170 55 110 C 40 175 85 200 72 300 Z',
  'M35 300 C 65 225 55 175 112 120 C 96 190 140 220 128 300 Z',
  'M95 300 C 125 235 140 185 196 140 C 172 205 212 240 212 300 Z',
];

/** Decoración de fondo, dentro del escudo (viewBox 200x290). */
// Estrellas del fondo: [x, y, radio, opacidad] (mismo orden de números que antes)
function motifStars(seed) {
  const rnd = seeded(seed);
  return Array.from({ length: 16 }, () => {
    const x = rnd() * 200; const y = 20 + rnd() * 250; const r = 2 + rnd() * 5;
    return [x, y, r, 0.35 + rnd() * 0.45];
  });
}
// Por debajo de esta altura las estrellas quedan quietas aunque la carta vaya
// en capas nativas: ahí está el dibujo de la punta y la capa iría encima.
const LIVE_STAR_MAX_Y = 222;

// live: la carta va en capas nativas; las estrellas que parpadean las pinta LiveMotif.
export function Motif({ kind, colors, seed, clock, live }) {
  const rnd = seeded(seed);
  const c = (i) => colors[i % colors.length];
  switch (kind) {
    case 'stars':
      // En las legendarias animadas cada estrella parpadea en su momento
      return motifStars(seed).map(([x, y, r, base], i) => {
        if (live && y < LIVE_STAR_MAX_Y) return null;
        const d = star4(x, y, r);
        return clock && !live
          ? <AnimatedPath key={i} d={d} fill={c(i)} opacity={twinkle(clock, (i * 0.37) % 0.8, base * 0.35, 1)} />
          : <Path key={i} d={d} fill={c(i)} opacity={base} />;
      });
    case 'snow':
      return Array.from({ length: 40 }, (_, i) => <Circle key={i} cx={rnd() * 200} cy={10 + rnd() * 275} r={0.5 + rnd() * 1.3} fill={c(i)} opacity={0.3 + rnd() * 0.5} />);
    case 'confetti':
      return Array.from({ length: 30 }, (_, i) => {
        const x = rnd() * 200; const y = 10 + rnd() * 275;
        return <Rect key={i} x={x} y={y} width={2.5 + rnd() * 3} height={5 + rnd() * 5} fill={c(i)} opacity={0.55 + rnd() * 0.4} rotation={rnd() * 180} originX={x} originY={y} />;
      });
    case 'hearts':
      return Array.from({ length: 12 }, (_, i) => <Path key={i} d={heart(rnd() * 200, 20 + rnd() * 250, 4 + rnd() * 6)} fill={c(i)} opacity={0.2 + rnd() * 0.35} />);
    case 'petals':
      return Array.from({ length: 10 }, (_, i) => {
        const x = rnd() * 200; const y = 20 + rnd() * 250; const r = 2.5 + rnd() * 3;
        return (
          <G key={i} opacity={0.3 + rnd() * 0.4}>
            {[0, 72, 144, 216, 288].map((a) => <Circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * r} cy={y + Math.sin((a * Math.PI) / 180) * r} r={r * 0.75} fill={c(i)} />)}
            <Circle cx={x} cy={y} r={r * 0.5} fill="#fde047" />
          </G>
        );
      });
    case 'leaves':
      return Array.from({ length: 14 }, (_, i) => {
        const x = rnd() * 200; const y = 20 + rnd() * 250;
        return <Ellipse key={i} cx={x} cy={y} rx={3 + rnd() * 3} ry={7 + rnd() * 4} fill={c(i)} opacity={0.3 + rnd() * 0.4} rotation={rnd() * 180} originX={x} originY={y} />;
      });
    case 'drops':
      return Array.from({ length: 26 }, (_, i) => {
        const x = rnd() * 210; const y = rnd() * 280;
        return <Line key={i} x1={x} y1={y} x2={x - 5} y2={y + 14} stroke={c(i)} strokeWidth={1.2} strokeLinecap="round" opacity={0.25 + rnd() * 0.4} />;
      });
    case 'bubbles':
      return Array.from({ length: 14 }, (_, i) => <Circle key={i} cx={rnd() * 200} cy={20 + rnd() * 260} r={3 + rnd() * 9} fill="none" stroke={c(i)} strokeWidth={1} opacity={0.3 + rnd() * 0.4} />);
    case 'rays':
      return Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2; const b = a + 0.13;
        return <Path key={i} d={`M150 70 L${150 + 260 * Math.cos(a)} ${70 + 260 * Math.sin(a)} L${150 + 260 * Math.cos(b)} ${70 + 260 * Math.sin(b)} Z`} fill={c(i)} opacity={0.12} />;
      });
    case 'sun':
      return (
        <G>
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2;
            return <Line key={i} x1={165 + 34 * Math.cos(a)} y1={50 + 34 * Math.sin(a)} x2={165 + 60 * Math.cos(a)} y2={50 + 60 * Math.sin(a)} stroke={c(0)} strokeWidth={4} strokeLinecap="round" opacity={0.28} />;
          })}
          <Circle cx={165} cy={50} r={28} fill={c(0)} opacity={0.3} />
        </G>
      );
    case 'moon':
      return (
        <G>
          {Array.from({ length: 12 }, (_, i) => <Path key={i} d={star4(rnd() * 200, 20 + rnd() * 160, 1.5 + rnd() * 3)} fill={c(1)} opacity={0.4 + rnd() * 0.4} />)}
          <Circle cx={160} cy={58} r={26} fill={c(0)} opacity={0.4} />
          <Circle cx={172} cy={50} r={24} fill="#000" opacity={0.55} />
        </G>
      );
    case 'fireworks':
      return [[55, 70], [150, 95], [95, 200], [170, 215]].map(([x, y], i) => (
        <G key={i} opacity={0.45}>
          {Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2; const r1 = 6; const r2 = 18 + (i % 2) * 6;
            return <Line key={k} x1={x + r1 * Math.cos(a)} y1={y + r1 * Math.sin(a)} x2={x + r2 * Math.cos(a)} y2={y + r2 * Math.sin(a)} stroke={c(i)} strokeWidth={1.6} strokeLinecap="round" />;
          })}
          <Circle cx={x} cy={y} r={2} fill={c(i)} />
        </G>
      ));
    case 'bulbs':
      return [40, 110, 180].map((y, row) => (
        <G key={row}>
          <Path d={`M-10 ${y} Q 50 ${y + 22} 100 ${y} T 210 ${y}`} stroke="#d4d4d8" strokeWidth={0.8} fill="none" opacity={0.35} />
          {Array.from({ length: 8 }, (_, i) => {
            const x = 5 + i * 26; const yy = y + Math.sin((i / 8) * Math.PI * 2) * 6 + 5;
            return <Ellipse key={i} cx={x} cy={yy} rx={2.6} ry={3.6} fill={c(i + row)} opacity={0.85} />;
          })}
        </G>
      ));
    case 'net':
      return (
        <G opacity={0.16}>
          {Array.from({ length: 14 }, (_, i) => <Line key={`a${i}`} x1={i * 18 - 40} y1={0} x2={i * 18 + 60} y2={290} stroke={c(0)} strokeWidth={0.8} />)}
          {Array.from({ length: 14 }, (_, i) => <Line key={`b${i}`} x1={i * 18 + 60} y1={0} x2={i * 18 - 40} y2={290} stroke={c(0)} strokeWidth={0.8} />)}
        </G>
      );
    case 'pitch':
      return (
        <G opacity={0.22} stroke={c(0)} strokeWidth={1.2} fill="none">
          <Rect x={14} y={30} width={172} height={240} />
          <Line x1={14} y1={150} x2={186} y2={150} />
          <Circle cx={100} cy={150} r={26} />
          <Rect x={55} y={30} width={90} height={36} />
          <Rect x={55} y={234} width={90} height={36} />
        </G>
      );
    case 'stripes':
      return Array.from({ length: 9 }, (_, i) => <Path key={i} d={`M${i * 34 - 120} 300 L${i * 34 + 40} 0 L${i * 34 + 52} 0 L${i * 34 - 108} 300 Z`} fill={c(i)} opacity={0.18} />);
    case 'arrows':
      return Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, col) => {
        const x = 25 + col * 50; const y = 60 + row * 60;
        return <Path key={`${row}-${col}`} d={`M${x - 10} ${y + 6} L${x} ${y - 6} L${x + 10} ${y + 6}`} stroke={c(0)} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.2} />;
      }));
    case 'spotlights':
      return [[20, -10, 140], [180, -10, 60], [100, -20, 100]].map(([x, y, tx], i) => (
        <Path key={i} d={`M${x} ${y} L${tx - 40} 300 L${tx + 40} 300 Z`} fill={c(0)} opacity={0.08} />
      ));
    case 'waves':
      return Array.from({ length: 6 }, (_, i) => {
        const y = 90 + i * 34;
        return <Path key={i} d={`M-10 ${y} Q 25 ${y - 10} 50 ${y} T 100 ${y} T 150 ${y} T 200 ${y} T 250 ${y}`} stroke={c(i)} strokeWidth={2} fill="none" opacity={0.25} />;
      });
    case 'mud':
      return Array.from({ length: 12 }, (_, i) => <Ellipse key={i} cx={rnd() * 200} cy={120 + rnd() * 170} rx={5 + rnd() * 14} ry={3 + rnd() * 7} fill={c(i)} opacity={0.4 + rnd() * 0.3} />);
    case 'flames':
      return FLAMES.map((d, i) => <Path key={i} d={d} fill={c(i)} opacity={0.35} />);
    default:
      return null;
  }
}

function LiveMotif({ kind, colors, seed, clock, u }) {
  if (kind !== 'stars') return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {motifStars(seed).map(([x, y, r, base], i) => (y < LIVE_STAR_MAX_Y ? (
        <Piece key={i} u={u} box={[x - r - 0.5, y - r - 0.5, r * 2 + 1, r * 2 + 1]} style={{ opacity: twinkle(clock, (i * 0.37) % 0.8, base * 0.35, 1) }}>
          <Path d={star4(x, y, r)} fill={colors[i % colors.length]} />
        </Piece>
      ) : null))}
    </View>
  );
}

// animated: las legendarias y las de edición especial se mueven (brillo que cruza, estrellas, ilustración).
// Ponlo a false para capturas o listas largas.
// compact (cartas pequeñas, como en el campo del 8): sin estadísticas; en su
// sitio va subtitle (la sede), igual que en la carta clásica compacta.
// look: con marco del vestuario Plus, va alrededor de la foto.
export default function WeeklyCard({ theme: baseTheme, look = null, card, name, nickname, avatarUrl, width = 230, animated = true, compact = false, subtitle }) {
  const theme = paintedTheme(baseTheme, card); // la carta Plus, en la pintura del socio
  const framed = hasPlusFrame(look) && !compact && !weeklyArt(theme)?.ownFrame;
  // El marco va en los colores de la carta; la Plus ya es del color del socio
  const framePaint = framed && baseTheme.key !== PLUS_CARD_KEY ? cardPaint(baseTheme) : undefined;
  const height = width * CARD_RATIO;
  const u = width / 200;
  const id = `wc-${theme.key}`;
  const art = weeklyArt(theme, framed);
  // Algunas ediciones especiales (Hall of Fame) enseñan otros números en lugar de los atributos
  const attributes = art?.attributes?.(card) || card.attributes || [];
  const half = Math.ceil(attributes.length / 2);
  const signature = art?.signature ? art.signature(card) : null;
  const signatureSource = typeof signature === 'number' ? signature : signature ? { uri: resolveSocialAvatarUrl(signature) } : null;
  // La firma del socio Plus en cualquier otra carta (la Plus ya lleva la suya); en las compactas no se leería
  const plusSignature = !compact && !art?.signature && canSign(theme.key) ? look?.signature : null;
  const columns = [attributes.slice(0, half), attributes.slice(half)];
  // Algunas cartas llevan un aro grande alrededor de la foto (Plus): el nombre o la firma bajan un poco para no pisarlo
  const nameShift = art?.nameShift || 0;
  // Hall of Fame: el nombre va en letra manuscrita, como la firma, y es el nombre de usuario (nunca el apodo)
  const scriptName = typeof art?.scriptName === 'function' ? art.scriptName(card) : !!art?.scriptName;
  const displayName = scriptName ? (name || nickname || '') : (nickname || name || '').toUpperCase();
  // iOS no encoge solo la letra manuscrita: los nombres largos bajan de tamaño (≈0,32 em por letra en 160 de ancho)
  const scriptSize = Math.min(38, 160 / (Math.max(1, displayName.length) * 0.32));
  const avatarSize = 78 * u;
  const legendary = theme.level === 'legendary';
  // Edición especial: se mueve y brilla como una legendaria, con su propio diseño
  const special = theme.level === 'special';
  const premium = legendary || special;
  // Cartas claras (Plus): textos oscuros en lugar de blancos, sin la sombra
  // oscura de abajo y con un brillo claro detrás de las letras.
  const ink = art?.ink || null;
  const glowStyle = ink
    ? { textShadowColor: ink.glow, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 }
    : { textShadowColor: theme.accent, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 };
  const footerTop = art?.footerTop ?? 232;
  // Pie: el tamaño se calcula para que el texto quepa entero también en la
  // vitrina (adjustsFontSizeToFit falla con letterSpacing y lo cortaba).
  const footerText = `${legendary && !art?.footerRibbon ? '★ ' : ''}${theme.label}${theme.label.length > 16 || art?.footerRibbon ? '' : ` · ${theme.year}`}${legendary && !art?.footerRibbon ? ' ★' : ''}`;
  const footerSide = art?.footerRibbon ? 56 : 30;
  const footerSpacing = theme.label.length > 20 ? 0.3 : theme.label.length > 16 ? 0.8 : 1.4;
  const footerSize = Math.min(8.5, ((200 - footerSide * 2) / footerText.length - footerSpacing) / 0.74);
  // Todo el movimiento va por el driver nativo: el SVG grande queda quieto y
  // solo se mueven vistas (estrellas, capas de art.live y el brillo), sin
  // pasar por JavaScript en cada fotograma.
  const nativeClock = useNativeLegendClock(premium && animated);
  const live = !!nativeClock;
  const clock = null; // las piezas SVG de la carta se dibujan quietas
  const motifSeed = (theme.week || theme.year) * 7 + (theme.sede ? theme.sede.length : 0);
  const motif = useMemo(() => <Motif kind={theme.motif} colors={theme.motifColors} seed={motifSeed} clock={clock} live={live} />, [theme, clock, live, motifSeed]);

  const nameText = (
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.name, glowStyle, scriptName
      ? [styles.scriptName, { top: (112 + nameShift) * u, left: 10 * u, right: 10 * u, fontSize: scriptSize * u, lineHeight: 54 * u, color: art?.signatureColor || theme.accent }]
      : [{ top: (127 + nameShift) * u, left: 16 * u, right: 16 * u, fontSize: 19 * u }, ink ? { color: ink.name } : null]]}>{displayName}</Text>
  );

  return (
    <View style={[styles.shadow, { width, height, shadowColor: theme.rim[1] }]}>
      <Svg width={width} height={height} viewBox="0 0 200 290" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
            {theme.rim.map((color, i) => <Stop key={i} offset={i / (theme.rim.length - 1)} stopColor={color} />)}
          </LinearGradient>
          <RadialGradient id={`${id}-base`} cx="62%" cy="30%" r="80%">
            <Stop offset="0" stopColor={theme.base[0]} />
            <Stop offset="0.5" stopColor={theme.base[1]} />
            <Stop offset="1" stopColor={theme.base[2]} />
          </RadialGradient>
          <LinearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity="0" />
            <Stop offset="0.3" stopColor="#000" stopOpacity="0.4" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.2" />
          </LinearGradient>
          <LinearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={premium ? 0.22 : 0.12} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={theme.accent} stopOpacity="0" />
            <Stop offset="0.5" stopColor={theme.accent} stopOpacity="1" />
            <Stop offset="1" stopColor={theme.accent} stopOpacity="0" />
          </LinearGradient>
          <ClipPath id={`${id}-clip`}><Path d={INNER} /></ClipPath>
          {art?.defs ? art.defs(id) : null}
          <ClipPath id={`${id}-shield`}><Path d={SHIELD} /></ClipPath>
          <LinearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0.38" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
        </Defs>

        <Path d={SHIELD} fill={`url(#${id}-rim)`} />
        {premium ? <Path d={SHIELD} fill="none" stroke={theme.rim[0]} strokeWidth="1.2" strokeOpacity="0.9" /> : null}
        <Path d={INNER} fill={`url(#${id}-base)`} />
        <G clipPath={`url(#${id}-clip)`}>
          {motif}
          {art?.back ? art.back(id, clock, card, live) : null}
          {ink ? null : <Rect x="0" y="146" width="200" height="144" fill={`url(#${id}-shade)`} />}
          <Path d="M-20 200 L120 -20 L132 -20 L-8 200 Z" fill={`url(#${id}-shine)`} />
          <Path d="M30 230 L190 -20 L198 -20 L38 230 Z" fill={`url(#${id}-shine)`} />
          {art?.hideDivider ? null : <Rect x="30" y="151" width="140" height="1.2" fill={`url(#${id}-line)`} />}
          {art?.over ? art.over(id, clock, card, live) : null}
        </G>
        <Path d={INNER} fill="none" stroke={theme.rim[1]} strokeOpacity="0.6" strokeWidth="0.6" />
        {/* Cinta del pie: separa "TEMA · AÑO" de las estadísticas */}
        {art?.footerRibbon ? (
          <G>
            <Path d={`M44 ${footerTop - 2.5} L156 ${footerTop - 2.5} L150 ${footerTop + 4.5} L156 ${footerTop + 11.5} L44 ${footerTop + 11.5} L50 ${footerTop + 4.5} Z`} fill={theme.base[2]} fillOpacity="0.88" stroke={theme.accent} strokeOpacity="0.8" strokeWidth="0.6" />
            <Path d={`M52 ${footerTop - 0.8} L148 ${footerTop - 0.8}`} stroke={theme.accent} strokeOpacity="0.35" strokeWidth="0.4" />
          </G>
        ) : null}
        {art?.rim ? art.rim(id, clock, card, live) : null}
      </Svg>

      {live ? <LiveMotif kind={theme.motif} colors={theme.motifColors} seed={motifSeed} clock={nativeClock} u={u} /> : null}
      {live && art?.live ? art.live({ id, u, clock: nativeClock, card }) : null}
      {/* Legendaria: un brillo cruza toda la carta, borde incluido, una vez por ciclo */}
      {live ? (
        <NativeSweep
          u={u} angle={24} origin={[100, 145]} width={52} height={560} peak={0.38}
          center={nativeClock.interpolate({ inputRange: [0, 0.38, 1], outputRange: [-264, 226, 226] })}
          content={<Path d={SHIELD} fill="#ffffff" />}
        />
      ) : null}
      {live && art?.shine ? art.shine({ u, clock: nativeClock }) : null}

      {/* Emblema de la semana, grande y suave detrás de la foto (si la carta no tiene ilustración propia) */}
      {art?.hideEmblem ? null : <View pointerEvents="none" style={[styles.emblem, { left: 58 * u, top: 66 * u }]}>
        <MaterialCommunityIcons name={theme.icon} size={(legendary ? 92 : 80) * u} color={theme.accent} style={{ opacity: legendary ? 0.24 : 0.18 }} />
      </View>}

      <View style={[styles.rating, { left: 24 * u, top: 34 * u }]}>
        <Text style={[styles.overall, glowStyle, { fontSize: 46 * u, lineHeight: 50 * u }, ink ? { color: ink.number } : null]}>{card.overall}</Text>
        <Text style={[styles.position, { fontSize: 16 * u, color: theme.accent }]}>{POSITION_SHORT[card.position] || 'JUG'}</Text>
        <View style={[styles.miniLine, { width: 28 * u, marginTop: 5 * u, backgroundColor: theme.accent }]} />
      </View>

      {framed ? <CardPhoto look={look} paint={framePaint} uri={avatarUrl} name={name} u={u} animated={live} /> : (
        <View style={[styles.avatar, { right: 26 * u, top: 38 * u, borderRadius: avatarSize, padding: 1.5 * u, backgroundColor: theme.rim[1] }]}>
          <SocialAvatar uri={avatarUrl} name={name} size={avatarSize} />
        </View>
      )}

      {/* Hall of Fame: con firma, la firma va en el sitio del nombre; sin ella, el nombre en manuscrita */}
      {signatureSource ? (
        <Image source={signatureSource} resizeMode="contain" tintColor={art?.signatureColor || theme.accent}
          style={[styles.signature, { left: 8 * u, top: (120 + nameShift) * u, width: 184 * u, height: (37 - nameShift) * u }]} />
      ) : plusSignature ? (
        <CardSignature uri={plusSignature} name={name || nickname} u={u} framed={framed}>{nameText}</CardSignature>
      ) : nameText}

      {compact ? (
        subtitle ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.compactSubtitle, glowStyle, { top: 172 * u, left: 24 * u, right: 24 * u, fontSize: 22 * u, color: ink ? ink.name : '#ffffff' }]}>{subtitle}</Text> : null
      ) : <View style={[styles.attributes, { top: 158 * u, left: 26 * u, right: 26 * u }]}>
        {columns.map((column, index) => (
          <View key={index} style={[styles.column, index === 1 && { borderLeftWidth: 1, borderLeftColor: `${theme.accent}55` }]}>
            {column.map((attribute) => (
              <View key={attribute.key} style={[styles.attribute, { paddingVertical: 1.5 * u }]}>
                <View>
                  <Text style={[styles.attributeValue, { fontSize: 16 * u, minWidth: 24 * u }, ink && { color: ink.value }, attribute.crown && { color: theme.accent }]}>{attribute.value}</Text>
                  {/* Récord: corona pequeña sobre el número */}
                  {attribute.crown ? <MaterialCommunityIcons name="crown" size={8 * u} color={theme.accent} style={[styles.crown, { left: -6 * u, top: -3 * u }]} /> : null}
                </View>
                <Text style={[styles.attributeLabel, { fontSize: 11 * u, color: theme.accent }]}>{attribute.label}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>}

      {/* Pie: tema y año; debajo, el rango que tenía esa semana */}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.footer, { top: (footerTop + (footerSize < 8.5 ? (8.5 - footerSize) * 0.6 : 0)) * u, left: footerSide * u, right: footerSide * u, fontSize: footerSize * u, letterSpacing: footerSpacing * u, color: theme.accent }]}>
        {footerText}
      </Text>
      <Text style={[styles.sub, { top: (footerTop + (art?.footerRibbon ? 13.5 : 14)) * u, fontSize: 6.5 * u, letterSpacing: 1.6 * u }, ink && { color: ink.sub, opacity: 1 }]}>
        {card.progressText && art?.subText?.(card) !== '' ? card.progressText : art?.subText ? art.subText(card) : `${TIER_NAMES[card.tier] || ''} · ${card.matches_played} PJ${theme.week ? ` · SEM ${theme.week}` : ''}${(art?.footerRibbon || !theme.week) && !art?.yearInArt ? ` · ${theme.year}` : ''}`}
      </Text>
    </View>
  );
}

// Rango de la carta normal, por si se quiere pintar al lado de la semanal.
export const tierStyleOf = (tier) => CARD_TIERS[tier] || CARD_TIERS.bronze;

const styles = StyleSheet.create({
  shadow: { alignSelf: 'center', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  emblem: { position: 'absolute' },
  rating: { position: 'absolute', alignItems: 'center' },
  overall: { color: '#fff', fontWeight: '900' },
  position: { fontWeight: '900', letterSpacing: 1.5 },
  miniLine: { height: 1.5, borderRadius: 1 },
  avatar: { position: 'absolute' },
  name: { position: 'absolute', color: '#fff', fontWeight: '900', textAlign: 'center', letterSpacing: 1.2 },
  attributes: { position: 'absolute', flexDirection: 'row' },
  // Savoye en iOS (la misma letra que la firma de ejemplo); en Android, la manuscrita del sistema
  scriptName: { fontFamily: Platform.select({ ios: 'Savoye LET', default: 'cursive' }), fontWeight: '400', letterSpacing: 0 },
  column: { flex: 1, paddingHorizontal: 8 },
  attribute: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  attributeValue: { color: '#fff', fontWeight: '900' },
  attributeLabel: { fontWeight: '800' },
  compactSubtitle: { position: 'absolute', fontWeight: '900', textAlign: 'center', letterSpacing: 0.6 },
  crown: { position: 'absolute', transform: [{ rotate: '-25deg' }] },
  footer: { position: 'absolute', textAlign: 'center', fontWeight: '900' },
  signature: { position: 'absolute', transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.9, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  sub: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: '#ffffff', opacity: 0.75, fontWeight: '800' },
});
