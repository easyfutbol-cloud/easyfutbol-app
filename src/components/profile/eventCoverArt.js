// Portadas dibujadas a mano para las cartas legendarias y de evento. La clave
// es la misma que la ilustración de la carta (theme.art en el calendario y
// WEEKLY_ART en weeklyCardArt.js): al diseñar una carta nueva se diseña
// también aquí su portada. Las que aún no tienen entrada usan la portada
// genérica de EventCover (fondo de la carta + escudo).
//
// Cada entrada: { defs(id), draw(id, clock, live), live({ id, u, clock }) } en
// un viewBox de 320x180, que se recorta con "slice" (en el perfil se ve más o
// menos la franja y 23–157).
// En la app las legendarias se mueven en CAPAS NATIVAS, como las cartas: draw
// pinta una sola vez la portada quieta (con live = true deja fuera lo que se
// mueve) y live() devuelve vistas pequeñas (Piece) que mueve el reloj nativo
// sin pasar por JavaScript. Con u = píxeles por unidad del viewBox.
// draw(id, clock) con un reloj de JS sigue funcionando (herramientas de
// vista previa en src/dev), pero la app no lo usa: redibujaba todo el SVG en
// cada fotograma y el perfil iba lento.
//
// Medido sobre una maqueta del perfil (cabecera 360x150 con degradado):
//   franja buena: y 25–95. Por debajo de y 100 el degradado lo oscurece casi todo.
//   abajo en el centro (x 110–210, y > 95): el avatar del jugador
//   arriba a la derecha (x > 222, y < 58): la etiqueta de racha, si tiene
// Lo importante va arriba a la izquierda o en el centro-arriba; la derecha,
// por debajo de la racha.
import React from 'react';
import { Image, Platform, Text } from 'react-native';
import { Circle, ClipPath, Ellipse, G, Image as SvgImage, LinearGradient, Mask, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Firework, FootballBall, GALA_FONT, King, LOGO_WHITE, LiveFirework, LiveFlame, LiveGlints, LiveHalo, LiveSpark, Piece, RIBBON_COLORS, WEEKLY_ART, cycled, flamePath, star4 } from './weeklyCardArt';
import { AnimatedCircle, AnimatedLine, AnimatedPath, AnimatedRect, pulse, twinkle } from './legendMotion';
import { resolveSocialAvatarUrl } from '../social/SocialComponents';
import { perPaint } from '../../utils/plusTint';
import { plusSigned } from '../../utils/plusLook';
import { nicaraguaCover } from './nicaraguaArt';

// Brillo que cruza la portada una vez por ciclo, como en las cartas
// legendarias. Lo pinta EventCover encima de cualquier portada legendaria.
export function coverSweepDefs(id) {
  return (
    <LinearGradient key="sweep" id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
      <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0.26" />
      <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
    </LinearGradient>
  );
}
export function CoverSweep({ id, clock }) {
  if (!clock) return null;
  return (
    <G rotation={22} origin="160, 90">
      <AnimatedRect x={clock.interpolate({ inputRange: [0, 0.38, 1], outputRange: [-220, 440, 440] })} y={-160} width={70} height={500} fill={`url(#${id}-sweep)`} />
    </G>
  );
}

/** El mismo brillo, en capa nativa. */
export function LiveCoverSweep({ id, u, clock }) {
  return (
    <Piece u={u} box={[-220, -160, 70, 500]} defs={coverSweepDefs(`${id}-ls`)} style={{
      transform: [
        { translateX: clock.interpolate({ inputRange: [0, 0.38, 1], outputRange: [0, 660 * u, 660 * u] }) },
        { rotate: '22deg' },
      ],
    }}>
      <Rect x={-220} y={-160} width={70} height={500} fill={`url(#${id}-ls-sweep)`} />
    </Piece>
  );
}

/** Confeti de FallingConfetti en capa nativa: cae, se mece y "gira". */
function LiveFallingConfetti({ items, u, clock, top = -10, bottom = 190, opacity = 0.85 }) {
  return items.map((c, i) => (
    <Piece key={i} u={u} box={[c.x, top, c.w, c.h]} origin={[c.x + c.w / 2, top + c.h / 2]} style={{
      opacity,
      transform: [
        { translateX: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, c.sway * u, 0, -c.sway * u, 0] }) },
        { translateY: cycled(clock, c.phase, [[0, 0], [1, (bottom - top) * u]]) },
        { scaleY: clock.interpolate({ inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], outputRange: [1, 0.25, 1, 0.25, 1, 0.25, 1, 0.25, 1] }) },
      ],
    }}>
      <Rect x={c.x} y={top} width={c.w} height={c.h} fill={c.color} />
    </Piece>
  ));
}

// Lo que parpadea a la vez va en una sola capa: se reparte en 3 grupos por fase.
const PHASE_GROUPS = [0.1, 0.37, 0.64];
const phaseGroup = (phase) => Math.min(2, Math.floor(phase / 0.27));
function LiveTwinkleGroups({ u, clock, box, items, phaseOf, min, max, length, render }) {
  return PHASE_GROUPS.map((phase, g) => {
    const group = items.filter((item) => phaseGroup(phaseOf(item)) === g);
    if (!group.length) return null;
    return (
      <Piece key={g} u={u} box={box} style={{ opacity: twinkle(clock, phase, min, max, length) }}>
        {group.map(render)}
      </Piece>
    );
  });
}

/**
 * Confeti que cae de arriba abajo una vez por ciclo, cada trozo desde su
 * fase, meciéndose y "girando". Quieto (clock null) se queda repartido.
 * items: [{ x, phase, w, h, sway, color, rot }]
 */
export function FallingConfetti({ items, clock, top = -10, bottom = 190, opacity = 0.85 }) {
  return items.map((c, i) => {
    const y0 = top + c.phase * (bottom - top);
    if (!clock) {
      return <Rect key={i} x={c.x} y={y0} width={c.w} height={c.h} fill={c.color} opacity={opacity * 0.8} rotation={c.rot} originX={c.x} originY={y0} />;
    }
    const cut = 1 - c.phase;
    const y = clock.interpolate({ inputRange: [0, cut, Math.min(cut + 0.0001, 1), 1], outputRange: [y0, bottom, top, y0] });
    const x = clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [c.x, c.x + c.sway, c.x, c.x - c.sway, c.x] });
    const h = clock.interpolate({ inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], outputRange: [c.h, c.h * 0.25, c.h, c.h * 0.25, c.h, c.h * 0.25, c.h, c.h * 0.25, c.h] });
    return <AnimatedRect key={i} x={x} y={y} width={c.w} height={h} fill={c.color} opacity={opacity} />;
  });
}

// Números "aleatorios" fijos para que el dibujo no cambie en cada render.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// --- Fin de año 2026 ---------------------------------------------------------
// Noche del 31 sobre la ciudad: el reloj de la torre da las doce, estallan los
// fuegos y el año va en dorado de gala, como en la carta.
const NYE_FIREWORKS = [
  // [x, y, radio, fase, color]
  [290, 78, 20, 0.05, '#ffd56b'],
  [186, 38, 16, 0.38, '#ffffff'],
  [150, 70, 11, 0.62, '#ff9ee0'],
  [226, 30, 12, 0.8, '#ff8a3d'],
];

const NYE_BUILDINGS = (() => {
  const rnd = seeded(2026);
  const list = [];
  let x = -4;
  while (x < 324) {
    const w = 14 + Math.round(rnd() * 18);
    // Más bajos por la izquierda (va el texto) y altos junto a la torre
    const near = x > 200 && x < 320;
    const h = (near ? 62 : 46) + Math.round(rnd() * (near ? 28 : 22));
    list.push({ x, w, h, seed: rnd() });
    x += w + 1;
  }
  return list;
})();

const TOWER = { x: 236, w: 26, top: 74, clockY: 92 };

// Estrellas y ventanas, calculadas una sola vez (antes en cada render).
// En movimiento, una de cada tres estrellas parpadea.
const NYE_STARS = (() => {
  const rnd = seeded(31);
  return Array.from({ length: 26 }, (_, i) => ({ i, cx: rnd() * 320, cy: 8 + rnd() * 90, r: 0.4 + rnd() * 0.8, base: 0.25 + rnd() * 0.5, tw: i % 3 === 0, phase: (i * 0.29) % 0.8 }));
})();
const NYE_WINDOWS = NYE_BUILDINGS.map((b) => {
  const top = 180 - b.h;
  const wr = seeded(Math.round(b.seed * 10000) + 1);
  const windows = [];
  for (let wy = top + 5; wy < 176; wy += 7) {
    for (let wx = b.x + 3; wx < b.x + b.w - 4; wx += 6) {
      if (wr() > 0.55) {
        const base = 0.35 + wr() * 0.5;
        // Unas pocas ventanas se encienden y apagan (gente celebrando).
        // Se sortea siempre, para que quieta y en movimiento sean iguales.
        const flicker = wr() > 0.9;
        const phase = wr() * 0.8;
        windows.push({ x: wx, y: wy, base, flicker, phase });
      }
    }
  }
  return windows;
});
const NYE_FLICKER = NYE_WINDOWS.flat().filter((w) => w.flicker);

function NyeClockFace({ cx }) {
  return (
    <G>
      <Circle cx={cx} cy={TOWER.clockY} r={9.5} fill="#120e24" stroke="#ffd56b" strokeWidth={1.4} />
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2 - Math.PI / 2;
        const r1 = k % 3 === 0 ? 5.6 : 6.6;
        return <Path key={`t${k}`} d={`M${cx + r1 * Math.cos(a)} ${TOWER.clockY + r1 * Math.sin(a)} L${cx + 7.6 * Math.cos(a)} ${TOWER.clockY + 7.6 * Math.sin(a)}`} stroke="#ffd56b" strokeWidth={k % 3 === 0 ? 0.9 : 0.45} strokeLinecap="round" />;
      })}
      <Path d={`M${cx} ${TOWER.clockY} L${cx} ${TOWER.clockY - 6.8}`} stroke="#fff4bf" strokeWidth={1.1} strokeLinecap="round" />
      <Path d={`M${cx} ${TOWER.clockY} L${cx} ${TOWER.clockY - 4.4}`} stroke="#ffd56b" strokeWidth={1.7} strokeLinecap="round" />
      <Circle cx={cx} cy={TOWER.clockY} r={0.9} fill="#ffd56b" />
    </G>
  );
}
const NYE_SPARKS = [[136, 48, 0.2], [132, 80, 0.6]];

// Confeti solo a la derecha del nombre y el año, para no taparlos al caer.
const NYE_CONFETTI_COLORS = ['#ffd56b', '#ffffff', '#ff9ee0', '#fff4bf'];
const NYE_CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  x: 152 + ((i * 53.7) % 164),
  phase: (i * 0.383) % 1,
  w: 2.2 + (i % 3) * 0.5,
  h: 4.2 + (i % 4) * 0.8,
  sway: 2 + (i % 4),
  color: NYE_CONFETTI_COLORS[i % NYE_CONFETTI_COLORS.length],
  rot: (i * 37) % 180,
}));

const finDeAno = {
  defs: (id) => [
    <LinearGradient key="sky" id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#2c2450" />
      <Stop offset="0.55" stopColor="#151129" />
      <Stop offset="1" stopColor="#06050d" />
    </LinearGradient>,
    <RadialGradient key="horizon" id={`${id}-horizon`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffcf7a" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f3c94e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    <RadialGradient key="clockglow" id={`${id}-clockglow`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd56b" stopOpacity="0.55" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </RadialGradient>,
  ],
  draw: (id, clock, live) => {
    const cx = TOWER.x + TOWER.w / 2;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />

        {/* Estrellas */}
        {NYE_STARS.map((st) => {
          if (live && st.tw) return null;
          return clock && st.tw
            ? <AnimatedCircle key={`s${st.i}`} cx={st.cx} cy={st.cy} r={st.r + 0.3} fill="#fff" opacity={twinkle(clock, st.phase, st.base * 0.3, 1)} />
            : <Circle key={`s${st.i}`} cx={st.cx} cy={st.cy} r={st.r} fill="#fff" opacity={st.base} />;
        })}

        {/* Fuegos artificiales */}
        {live ? null : NYE_FIREWORKS.map(([x, y, r, phase, color], i) => <Firework key={`f${i}`} x={x} y={y} r={r} phase={phase} color={color} clock={clock} />)}

        {/* Confeti cayendo */}
        {live ? null : <FallingConfetti items={NYE_CONFETTI} clock={clock} />}

        {/* Resplandor de la ciudad */}
        <Rect x={120} y={70} width={260} height={130} fill={`url(#${id}-horizon)`} />

        {/* La ciudad, con ventanas encendidas */}
        {NYE_BUILDINGS.map((b, i) => (
          <G key={`b${i}`}>
            <Rect x={b.x} y={180 - b.h} width={b.w} height={b.h} fill="#0b0818" />
            {NYE_WINDOWS[i].map((w) => {
              if (live && w.flicker) return null;
              return clock && w.flicker
                ? <AnimatedRect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width={2.6} height={3.2} fill="#ffd56b" opacity={twinkle(clock, w.phase, 0.08, 0.95, 0.3)} />
                : <Rect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width={2.6} height={3.2} fill="#ffd56b" opacity={w.base} />;
            })}
          </G>
        ))}

        {/* Torre del reloj dando las doce */}
        <Path d={`M${TOWER.x} 180 L${TOWER.x} ${TOWER.top} L${cx} ${TOWER.top - 22} L${TOWER.x + TOWER.w} ${TOWER.top} L${TOWER.x + TOWER.w} 180 Z`} fill="#0b0818" />
        <Path d={`M${cx} ${TOWER.top - 22} L${cx} ${TOWER.top - 30}`} stroke="#ffd56b" strokeWidth={1} strokeLinecap="round" />
        {live ? null : clock
          ? <AnimatedCircle cx={cx} cy={TOWER.clockY} r={pulse(clock, 15, 21, 2)} fill={`url(#${id}-clockglow)`} />
          : <Circle cx={cx} cy={TOWER.clockY} r={18} fill={`url(#${id}-clockglow)`} />}
        <NyeClockFace cx={cx} />

        {/* Nombre y año, en dorado de gala */}
        <SvgText x={20} y={40} fontSize={11} fontWeight="800" fill="#fff" letterSpacing={4.5}>FIN DE AÑO</SvgText>
        <SvgText x={16} y={82} fontFamily={GALA_FONT} fontWeight="700" fontSize={46} letterSpacing={2} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>2026</SvgText>
        <SvgText x={20} y={96} fontSize={7.5} fontWeight="800" fill="#ffd56b" letterSpacing={2.5}>★ CARTA LEGENDARIA</SvgText>
        {live ? null : NYE_SPARKS.map(([x, y, phase], i) => (
          clock
            ? <AnimatedPath key={`d${i}`} d={star4(x, y, 4.5, 0.18)} fill="#fff4bf" opacity={twinkle(clock, phase, 0.2, 1, 0.3)} />
            : <Path key={`d${i}`} d={star4(x, y, 3.8, 0.18)} fill="#fff4bf" opacity={0.85} />
        ))}
      </G>
    );
  },
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const cx = TOWER.x + TOWER.w / 2;
    return (
      <>
        <LiveTwinkleGroups u={u} clock={clock} box={[0, 0, 320, 110]} items={NYE_STARS.filter((st) => st.tw)} phaseOf={(st) => st.phase} min={0.15} max={1} length={0.18}
          render={(st) => <Circle key={st.i} cx={st.cx} cy={st.cy} r={st.r + 0.3} fill="#fff" />} />
        {NYE_FIREWORKS.map(([x, y, r, phase, color], i) => <LiveFirework key={`f${i}`} u={u} clock={clock} x={x} y={y} r={r} phase={phase} color={color} />)}
        <LiveFallingConfetti items={NYE_CONFETTI} u={u} clock={clock} />
        <LiveTwinkleGroups u={u} clock={clock} box={[0, 90, 320, 90]} items={NYE_FLICKER} phaseOf={(w) => w.phase} min={0.08} max={0.95} length={0.3}
          render={(w) => <Rect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width={2.6} height={3.2} fill="#ffd56b" />} />
        <LiveHalo u={u} defs={finDeAno.defs(pid)} clock={clock} cx={cx} cy={TOWER.clockY} rMin={15} rMax={21} cycles={2} fill={`url(#${pid}-clockglow)`} />
        <Piece u={u} box={[cx - 11, TOWER.clockY - 11, 22, 22]}><NyeClockFace cx={cx} /></Piece>
        {NYE_SPARKS.map(([x, y, phase]) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={4.5} k={0.18} fill="#fff4bf" phase={phase} min={0.2} max={1} length={0.3} />)}
      </>
    );
  },
};

// --- Reyes (S1) ----------------------------------------------------------------
// Como en la carta: la estrella de Oriente arriba, con su cola señalando el
// camino, y los tres Reyes de espaldas sobre una duna, a contraluz, mirándola.
// En movimiento: la estrella late y destella, cruza una estrella fugaz, el
// cielo parpadea y brillan los tocados.
const EAST_STAR = { x: 186, y: 52 };
// [x, y de los pies, escala, tocado, color de la capa] — por debajo de la racha
const COVER_KINGS = [[250, 120, 0.66, 'crown', '#c21d45'], [298, 122, 0.66, 'cap', '#1fa36b'], [274, 125, 0.7, 'turban', '#2f6dff']];

const REYES_STARS = (() => {
  const rnd = seeded(106);
  return Array.from({ length: 34 }, (_, i) => ({ i, cx: rnd() * 320, cy: 6 + rnd() * 100, r: 0.4 + rnd() * 0.8, base: 0.25 + rnd() * 0.5, tw: i % 3 === 0, phase: (i * 0.31) % 0.8 }));
})();
const REYES_GLINTS = [[132, 26, 3], [314, 70, 2.4], [222, 22, 2.2], [160, 98, 2]];

const reyes = {
  defs: (id) => [
    <LinearGradient key="sky" id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#3a2172" />
      <Stop offset="0.55" stopColor="#1d0f42" />
      <Stop offset="1" stopColor="#0a0518" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fff6d0" stopOpacity="0.95" />
      <Stop offset="0.25" stopColor="#ffd56b" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="tail" id={`${id}-tail`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#fff2c2" stopOpacity="0.75" />
      <Stop offset="1" stopColor="#ffd56b" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="horizon" id={`${id}-horizon`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffcf7a" stopOpacity="0.55" />
      <Stop offset="0.5" stopColor="#b07ae8" stopOpacity="0.3" />
      <Stop offset="1" stopColor="#9a6fe0" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="dune" id={`${id}-dune`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#2a1858" />
      <Stop offset="1" stopColor="#0d0620" />
    </LinearGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f3c94e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
  ],
  draw: (id, clock, live) => {
    const { x: sx, y: sy } = EAST_STAR;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Vía láctea en diagonal */}
        <Path d="M-20 120 Q 140 40 340 0 L340 40 Q 150 80 -20 160 Z" fill="#b9a2ff" opacity={0.07} />

        {/* Cielo estrellado */}
        {REYES_STARS.map((st) => {
          if (live && st.tw) return null;
          return clock && st.tw
            ? <AnimatedCircle key={`s${st.i}`} cx={st.cx} cy={st.cy} r={st.r + 0.3} fill="#fff" opacity={twinkle(clock, st.phase, st.base * 0.3, 1)} />
            : <Circle key={`s${st.i}`} cx={st.cx} cy={st.cy} r={st.r} fill="#fff" opacity={st.base} />;
        })}
        {live ? null : REYES_GLINTS.map(([x, y, r], i) => (
          clock
            ? <AnimatedPath key={`b${i}`} d={star4(x, y, r)} fill="#e9dcff" opacity={twinkle(clock, 0.1 + i * 0.2, 0.25, 0.9, 0.25)} />
            : <Path key={`b${i}`} d={star4(x, y, r)} fill="#e9dcff" opacity={0.6} />
        ))}

        {/* Estrella fugaz: cruza una vez por ciclo */}
        {clock ? (
          <AnimatedLine
            x1={clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [20, 20, 104, 104] })}
            y1={clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [10, 10, 34, 34] })}
            x2={clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [20, 20, 130, 130] })}
            y2={clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [10, 10, 41, 41] })}
            stroke="#fff6d0"
            strokeWidth={1.2}
            strokeLinecap="round"
            opacity={clock.interpolate({ inputRange: [0, 0.55, 0.58, 0.64, 0.67, 1], outputRange: [0, 0, 0.9, 0.9, 0, 0] })}
          />
        ) : null}

        {/* Estrella de Oriente: la cola señala hacia los Reyes */}
        <Path d={`M${sx} ${sy} L${sx + 62} ${sy + 62} L${sx + 52} ${sy + 68} Z`} fill={`url(#${id}-tail)`} opacity={0.5} />
        <Path d={`M${sx} ${sy} L${sx + 36} ${sy + 68} L${sx + 30} ${sy + 70} Z`} fill={`url(#${id}-tail)`} opacity={0.3} />
        {live ? null : clock
          ? <AnimatedCircle cx={sx} cy={sy} r={pulse(clock, 20, 28, 3)} opacity={pulse(clock, 0.75, 1, 3)} fill={`url(#${id}-halo)`} />
          : <Circle cx={sx} cy={sy} r={23} fill={`url(#${id}-halo)`} />}
        <Path d={star4(sx, sy, 14, 0.16)} fill="#fff6d0" />
        {live ? null : clock
          ? <AnimatedPath d={star4(sx, sy, 9, 0.2)} fill="#ffffff" rotation={45} originX={sx} originY={sy} opacity={pulse(clock, 0.25, 1, 3)} />
          : <Path d={star4(sx, sy, 7, 0.2)} fill="#ffffff" rotation={45} originX={sx} originY={sy} opacity={0.9} />}

        {/* Horizonte y dunas */}
        <Ellipse cx={272} cy={118} rx={90} ry={34} fill={`url(#${id}-horizon)`} />
        <Path d="M-10 150 Q 70 128 150 140 T 330 128 L330 190 L-10 190 Z" fill="#150a30" />
        <Path d="M140 190 Q 180 132 232 122 Q 276 112 330 120 L330 190 Z" fill={`url(#${id}-dune)`} />

        {/* Los tres Reyes de espaldas, mirando a la estrella */}
        {COVER_KINGS.map(([x, y, sc, kind, trim]) => (
          <King key={kind} x={x} y={y} s={sc} kind={kind} fill="#07031a" gold="#e8b84f" trim={trim} />
        ))}
        {clock && !live ? COVER_KINGS.map(([x, y, sc], i) => (
          <AnimatedPath key={`k${i}`} d={star4(x, y - 75 * sc, 3, 0.16)} fill="#ffffff" opacity={twinkle(clock, 0.15 + i * 0.3, 0, 1, 0.14)} />
        )) : null}

        {/* Nombre, en dorado de gala */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 1 · 2027</SvgText>
        <SvgText x={16} y={76} fontFamily={GALA_FONT} fontWeight="700" fontSize={44} letterSpacing={1} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>Reyes</SvgText>
        {/* Más aire que en Fin de año: la «y» de Didot baja y acaba en bola */}
        <SvgText x={20} y={99} fontSize={7.5} fontWeight="800" fill="#ffd56b" letterSpacing={2.5}>★ CARTA LEGENDARIA</SvgText>
      </G>
    );
  },
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const { x: sx, y: sy } = EAST_STAR;
    return (
      <>
        <LiveTwinkleGroups u={u} clock={clock} box={[0, 0, 320, 110]} items={REYES_STARS.filter((st) => st.tw)} phaseOf={(st) => st.phase} min={0.15} max={1} length={0.18}
          render={(st) => <Circle key={st.i} cx={st.cx} cy={st.cy} r={st.r + 0.3} fill="#fff" />} />
        {REYES_GLINTS.map(([x, y, r], i) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={r} k={0.28} fill="#e9dcff" phase={0.1 + i * 0.2} min={0.25} max={0.9} length={0.25} />)}
        {/* Estrella fugaz: entra por arriba a la izquierda y se apaga */}
        <Piece u={u} box={[103, 33, 28, 9]} style={{
          opacity: clock.interpolate({ inputRange: [0, 0.55, 0.58, 0.64, 0.67, 1], outputRange: [0, 0, 0.9, 0.9, 0, 0] }),
          transform: [
            { translateX: clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [-84 * u, -84 * u, 0, 0] }) },
            { translateY: clock.interpolate({ inputRange: [0, 0.55, 0.66, 1], outputRange: [-24 * u, -24 * u, 0, 0] }) },
          ],
        }}>
          <Path d="M104 34 L130 41" stroke="#fff6d0" strokeWidth={1.2} strokeLinecap="round" />
        </Piece>
        <LiveHalo u={u} defs={reyes.defs(pid)} clock={clock} cx={sx} cy={sy} rMin={20} rMax={28} cycles={3} opacity={pulse(clock, 0.75, 1, 3)} fill={`url(#${pid}-halo)`} />
        <Piece u={u} box={[sx - 15, sy - 15, 30, 30]}><Path d={star4(sx, sy, 14, 0.16)} fill="#fff6d0" /></Piece>
        <Piece u={u} box={[sx - 10, sy - 10, 20, 20]} style={{ opacity: pulse(clock, 0.25, 1, 3) }}>
          <Path d={star4(sx, sy, 9, 0.2)} fill="#ffffff" rotation={45} originX={sx} originY={sy} />
        </Piece>
        {COVER_KINGS.map(([x, y, sc], i) => <LiveSpark key={i} u={u} clock={clock} x={x} y={y - 75 * sc} r={3} k={0.16} fill="#ffffff" phase={0.15 + i * 0.3} min={0} max={1} length={0.14} />)}
      </>
    );
  },
};

// --- Carnaval (S5) -------------------------------------------------------------
// Fiesta de noche: serpentinas que cuelgan y ondean, confeti y luces de
// verbena, y el protagonista de la carta en grande: el balón disfrazado con el
// antifaz dorado y la pluma (se reutiliza el dibujo de la carta, ampliado).
const CARNIVAL_COLORS = ['#ffd23f', '#3ee0c8', '#ff5ab4', '#7c5cff', '#ffffff'];
// [x, y inicial, tramos, amplitud, color]. Las de la izquierda, cortas, no
// llegan al nombre (en Didot acaba hacia x 192).
const COVER_STREAMERS = [
  [24, -4, 1, 7, '#3ee0c8'],
  [92, -4, 1, 7, '#ffd23f'],
  [146, -4, 1, 7, '#ff5ab4'],
  [208, -4, 5, 9, '#ffd23f'],
  [234, -4, 2, 7, '#3ee0c8'],
  [312, -4, 5, 9, '#7c5cff'],
];
const coverStreamerPath = ([x, y, n, amp], sw) => {
  let d = `M${x} ${y}`;
  for (let i = 0; i < n; i += 1) {
    const side = i % 2 ? 1 : -1;
    const a = amp * side * (1 + sw * side * 0.45);
    const y0 = y + i * 22;
    d += ` C ${(x + a).toFixed(2)} ${y0 + 6} ${(x + a).toFixed(2)} ${y0 + 16} ${x} ${y0 + 22}`;
  }
  return d;
};
const CARNIVAL_CONFETTI = Array.from({ length: 30 }, (_, i) => ({
  x: 182 + ((i * 47.3) % 136),
  phase: (i * 0.383) % 1,
  w: 2.6 + (i % 3) * 0.8,
  h: 5 + (i % 4) * 1.1,
  sway: 2 + (i % 5),
  color: CARNIVAL_COLORS[i % CARNIVAL_COLORS.length],
  rot: (i * 37) % 180,
}));
// Luces de verbena desenfocadas: [x, y, radio, color, fase]
const CARNIVAL_BOKEH = [[200, 84, 16, '#ff5ab4', 0.1], [214, 30, 11, '#3ee0c8', 0.4], [300, 108, 18, '#7c5cff', 0.7], [132, 104, 10, '#ffd23f', 0.25], [236, 118, 13, '#ff9ee0', 0.55]];
// El balón con antifaz de la carta está en (100, 262) con radio 10
const MASKED_BALL = { x: 248, y: 98, scale: 2.3 };

const carnaval = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="78%" cy="45%" r="85%">
      <Stop offset="0" stopColor="#8a2a9c" />
      <Stop offset="0.5" stopColor="#3a0d47" />
      <Stop offset="1" stopColor="#12041a" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f3c94e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    ...WEEKLY_ART.carnaval.defs(id),
  ],
  draw: (id, clock, live) => {
    const { x: bx, y: by, scale } = MASKED_BALL;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />

        {/* Luces de verbena (en capas nativas se quedan quietas: irían encima del balón) */}
        {CARNIVAL_BOKEH.map(([x, y, r, color, phase]) => (
          clock && !live
            ? <AnimatedCircle key={`l${x}`} cx={x} cy={y} r={r} fill={color} opacity={twinkle(clock, phase, 0.08, 0.3, 0.4)} />
            : <Circle key={`l${x}`} cx={x} cy={y} r={r} fill={color} opacity={0.16} />
        ))}

        {/* Serpentinas colgando, que ondean */}
        {live ? null : COVER_STREAMERS.map((st) => {
          const d = clock ? clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 1, 0, -1, 0].map((sw) => coverStreamerPath(st, sw)) }) : coverStreamerPath(st, 0);
          const P = clock ? AnimatedPath : Path;
          return (
            <G key={`st${st[0]}`}>
              <P d={d} stroke="#000000" strokeWidth={2.6} fill="none" opacity={0.25} transform="translate(0.8 1)" />
              <P d={d} stroke={st[4]} strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.95} />
            </G>
          );
        })}

        {live ? null : <FallingConfetti items={CARNIVAL_CONFETTI} clock={clock} />}

        {/* El balón disfrazado, como en la punta de la carta, en grande */}
        <G transform={`translate(${bx - 100 * scale} ${by - 262 * scale}) scale(${scale})`}>
          {WEEKLY_ART.carnaval.over(id, clock, null, live)}
        </G>

        {/* Nombre, en dorado de gala */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 5 · 2027</SvgText>
        <SvgText x={16} y={76} fontFamily={GALA_FONT} fontWeight="700" fontSize={40} letterSpacing={0.5} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>Carnaval</SvgText>
        <SvgText x={20} y={96} fontSize={7.5} fontWeight="800" fill="#ff9ee0" letterSpacing={2.5}>★ CARTA LEGENDARIA</SvgText>
      </G>
    );
  },
  live: ({ u, clock }) => {
    const { x: bx, y: by, scale } = MASKED_BALL;
    return (
      <>
        {/* Serpentinas: se mecen colgadas de su punto de arriba */}
        {COVER_STREAMERS.map((st, i) => {
          const [x, y, n, amp] = st;
          const d = coverStreamerPath(st, 0);
          const half = amp * 1.6 + 3;
          return (
            <Piece key={i} u={u} box={[x - half, y - 2, half * 2, n * 22 + 4]} origin={[x, y]} style={{
              transform: [{ rotate: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (i % 2 ? [0, 3, 0, -3, 0] : [0, -3, 0, 3, 0]).map((v) => `${v}deg`) }) }],
            }}>
              <Path d={d} stroke="#000000" strokeWidth={2.6} fill="none" opacity={0.25} transform="translate(0.8 1)" />
              <Path d={d} stroke={st[4]} strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.95} />
            </Piece>
          );
        })}
        <LiveFallingConfetti items={CARNIVAL_CONFETTI} u={u} clock={clock} />
        {/* Destellos del antifaz, en la escala del balón grande */}
        {[[-10, -9, 2.2, 0.1], [13.5, -6, 1.6, 0.45], [-15, 1, 1.4, 0.7]].map(([dx, dy, r, ph]) => (
          <LiveSpark key={dx} u={u} clock={clock} x={bx + dx * scale} y={by + dy * scale} r={r * scale} k={0.28} fill="#ffffff" phase={ph} min={0.1} max={1} length={0.24} />
        ))}
      </>
    );
  },
};

// --- San Valentín (S6, evento: quieta) -----------------------------------------
// "Corazón en el centro del campo": la línea de medio campo y, en vez del
// círculo central, un corazón de cal; dentro, el corazón-balón de la carta con
// la flecha de Cupido, en grande. Corazones sueltos alrededor.
const heartAt = (cx, cy, k) => `M${cx} ${cy + k * 0.9} C ${cx - k * 1.35} ${cy + k * 0.05} ${cx - k * 0.95} ${cy - k * 0.95} ${cx} ${cy - k * 0.38} C ${cx + k * 0.95} ${cy - k * 0.95} ${cx + k * 1.35} ${cy + k * 0.05} ${cx} ${cy + k * 0.9} Z`;
// El corazón-balón de la carta está en (100, 261)
const HEART_BALL = { x: 262, y: 94, scale: 2.4 };
// Corazones sueltos: [x, y, tamaño, color, opacidad]. Ninguno sobre el nombre.
const LOOSE_HEARTS = [
  [176, 108, 7, '#ff9fb5', 0.45], [214, 30, 4, '#ffd1dc', 0.5], [312, 120, 6, '#ff9fb5', 0.45],
  [150, 112, 5, '#ffd1dc', 0.35], [186, 128, 9, '#ff5a7a', 0.3], [36, 122, 6, '#ff9fb5', 0.35],
  [92, 138, 4, '#ffd1dc', 0.3], [214, 150, 5, '#ff9fb5', 0.3], [160, 22, 4, '#ffd1dc', 0.45],
];

const sanValentin = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="50%" r="90%">
      <Stop offset="0" stopColor="#c8174a" />
      <Stop offset="0.5" stopColor="#5a0820" />
      <Stop offset="1" stopColor="#1a0309" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="0.6" stopColor="#ffe3ea" />
      <Stop offset="1" stopColor="#ffb3c4" />
    </LinearGradient>,
    <RadialGradient key="glowbig" id={`${id}-glowbig`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff9fb5" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#ff9fb5" stopOpacity="0" />
    </RadialGradient>,
    ...WEEKLY_ART.sanValentin.defs(id),
  ],
  draw: (id) => {
    const { x: hx, y: hy, scale } = HEART_BALL;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Corazones sueltos */}
        {LOOSE_HEARTS.map(([x, y, k, color, o]) => <Path key={`${x}-${y}`} d={heartAt(x, y, k)} fill={color} opacity={o} />)}

        {/* Medio campo con un corazón de cal en lugar del círculo central */}
        <Path d={`M${hx} -5 L${hx} 185`} stroke="#ffffff" strokeOpacity={0.28} strokeWidth={2} />
        <Path d={heartAt(hx, hy + 2, 46)} fill="none" stroke="#ffffff" strokeOpacity={0.3} strokeWidth={2} />
        <Circle cx={hx} cy={hy} r={60} fill={`url(#${id}-glowbig)`} />

        {/* El corazón-balón con la flecha, como en la punta de la carta */}
        <G transform={`translate(${hx - 100 * scale} ${hy - 261 * scale}) scale(${scale})`}>
          {WEEKLY_ART.sanValentin.over(id)}
        </G>

        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 6 · 2027</SvgText>
        <SvgText x={16} y={74} fontFamily={GALA_FONT} fontWeight="700" fontSize={28} letterSpacing={0} fill={`url(#${id}-gold)`} stroke="#5a0820" strokeWidth={0.4}>San Valentín</SvgText>
        <SvgText x={20} y={94} fontSize={7.5} fontWeight="800" fill="#ff9fb5" letterSpacing={2.5}>♥ CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};


// --- Founders (edición especial) -----------------------------------------------
// Como la carta: negro con foil holográfico y el logo de EasyFutbol grande a la
// derecha, que respira con su halo y cruza un brillo. A la izquierda
// FOUNDERS con su sello. Brasas que suben por toda la portada.
const F_LOGO = { x: 184, y: 54, w: 132, h: 132 * (544 / 868) };
const F_LOGO_C = { x: F_LOGO.x + F_LOGO.w * 0.48, y: F_LOGO.y + F_LOGO.h * 0.55 };
const F_HOLO = ['#ff5a00', '#ff8fd0', '#8fe3ff', '#ffd56b'];
const F_EMBERS = Array.from({ length: 22 }, (_, i) => {
  const r = (k) => ((Math.sin((i + 3) * 78.233 * k) * 43758.5453) % 1 + 1) % 1;
  return [8 + r(1) * 304, r(2), 0.7 + r(3) * 1.4, (r(4) - 0.5) * 26, ['#ff8a3d', '#ffd56b', '#ff5a00', '#ffd9b8'][i % 4]];
});
const F_STRIPE = (i) => `M${i * 34 - 120} 190 L${i * 34 + 20} -10 L${i * 34 + 32} -10 L${i * 34 - 108} 190 Z`;
const F_SPARKS = [[128, 26, 0.2], [176, 46, 0.6]];

const founders = {
  defs: (id) => [
    <RadialGradient key="bg" id={`${id}-fbg`} cx="72%" cy="40%" r="85%">
      <Stop offset="0" stopColor="#3a1a08" />
      <Stop offset="0.5" stopColor="#120905" />
      <Stop offset="1" stopColor="#040302" />
    </RadialGradient>,
    <Mask key="logo" id={`${id}-flogo`} maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="180">
      <SvgImage href={LOGO_WHITE} x={F_LOGO.x} y={F_LOGO.y} width={F_LOGO.w} height={F_LOGO.h} preserveAspectRatio="xMidYMid meet" />
    </Mask>,
    <LinearGradient key="fill" id={`${id}-ffill`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ff8a3d" />
      <Stop offset="0.6" stopColor="#ff5a00" />
      <Stop offset="1" stopColor="#b33a00" />
    </LinearGradient>,
    <LinearGradient key="shine" id={`${id}-fshine`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
      <Stop offset="0.35" stopColor="#ffd9b8" stopOpacity="0.7" />
      <Stop offset="0.5" stopColor="#ffffff" stopOpacity="1" />
      <Stop offset="0.65" stopColor="#8fe3ff" stopOpacity="0.7" />
      <Stop offset="1" stopColor="#ff8fd0" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-fhalo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff5a00" stopOpacity="0.45" />
      <Stop offset="0.6" stopColor="#ff5a00" stopOpacity="0.12" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="holo" id={`${id}-fholo`} x1="0" y1="0" x2="1" y2="0">
      {F_HOLO.map((c, i) => <Stop key={c} offset={i / (F_HOLO.length - 1)} stopColor={c} />)}
    </LinearGradient>,
    <LinearGradient key="seal" id={`${id}-fseal`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#ff9a4d" />
      <Stop offset="0.55" stopColor="#ff5a00" />
      <Stop offset="1" stopColor="#a33200" />
    </LinearGradient>,
  ],
  draw: (id, clock, live) => (
    <G>
      <Rect width={320} height={180} fill={`url(#${id}-fbg)`} />
      {/* Guilloché alrededor del logo */}
      <G opacity={0.16} fill="none" stroke="#ff8a3d" strokeWidth={0.4}>
        {Array.from({ length: 24 }, (_, i) => <Circle key={i} cx={F_LOGO_C.x} cy={F_LOGO_C.y} r={10 + i * 7} />)}
      </G>
      {/* Foil holográfico en diagonal */}
      {Array.from({ length: 12 }, (_, i) => {
        const d = F_STRIPE(i);
        return clock && !live
          ? <AnimatedPath key={i} d={d} fill={F_HOLO[i % 4]} opacity={twinkle(clock, (i * 0.09) % 0.9, 0.03, 0.15, 0.3)} />
          : <Path key={i} d={d} fill={F_HOLO[i % 4]} opacity={0.07} />;
      })}
      {/* Logo: halo que respira, silueta naranja y brillo que la cruza */}
      {live ? null : clock
        ? <AnimatedCircle cx={F_LOGO_C.x} cy={F_LOGO_C.y} r={pulse(clock, 58, 76, 2)} fill={`url(#${id}-fhalo)`} />
        : <Circle cx={F_LOGO_C.x} cy={F_LOGO_C.y} r={66} fill={`url(#${id}-fhalo)`} />}
      {live ? null : <G mask={`url(#${id}-flogo)`}>
        {clock
          ? <AnimatedRect x={0} y={0} width={320} height={180} fill={`url(#${id}-ffill)`} opacity={pulse(clock, 0.55, 0.85, 2)} />
          : <Rect x={0} y={0} width={320} height={180} fill={`url(#${id}-ffill)`} opacity={0.75} />}
        <G rotation={18} origin={`${F_LOGO_C.x}, ${F_LOGO_C.y}`}>
          {clock
            ? <AnimatedRect x={cycled(clock, 0.1, [[0, 120], [0.55, 340], [1, 340]])} y={-60} width={60} height={300} fill={`url(#${id}-fshine)`} opacity={0.9} />
            : <Rect x={200} y={-60} width={60} height={300} fill={`url(#${id}-fshine)`} opacity={0.6} />}
        </G>
      </G>}
      {/* Brasas que suben */}
      {live ? null : clock ? F_EMBERS.map(([x, phase, r, drift, color], i) => (
        <AnimatedCircle key={`e${i}`} r={r} fill={color}
          cx={cycled(clock, phase, [[0, x], [1, x + drift]])}
          cy={cycled(clock, phase, [[0, 175], [1, 10]])}
          opacity={cycled(clock, phase, [[0, 0], [0.15, 0.95], [0.7, 0.6], [1, 0]])} />
      )) : F_EMBERS.slice(0, 12).map(([x, phase, r, , color], i) => (
        <Circle key={`e${i}`} cx={x} cy={170 - phase * 150} r={r} fill={color} opacity={0.5} />
      ))}
      {/* Texto: EST · 2026, FOUNDERS y edición especial */}
      <SvgText x={20} y={36} fontSize={8} fontWeight="800" fill="#ffb07a" letterSpacing={3}>EST · 2026</SvgText>
      <SvgText x={17} y={74} fontSize={30} fontWeight="900" fill="#ffffff" letterSpacing={1} stroke="#ff5a00" strokeWidth={0.6} strokeOpacity={0.6}>FOUNDERS</SvgText>
      <Rect x={20} y={82} width={140} height={1.6} fill={`url(#${id}-fholo)`} />
      <SvgText x={20} y={96} fontSize={7.5} fontWeight="800" fill="#ffb07a" letterSpacing={2.5}>EDICIÓN ESPECIAL</SvgText>
      {/* Sello de lacre junto al título */}
      <G>
        <Circle cx={110} cy={31} r={8.5} fill={`url(#${id}-fseal)`} stroke="#6b2200" strokeWidth={0.4} />
        <Circle cx={110} cy={31} r={6.2} fill="none" stroke="#ffd9b8" strokeWidth={0.45} opacity={0.75} />
        <SvgText x={110} y={34.4} textAnchor="middle" fontSize={8} fontWeight="900" fill="#ffffff">F</SvgText>
      </G>
      {live ? null : F_SPARKS.map(([x, y, phase], i) => (
        clock
          ? <AnimatedPath key={`d${i}`} d={star4(x, y, 4, 0.18)} fill={F_HOLO[i + 1]} opacity={twinkle(clock, phase, 0.2, 1, 0.3)} />
          : <Path key={`d${i}`} d={star4(x, y, 3.4, 0.18)} fill={F_HOLO[i + 1]} opacity={0.85} />
      ))}
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = founders.defs(pid);
    return (
      <>
        {/* Foil: las 12 franjas en 3 capas que se encienden por turnos */}
        <LiveTwinkleGroups u={u} clock={clock} box={[0, 0, 320, 180]} items={Array.from({ length: 12 }, (_, i) => i)} phaseOf={(i) => (i * 0.09) % 0.9 * 0.8} min={0.03} max={0.15} length={0.3}
          render={(i) => <Path key={i} d={F_STRIPE(i)} fill={F_HOLO[i % 4]} />} />
        <LiveHalo u={u} defs={defs} clock={clock} cx={F_LOGO_C.x} cy={F_LOGO_C.y} rMin={58} rMax={76} cycles={2} fill={`url(#${pid}-fhalo)`} />
        {/* El logo encima de su halo (capa del tamaño de la portada, como en la carta: la máscara va en sus coordenadas) */}
        <Piece u={u} box={[0, 0, 320, 180]} defs={defs} style={{ opacity: pulse(clock, 0.75, 1, 2) }}>
          <G mask={`url(#${pid}-flogo)`}>
            <Rect x={0} y={0} width={320} height={180} fill={`url(#${pid}-ffill)`} opacity={0.85} />
          </G>
        </Piece>
        {/* Brasas que suben */}
        {F_EMBERS.map(([x, phase, r, drift, color], i) => (
          <Piece key={`e${i}`} u={u} box={[x - r, 175 - r, r * 2, r * 2]} style={{
            opacity: cycled(clock, phase, [[0, 0], [0.15, 0.95], [0.7, 0.6], [1, 0]]),
            transform: [
              { translateX: cycled(clock, phase, [[0, 0], [1, drift * u]]) },
              { translateY: cycled(clock, phase, [[0, 0], [1, -165 * u]]) },
            ],
          }}>
            <Circle cx={x} cy={175} r={r} fill={color} />
          </Piece>
        ))}
        {F_SPARKS.map(([x, y, phase], i) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={4} k={0.18} fill={F_HOLO[i + 1]} phase={phase} min={0.2} max={1} length={0.3} />)}
      </>
    );
  },
};

// --- Semana Santa (S12) --------------------------------------------------------
// Granate y oro, como la carta: bajo un arco ojival, una fila de cirios
// encendidos sobre el altar. En movimiento: las llamas titilan, el resplandor
// late y suben chispas de luz.
const SS_CANDLES = [
  // [x, altura, fase]
  [240, 22, 0.1], [254, 31, 0.55], [268, 40, 0.3], [282, 31, 0.8], [296, 22, 0.45],
];
const SS_BASE = 134;
const SS_TALL = 1.7;
const SS_EMBERS = Array.from({ length: 10 }, (_, i) => ({ x: 232 + ((i * 17.3) % 72), phase: (i * 0.29) % 1, drift: (i % 2 ? 1 : -1) * (3 + (i % 3) * 2), r: 0.9 + (i % 3) * 0.3 }));
const SS_RAYS = Array.from({ length: 11 }, (_, i) => -150 + i * 12);

function SsCandle({ id, x, h }) {
  const top = SS_BASE - h;
  return (
    <G>
      <Path d={`M${x - 4} ${SS_BASE} L${x - 4} ${top + 1.8} Q ${x - 4} ${top} ${x - 2.2} ${top} L${x + 2.2} ${top} Q ${x + 4} ${top} ${x + 4} ${top + 1.8} L${x + 4} ${SS_BASE} Z`} fill={`url(#${id}-wax)`} />
      <Path d={`M${x + 1} ${top} L${x + 1} ${top + 6} Q ${x + 2.3} ${top + 8.2} ${x + 3.6} ${top + 6} L${x + 3.6} ${top + 1}`} fill="#fbf3df" />
      <Path d={`M${x} ${top} L${x} ${top - 2}`} stroke="#2a1a10" strokeWidth={0.8} />
    </G>
  );
}

const semanaSanta = {
  defs: (id) => [
    <LinearGradient key="sky" id={`${id}-sky`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#7a1426" />
      <Stop offset="0.55" stopColor="#3a0811" />
      <Stop offset="1" stopColor="#120205" />
    </LinearGradient>,
    <LinearGradient key="wax" id={`${id}-wax`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#d9c49a" />
      <Stop offset="0.45" stopColor="#fbf3df" />
      <Stop offset="1" stopColor="#bfa877" />
    </LinearGradient>,
    <LinearGradient key="flame" id={`${id}-flame`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ff7a1a" />
      <Stop offset="0.45" stopColor="#ffd56b" />
      <Stop offset="1" stopColor="#fff8e0" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffc861" stopOpacity="0.6" />
      <Stop offset="0.5" stopColor="#ff9a3d" stopOpacity="0.18" />
      <Stop offset="1" stopColor="#ff9a3d" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f0cf8a" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
  ],
  draw: (id, clock, live) => (
    <G>
      <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
      {/* Rayos de luz que salen de los cirios */}
      {SS_RAYS.map((a) => {
        const r = (a * Math.PI) / 180; const cx = 268; const cy = 100;
        const p = (d, da) => `${(cx + Math.cos(r + da) * d).toFixed(1)} ${(cy + Math.sin(r + da) * d).toFixed(1)}`;
        return <Path key={a} d={`M${cx} ${cy} L${p(260, -0.025)} L${p(260, 0.025)} Z`} fill="#f0cf8a" opacity={0.07} />;
      })}
      {/* Arco ojival, como la nave de una iglesia */}
      <Path d="M212 180 L212 78 Q 212 34 268 12 Q 324 34 324 78 L324 180" stroke="#f0cf8a" strokeWidth={1.1} fill="none" opacity={0.5} />
      <Path d="M219 180 L219 80 Q 219 42 268 22 Q 317 42 317 80 L317 180" stroke="#f0cf8a" strokeWidth={0.5} fill="none" opacity={0.35} />
      {/* Resplandor */}
      {live ? null : <Circle cx={268} cy={100} r={44} fill={`url(#${id}-halo)`} />}
      {/* Altar con su paño */}
      <Rect x={222} y={SS_BASE} width={98} height={46} fill="#1c0307" />
      <Path d={`M222 ${SS_BASE} L320 ${SS_BASE}`} stroke="#f0cf8a" strokeWidth={1.2} />
      <Path d={`M222 ${SS_BASE + 4} L320 ${SS_BASE + 4}`} stroke="#f0cf8a" strokeWidth={0.4} opacity={0.6} />
      {SS_CANDLES.map(([x, h]) => <SsCandle key={x} id={id} x={x} h={h} />)}
      {live ? null : SS_CANDLES.map(([x, h]) => <Path key={`f${x}`} d={flamePath(x, SS_BASE - h - 2, 0.3, SS_TALL)} fill={`url(#${id}-flame)`} />)}
      {live ? null : SS_EMBERS.map((e) => <Circle key={e.x} cx={e.x + e.drift * e.phase} cy={118 - e.phase * 80} r={e.r} fill="#ffe08a" opacity={0.8 - e.phase * 0.6} />)}
      {/* Nombre, en dorado de gala */}
      <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 12 · 2027</SvgText>
      <SvgText x={17} y={73} fontFamily={GALA_FONT} fontWeight="700" fontSize={31} letterSpacing={0.5} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>Semana Santa</SvgText>
      <SvgText x={20} y={94} fontSize={7.5} fontWeight="800" fill="#f0cf8a" letterSpacing={2.5}>★ CARTA LEGENDARIA</SvgText>
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = semanaSanta.defs(pid);
    return (
      <>
        <LiveHalo u={u} defs={defs} clock={clock} cx={268} cy={100} rMin={38} rMax={46} fill={`url(#${pid}-halo)`} />
        {SS_EMBERS.map((e, i) => (
          <Piece key={`e${i}`} u={u} box={[e.x - e.r, 118 - e.r, e.r * 2, e.r * 2]} style={{
            opacity: cycled(clock, e.phase, [[0, 0], [0.12, 0.9], [0.6, 0.55], [1, 0]]),
            transform: [
              { translateX: cycled(clock, e.phase, [[0, 0], [1, e.drift * u]]) },
              { translateY: cycled(clock, e.phase, [[0, 0], [1, -86 * u]]) },
            ],
          }}>
            <Circle cx={e.x} cy={118} r={e.r} fill="#ffe08a" />
          </Piece>
        ))}
        {SS_CANDLES.map(([x, h, ph]) => (
          <LiveFlame key={x} u={u} defs={defs} clock={clock} x={x} y={SS_BASE - h - 2} ph={ph} tall={SS_TALL} tallStep={0.14} fill={`url(#${pid}-flame)`} />
        ))}
      </>
    );
  },
};

// --- Aniversario 2 años (S19) -------------------------------------------------
// Negro, oro y el naranja de la marca: un gran "2" dorado de fondo, la tarta de
// dos pisos con sus dos velas y el balón encima, y confeti cayendo.
const AN_CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  x: 196 + ((i * 41.3) % 122),
  phase: (i * 0.383) % 1,
  w: 2.4 + (i % 3) * 0.7,
  h: 4.6 + (i % 4) * 1,
  sway: 2 + (i % 4),
  color: ['#ff5a00', '#ffffff', '#f3c94e', '#ff9a3d'][i % 4],
  rot: (i * 37) % 180,
}));
const AN_CAKE = { x: 274, base: 140 };
const AN_CANDLES = [[264, 0.2], [284, 0.65]];
const AN_CANDLE_TOP = 78;
const AN_TALL = 1.45;
const AN_SPARKS = [[214, 70, 0.1], [312, 86, 0.45], [236, 122, 0.7]];

function AnnivCoverCake({ id }) {
  const { x, base } = AN_CAKE;
  const drips = (x0, x1, y, n) => {
    const w = (x1 - x0) / n;
    let d = `M${x0} ${y}`;
    for (let i = 0; i < n; i += 1) d += ` q ${w / 2} ${i % 2 ? 6 : 4} ${w} 0`;
    return `${d} L${x1} ${y - 3} L${x0} ${y - 3} Z`;
  };
  return (
    <G>
      {/* Plato */}
      <Ellipse cx={x} cy={base + 1} rx={44} ry={4.4} fill="#d4d4d8" />
      <Ellipse cx={x} cy={base} rx={42} ry={3.4} fill="#f4f4f5" />
      {/* Piso de abajo */}
      <Rect x={x - 36} y={base - 30} width={72} height={30} rx={3} fill="#ff5a00" />
      <Path d={drips(x - 36, x + 36, base - 27, 9)} fill="#fff4e6" />
      <Rect x={x - 36} y={base - 9} width={72} height={2.6} fill="#c24400" />
      {/* Piso de arriba */}
      <Rect x={x - 24} y={base - 52} width={48} height={23} rx={3} fill="#fff4e6" />
      <Path d={drips(x - 24, x + 24, base - 49, 6)} fill="#f3c94e" />
      <Rect x={x - 24} y={base - 37} width={48} height={2.2} fill="#ff5a00" />
      {/* Velas a rayas */}
      {AN_CANDLES.map(([cx]) => (
        <G key={cx}>
          <Rect x={cx - 2} y={AN_CANDLE_TOP} width={4} height={base - 52 - AN_CANDLE_TOP} fill="#ffffff" />
          {[0, 1, 2].map((k) => <Path key={k} d={`M${cx - 2} ${AN_CANDLE_TOP + 3 + k * 4} L${cx + 2} ${AN_CANDLE_TOP + 1 + k * 4}`} stroke="#ff5a00" strokeWidth={1.2} />)}
          <Path d={`M${cx} ${AN_CANDLE_TOP} L${cx} ${AN_CANDLE_TOP - 2}`} stroke="#2a1a10" strokeWidth={0.8} />
        </G>
      ))}
    </G>
  );
}

const aniversario = {
  defs: (id) => [
    <RadialGradient key="bg" id={`${id}-bg`} cx="80%" cy="60%" r="80%">
      <Stop offset="0" stopColor="#3a1a08" />
      <Stop offset="0.5" stopColor="#140a04" />
      <Stop offset="1" stopColor="#050403" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f3c94e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    <LinearGradient key="flame" id={`${id}-flame`} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#ff7a1a" />
      <Stop offset="0.45" stopColor="#ffd56b" />
      <Stop offset="1" stopColor="#fff8e0" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ff9a3d" stopOpacity="0.5" />
      <Stop offset="0.5" stopColor="#ff5a00" stopOpacity="0.16" />
      <Stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
    </RadialGradient>,
  ],
  draw: (id, clock, live) => (
    <G>
      <Rect width={320} height={180} fill={`url(#${id}-bg)`} />
      {/* El gran 2 de fondo */}
      <SvgText x={150} y={162} fontFamily={GALA_FONT} fontWeight="700" fontSize={170} fill="#f3c94e" opacity={0.07}>2</SvgText>
      {live ? null : <Circle cx={AN_CAKE.x} cy={104} r={56} fill={`url(#${id}-halo)`} />}
      {live ? null : <FallingConfetti items={AN_CONFETTI} clock={null} top={-10} bottom={180} />}
      <AnnivCoverCake id={id} />
      {live ? null : AN_CANDLES.map(([cx]) => <Path key={cx} d={flamePath(cx, AN_CANDLE_TOP - 2, 0.3, AN_TALL)} fill={`url(#${id}-flame)`} />)}
      {live ? null : AN_SPARKS.map(([x, y]) => <Path key={x} d={star4(x, y, 3.4, 0.18)} fill="#f3c94e" opacity={0.8} />)}
      <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 19 · 2027</SvgText>
      <SvgText x={17} y={73} fontFamily={GALA_FONT} fontWeight="700" fontSize={30} letterSpacing={0.5} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>Aniversario</SvgText>
      <SvgText x={20} y={94} fontSize={7.5} fontWeight="800" fill="#ff9a3d" letterSpacing={2.5}>★ 2 AÑOS DE EASYFUTBOL</SvgText>
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = aniversario.defs(pid);
    return (
      <>
        <LiveHalo u={u} defs={defs} clock={clock} cx={AN_CAKE.x} cy={104} rMin={50} rMax={58} fill={`url(#${pid}-halo)`} />
        <LiveFallingConfetti items={AN_CONFETTI} u={u} clock={clock} top={-10} bottom={180} />
        {AN_CANDLES.map(([cx, ph]) => (
          <LiveFlame key={cx} u={u} defs={defs} clock={clock} x={cx} y={AN_CANDLE_TOP - 2} ph={ph} tall={AN_TALL} tallStep={0.12} leanScale={0.7} fill={`url(#${pid}-flame)`} />
        ))}
        {AN_SPARKS.map(([x, y, ph]) => <LiveSpark key={x} u={u} clock={clock} x={x} y={y} r={3.4} k={0.18} fill="#f3c94e" phase={ph} min={0.1} max={1} length={0.3} />)}
      </>
    );
  },
};

// --- Semana del fútbol (S21) --------------------------------------------------
// Noche de estadio: dos torres de focos barren el cielo, la grada a contraluz
// con los flashes de los móviles y el balón brillando en el centro de la luz.
const SF_TOWERS = [
  { x: 214, y: 64, side: -1, phase: 0 },
  { x: 310, y: 64, side: 1, phase: 0.5 },
];
const SF_BALL = { x: 262, y: 104, r: 14 };
const SF_BEAM_Y = 160;
const sfBeam = (t, tx) => `M${t.x - 4} ${t.y + 3} L${(tx - 24).toFixed(1)} ${SF_BEAM_Y} L${(tx + 24).toFixed(1)} ${SF_BEAM_Y} L${t.x + 4} ${t.y + 3} Z`;
const SF_STARS = (() => {
  const rnd = seeded(521);
  return Array.from({ length: 22 }, (_, i) => ({ i, cx: rnd() * 200, cy: 6 + rnd() * 110, r: 0.4 + rnd() * 0.7, base: 0.25 + rnd() * 0.45 }));
})();
const SF_FLASHES = (() => {
  const rnd = seeded(2121);
  return Array.from({ length: 16 }, (_, i) => ({ i, x: 160 + rnd() * 158, y: 132 + rnd() * 36, phase: (i * 0.37) % 0.85 }));
})();
const SF_HEADS = (() => {
  const rnd = seeded(77);
  const out = [];
  for (let row = 0; row < 4; row += 1) {
    for (let x = 150 + (row % 2) * 4; x < 324; x += 8) out.push([x + rnd() * 2, 128 + row * 10 + rnd() * 1.5]);
  }
  return out;
})();

function SfTower({ t }) {
  return (
    <G>
      <Path d={`M${t.x - 1.6} ${t.y + 4} L${t.x - 2.4} 130 L${t.x + 2.4} 130 L${t.x + 1.6} ${t.y + 4} Z`} fill="#0b1a45" stroke="#3b5aa8" strokeWidth={0.4} />
      <Rect x={t.x - 9} y={t.y - 4} width={18} height={8} rx={1.4} fill="#0b1a45" stroke="#bfdbfe" strokeWidth={0.6} />
      {[0, 1, 2, 3].map((i) => [0, 1].map((j) => <Circle key={`${i}${j}`} cx={t.x - 5.7 + i * 3.8} cy={t.y - 1.6 + j * 3.2} r={1.2} fill="#ffffff" />))}
    </G>
  );
}

const semanaFutbol = {
  defs: (id) => [
    <LinearGradient key="sky" id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#1e3a8a" />
      <Stop offset="0.6" stopColor="#0b1a45" />
      <Stop offset="1" stopColor="#030714" />
    </LinearGradient>,
    <LinearGradient key="beam" id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
      <Stop offset="1" stopColor="#bfdbfe" stopOpacity="0" />
    </LinearGradient>,
    <RadialGradient key="ball" id={`${id}-ball`} cx="40%" cy="35%" r="70%">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#c7d6ef" />
    </RadialGradient>,
    <RadialGradient key="halo" id={`${id}-halo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#fde68a" stopOpacity="0.55" />
      <Stop offset="0.5" stopColor="#bfdbfe" stopOpacity="0.18" />
      <Stop offset="1" stopColor="#bfdbfe" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#fde68a" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    <ClipPath key="ballClip" id={`${id}-ballClip`}><Circle cx={SF_BALL.x} cy={SF_BALL.y} r={SF_BALL.r} /></ClipPath>,
  ],
  draw: (id, clock, live) => (
    <G>
      <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
      {SF_STARS.map((st) => <Circle key={st.i} cx={st.cx} cy={st.cy} r={st.r} fill="#fff" opacity={st.base} />)}
      {live ? null : SF_TOWERS.map((t) => <Path key={t.x} d={sfBeam(t, SF_BALL.x + t.side * 14)} fill={`url(#${id}-beam)`} opacity={0.55} />)}
      {/* Grada a contraluz */}
      <Path d="M140 180 L140 132 Q 230 112 330 118 L330 180 Z" fill="#081233" />
      {SF_HEADS.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.4} fill="#0f1e4d" />)}
      <Path d="M140 132 Q 230 112 330 118" stroke="#3b5aa8" strokeWidth={0.6} fill="none" opacity={0.7} />
      {live ? null : SF_FLASHES.map((f) => <Path key={f.i} d={star4(f.x, f.y, 1.8)} fill="#ffffff" opacity={0.6} />)}
      {SF_TOWERS.map((t) => <SfTower key={t.x} t={t} />)}
      {live ? null : <Circle cx={SF_BALL.x} cy={SF_BALL.y} r={30} fill={`url(#${id}-halo)`} />}
      {live ? null : <FootballBall cx={SF_BALL.x} cy={SF_BALL.y} r={SF_BALL.r} id={id} />}
      <SvgText x={20} y={36} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 21 · 2027</SvgText>
      <SvgText x={17} y={61} fontFamily={GALA_FONT} fontWeight="700" fontSize={26} letterSpacing={0.5} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>Semana del</SvgText>
      <SvgText x={17} y={85} fontFamily={GALA_FONT} fontWeight="700" fontSize={26} letterSpacing={0.5} fill={`url(#${id}-gold)`} stroke="#6b4b0f" strokeWidth={0.5}>fútbol</SvgText>
      <SvgText x={20} y={99} fontSize={7.5} fontWeight="800" fill="#fde68a" letterSpacing={2.5}>★ CARTA LEGENDARIA</SvgText>
    </G>
  ),
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = semanaFutbol.defs(pid);
    return (
      <>
        {/* Focos: el haz gira desde la torre de un lado a otro */}
        {SF_TOWERS.map((t) => {
          const a = SF_BALL.x + t.side * 34; const z = SF_BALL.x - t.side * 6; const m = (a + z) / 2;
          const L = SF_BEAM_Y - (t.y + 3);
          const deg = (tx) => `${((-Math.atan((tx - m) / L) * 180) / Math.PI).toFixed(2)}deg`;
          const x0 = Math.min(t.x - 4, m - 24) - 1; const x1 = Math.max(t.x + 4, m + 24) + 1;
          return (
            <Piece key={`b${t.x}`} u={u} box={[x0, t.y, x1 - x0, SF_BEAM_Y + 1 - t.y]} defs={defs} origin={[t.x, t.y + 3]} style={{
              opacity: 0.55,
              transform: [{ rotate: clock.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (t.phase ? [z, a, z, a, z] : [a, z, a, z, a]).map(deg) }) }],
            }}>
              <Path d={sfBeam(t, m)} fill={`url(#${pid}-beam)`} />
            </Piece>
          );
        })}
        {SF_TOWERS.map((t) => <Piece key={`t${t.x}`} u={u} box={[t.x - 10, t.y - 5, 20, 10]}><SfTower t={{ ...t }} /></Piece>)}
        <LiveTwinkleGroups u={u} clock={clock} box={[150, 125, 170, 50]} items={SF_FLASHES} phaseOf={(f) => f.phase} min={0} max={1} length={0.14}
          render={(f) => <Path key={f.i} d={star4(f.x, f.y, 2.2)} fill="#ffffff" />} />
        <LiveHalo u={u} defs={defs} clock={clock} cx={SF_BALL.x} cy={SF_BALL.y} rMin={26} rMax={32} fill={`url(#${pid}-halo)`} />
        <Piece u={u} box={[SF_BALL.x - SF_BALL.r - 1, SF_BALL.y - SF_BALL.r - 1, SF_BALL.r * 2 + 2, SF_BALL.r * 2 + 2]} defs={defs} origin={[SF_BALL.x, SF_BALL.y]} style={{
          transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        }}>
          <FootballBall cx={SF_BALL.x} cy={SF_BALL.y} r={SF_BALL.r} id={pid} />
        </Piece>
      </>
    );
  },
};

// --- 8M · Fútbol para todas (S10) ---------------------------------------------
// Violeta del 8M: el lazo grande junto al nombre y, a la derecha, la jugadora
// de la carta (con su coleta) conduciendo el balón, en grande. Pétalos sueltos.
const OCHO_PLAYER = { x: 266, y: 104, scale: 2.8 }; // la escena de la carta está en (100, 262)
const OCHO_RIBBON = { x: 196, y: 70, scale: 1.7 }; // el lazo de la carta está en (100, 34)
const OCHO_PETALS = [
  [150, 116, 4, 30], [178, 22, 3.2, -20], [304, 140, 3.6, 60], [40, 124, 3.4, 10], [96, 136, 2.8, -40],
  [214, 136, 3, 80], [132, 20, 2.6, 45], [236, 150, 2.6, -15], [8, 104, 2.4, 70],
];
const petalAt = (x, y, k, rot) => {
  const a = (rot * Math.PI) / 180; const dx = Math.cos(a) * k; const dy = Math.sin(a) * k;
  return `M${x - dx} ${y - dy} Q ${x - dy * 0.6} ${y + dx * 0.6} ${x + dx} ${y + dy} Q ${x + dy * 0.6} ${y - dx * 0.6} ${x - dx} ${y - dy} Z`;
};

const ochoM = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="55%" r="90%">
      <Stop offset="0" stopColor="#7c3aed" />
      <Stop offset="0.5" stopColor="#33106b" />
      <Stop offset="1" stopColor="#0f0420" />
    </RadialGradient>,
    <LinearGradient key="lilac" id={`${id}-lilac`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="0.6" stopColor="#ead9ff" />
      <Stop offset="1" stopColor="#c4a1ff" />
    </LinearGradient>,
    <RadialGradient key="spot" id={`${id}-spot`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#c4a1ff" stopOpacity="0.4" />
      <Stop offset="1" stopColor="#c4a1ff" stopOpacity="0" />
    </RadialGradient>,
    ...WEEKLY_ART.ochoM.defs(id),
  ],
  draw: (id) => {
    const p = OCHO_PLAYER; const r = OCHO_RIBBON;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {OCHO_PETALS.map(([x, y, k, rot]) => <Path key={`${x}-${y}`} d={petalAt(x, y, k, rot)} fill={x % 2 ? '#d4b8ff' : '#ffffff'} opacity={0.5} />)}
        <Circle cx={p.x} cy={p.y + 6} r={62} fill={`url(#${id}-spot)`} />
        {/* El lazo del 8M */}
        <G transform={`translate(${r.x - 100 * r.scale} ${r.y - 34 * r.scale}) scale(${r.scale})`}>
          {WEEKLY_ART.ochoM.back(id)}
        </G>
        {/* La jugadora conduciendo el balón, como en la punta de la carta */}
        <G transform={`translate(${p.x - 100 * p.scale} ${p.y - 262 * p.scale}) scale(${p.scale})`}>
          {WEEKLY_ART.ochoM.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={36} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 10 · 2027</SvgText>
        <SvgText x={17} y={62} fontFamily={GALA_FONT} fontWeight="700" fontSize={27} letterSpacing={0.5} fill={`url(#${id}-lilac)`}>Fútbol</SvgText>
        <SvgText x={17} y={87} fontFamily={GALA_FONT} fontWeight="700" fontSize={27} letterSpacing={0.5} fill={`url(#${id}-lilac)`}>para todas</SvgText>
        <SvgText x={20} y={100} fontSize={7.5} fontWeight="800" fill="#d4b8ff" letterSpacing={2.5}>8M · CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};

// --- Día del Padre (S11) ------------------------------------------------------
// Cuero antiguo, como la carta: un campo de tierra al atardecer y, a la
// derecha, padre e hijo de la mano con el balón a los pies del pequeño (la
// escena de la punta de la carta, en grande).
const PADRE_SCENE = { x: 262, y: 100, scale: 2.9 }; // la escena de la carta está en (100, 260)
const PADRE_SPARKS = [[208, 46, 2.6], [318, 92, 2.2], [176, 120, 2], [150, 26, 1.8]];

const diaPadre = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="55%" r="90%">
      <Stop offset="0" stopColor="#c08a4a" />
      <Stop offset="0.45" stopColor="#4a2810" />
      <Stop offset="1" stopColor="#160b04" />
    </RadialGradient>,
    <LinearGradient key="cream" id={`${id}-cream`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff7e6" />
      <Stop offset="0.6" stopColor="#fde7c3" />
      <Stop offset="1" stopColor="#e0b77a" />
    </LinearGradient>,
    <RadialGradient key="sun" id={`${id}-sun`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd8a0" stopOpacity="0.5" />
      <Stop offset="1" stopColor="#ffd8a0" stopOpacity="0" />
    </RadialGradient>,
    ...WEEKLY_ART.diaPadre.defs(id),
  ],
  draw: (id) => {
    const p = PADRE_SCENE;
    const ground = p.y + 12 * p.scale; // donde pisan
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Sol bajo detrás de ellos y el campo de tierra */}
        <Circle cx={p.x} cy={ground - 34} r={70} fill={`url(#${id}-sun)`} />
        <Circle cx={p.x} cy={ground - 6} r={30} fill="#ffd8a0" opacity={0.16} />
        <Path d={`M150 ${ground + 1} Q 240 ${ground - 5} 330 ${ground + 1} L330 190 L150 190 Z`} fill="#2a1608" opacity={0.85} />
        <Path d={`M150 ${ground + 1} Q 240 ${ground - 5} 330 ${ground + 1}`} stroke="#f5d3a1" strokeWidth={0.8} fill="none" opacity={0.45} />
        {PADRE_SPARKS.map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#fde7c3" opacity={0.7} />)}
        {/* Padre e hijo, como en la punta de la carta */}
        <G transform={`translate(${p.x - 100 * p.scale} ${p.y - 260 * p.scale}) scale(${p.scale})`}>
          {WEEKLY_ART.diaPadre.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 11 · 2027</SvgText>
        <SvgText x={16} y={74} fontFamily={GALA_FONT} fontWeight="700" fontSize={28} letterSpacing={0.5} fill={`url(#${id}-cream)`}>Día del Padre</SvgText>
        <SvgText x={20} y={95} fontSize={7.5} fontWeight="800" fill="#f5d3a1" letterSpacing={2.5}>♥ CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};

// --- Día del Deporte (S14) ----------------------------------------------------
// Grafito con las tres franjas de color de la carta cruzando en diagonal y, a
// la derecha, la medalla de oro con el balón en relieve colgada de su cinta
// tricolor, en grande.
const DEPORTE_MEDAL = { x: 266, y: 104, scale: 3.3 }; // la medalla de la carta está en (100, 262)
const DEPORTE_BAND = (k) => `M${150 + k * 22} 190 L${300 + k * 22} -10 L${314 + k * 22} -10 L${164 + k * 22} 190 Z`;

const diaDeporte = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="50%" r="90%">
      <Stop offset="0" stopColor="#5b616e" />
      <Stop offset="0.5" stopColor="#1f232b" />
      <Stop offset="1" stopColor="#08090c" />
    </RadialGradient>,
    <LinearGradient key="silver" id={`${id}-silver`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="0.6" stopColor="#e3e6ea" />
      <Stop offset="1" stopColor="#9aa1aa" />
    </LinearGradient>,
    ...WEEKLY_ART.diaDeporte.defs(id),
  ],
  draw: (id) => {
    const m = DEPORTE_MEDAL;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Las tres franjas de color, en diagonal por detrás de la medalla */}
        {RIBBON_COLORS.map((c, k) => <Path key={c} d={DEPORTE_BAND(k)} fill={c} opacity={0.22} />)}
        {/* Pista de atletismo: dos calles curvas abajo a la izquierda */}
        {[0, 1, 2].map((k) => <Path key={k} d={`M-10 ${150 + k * 9} Q 80 ${118 + k * 9} 170 ${136 + k * 9}`} stroke="#ffffff" strokeWidth={0.8} fill="none" opacity={0.14} />)}
        <G transform={`translate(${m.x - 100 * m.scale} ${m.y - 262 * m.scale}) scale(${m.scale})`}>
          {WEEKLY_ART.diaDeporte.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 14 · 2027</SvgText>
        <SvgText x={16} y={73} fontFamily={GALA_FONT} fontWeight="700" fontSize={26} letterSpacing={0.5} fill={`url(#${id}-silver)`}>Día del Deporte</SvgText>
        <SvgText x={20} y={94} fontSize={7.5} fontWeight="800" fill="#ffd23f" letterSpacing={2.5}>★ CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};

// --- Villalar · Día de Castilla y León (S16, Valladolid) ---------------------
// Morado comunero con franjas suaves, campos de Castilla al atardecer y, a la
// derecha, el castillo dorado de la carta, en grande.
const VILLALAR_CASTLE = { x: 264, y: 106, scale: 2.6 }; // el castillo de la carta está en (100, 261)
const VILLALAR_STARS = [[196, 40, 2.2], [150, 24, 1.6], [312, 96, 1.8], [182, 112, 1.6]];

const villalar = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="60%" r="90%">
      <Stop offset="0" stopColor="#a64fc0" />
      <Stop offset="0.45" stopColor="#4a1454" />
      <Stop offset="1" stopColor="#100413" />
    </RadialGradient>,
    <LinearGradient key="goldt" id={`${id}-goldt`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.5" stopColor="#f2c14e" />
      <Stop offset="1" stopColor="#a8791a" />
    </LinearGradient>,
    ...WEEKLY_ART.villalar.defs(id),
  ],
  draw: (id) => {
    const c = VILLALAR_CASTLE;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Franjas del pendón, muy suaves */}
        {[0, 1, 2, 3].map((k) => <Path key={k} d={`M${-40 + k * 46} 190 L${120 + k * 46} -10 L${140 + k * 46} -10 L${-20 + k * 46} 190 Z`} fill="#e3a6f5" opacity={0.05} />)}
        {/* Campos de Castilla */}
        <Path d="M150 146 Q 220 124 330 132 L330 190 L150 190 Z" fill="#2a0a30" />
        <Path d="M-10 150 Q 80 128 190 142 L190 190 L-10 190 Z" fill="#1c0620" />
        <Path d="M150 146 Q 220 124 330 132" stroke="#f2c14e" strokeWidth={0.7} fill="none" opacity={0.4} />
        {VILLALAR_STARS.map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#ffe8a3" opacity={0.75} />)}
        <G transform={`translate(${c.x - 100 * c.scale} ${c.y - 261 * c.scale}) scale(${c.scale})`}>
          {WEEKLY_ART.villalar.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 16 · 2027</SvgText>
        <SvgText x={16} y={76} fontFamily={GALA_FONT} fontWeight="700" fontSize={36} letterSpacing={0.5} fill={`url(#${id}-goldt)`} stroke="#4a1454" strokeWidth={0.4}>Villalar</SvgText>
        <SvgText x={20} y={95} fontSize={7.5} fontWeight="800" fill="#e3a6f5" letterSpacing={2.5}>★ CASTILLA Y LEÓN</SvgText>
      </G>
    );
  },
};

// --- Día del Libro (S16, Asturias) --------------------------------------------
// Azul tinta con filetes dorados de encuadernación y, a la derecha, el libro
// abierto de la carta, cuyas páginas son un campo de fútbol, en grande. Hojas
// sueltas que vuelan.
const LIBRO_BOOK = { x: 262, y: 104, scale: 2.4 }; // el libro de la carta está en (100, 265)
// Hojas sueltas: [x, y, giro]
const LIBRO_PAGES = [[226, 40, -16], [314, 140, 14]];
const LIBRO_STARS = [[222, 74, 2], [308, 70, 1.8], [140, 110, 1.6]];

const diaLibro = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="55%" r="90%">
      <Stop offset="0" stopColor="#2d4a8a" />
      <Stop offset="0.5" stopColor="#0f1833" />
      <Stop offset="1" stopColor="#050914" />
    </RadialGradient>,
    <LinearGradient key="goldt" id={`${id}-goldt`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff7e0" />
      <Stop offset="0.5" stopColor="#f0d9a8" />
      <Stop offset="1" stopColor="#c9a25a" />
    </LinearGradient>,
    ...WEEKLY_ART.diaLibro.defs(id),
  ],
  draw: (id) => {
    const b = LIBRO_BOOK;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {/* Filete dorado de encuadernación, en el borde de la luz */}
        <Circle cx={LIBRO_BOOK.x} cy={LIBRO_BOOK.y} r={64} fill="none" stroke="#c9a25a" strokeWidth={0.8} opacity={0.35} />
        <Circle cx={LIBRO_BOOK.x} cy={LIBRO_BOOK.y} r={68} fill="none" stroke="#c9a25a" strokeWidth={0.4} opacity={0.25} />
        {/* Hojas sueltas */}
        {LIBRO_PAGES.map(([x, y, rot]) => (
          <G key={x} rotation={rot} origin={`${x}, ${y}`} opacity={0.85}>
            <Path d={`M${x - 7} ${y - 5} L${x + 7} ${y - 5} L${x + 7} ${y + 5} L${x - 7} ${y + 5} Z`} fill="#f5ecd6" />
            {[-2.4, 0, 2.4].map((dy) => <Path key={dy} d={`M${x - 5} ${y + dy} L${x + 5} ${y + dy}`} stroke="#8a7350" strokeWidth={0.5} />)}
          </G>
        ))}
        {LIBRO_STARS.map(([x, y, r]) => <Path key={x} d={star4(x, y, r)} fill="#f0d9a8" opacity={0.75} />)}
        <G transform={`translate(${b.x - 100 * b.scale} ${b.y - 265 * b.scale}) scale(${b.scale})`}>
          {WEEKLY_ART.diaLibro.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 16 · 2027</SvgText>
        <SvgText x={16} y={74} fontFamily={GALA_FONT} fontWeight="700" fontSize={29} letterSpacing={0.5} fill={`url(#${id}-goldt)`}>Día del Libro</SvgText>
        <SvgText x={20} y={95} fontSize={7.5} fontWeight="800" fill="#f0d9a8" letterSpacing={2.5}>★ CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};

// --- Día de la Madre (S17) ----------------------------------------------------
// Rosa, como la carta: pétalos sueltos, una fila de tulipanes en el suelo y, a
// la derecha, la madre y su hijo, que le regala un tulipán (la escena de la
// punta de la carta, en grande).
const MADRE_SCENE = { x: 262, y: 100, scale: 2.9 }; // la escena de la carta está en (100, 260)
const MADRE_PETALS = [[150, 118, 4, 30], [196, 36, 3.2, -20], [140, 24, 2.8, 50], [40, 128, 3.4, 10], [92, 140, 2.8, -40], [208, 70, 2.6, 70]];
// Tulipanes al pie: [x, alto, color]
const MADRE_TULIPS = [[208, 12, '#ffffff'], [220, 8, '#ffc2de'], [316, 11, '#ffffff']];
const tulipAt = (x, g, h, color) => (
  <G key={x}>
    <Path d={`M${x} ${g} L${x} ${g - h}`} stroke="#4fae3c" strokeWidth={1} />
    <Path d={`M${x} ${g - h * 0.4} C ${x + 3} ${g - h * 0.5} ${x + 4} ${g - h * 0.8} ${x + 3.4} ${g - h} C ${x + 1.8} ${g - h * 0.8} ${x + 0.6} ${g - h * 0.6} ${x} ${g - h * 0.4} Z`} fill="#4fae3c" />
    <Path d={`M${x - 3} ${g - h - 0.5} C ${x - 3.4} ${g - h - 6} ${x - 2} ${g - h - 6.6} ${x - 1.7} ${g - h - 6.8} L ${x} ${g - h - 4} L ${x + 1.7} ${g - h - 6.8} C ${x + 2} ${g - h - 6.6} ${x + 3.4} ${g - h - 6} ${x + 3} ${g - h - 0.5} C ${x + 1.6} ${g - h + 1} ${x - 1.6} ${g - h + 1} ${x - 3} ${g - h - 0.5} Z`} fill={color} stroke="#c2185b" strokeWidth={0.4} />
  </G>
);

const diaMadre = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="55%" r="90%">
      <Stop offset="0" stopColor="#e05a9a" />
      <Stop offset="0.45" stopColor="#5e1739" />
      <Stop offset="1" stopColor="#1c0611" />
    </RadialGradient>,
    <LinearGradient key="rose" id={`${id}-rose`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="0.6" stopColor="#ffe0ef" />
      <Stop offset="1" stopColor="#ffb3d6" />
    </LinearGradient>,
    ...WEEKLY_ART.diaMadre.defs(id),
  ],
  draw: (id) => {
    const p = MADRE_SCENE;
    const ground = p.y + 12 * p.scale;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {MADRE_PETALS.map(([x, y, k, rot]) => <Path key={`${x}-${y}`} d={petalAt(x, y, k, rot)} fill={x % 2 ? '#ffc2de' : '#ffffff'} opacity={0.5} />)}
        <Path d={`M150 ${ground + 1} Q 240 ${ground - 5} 330 ${ground + 1} L330 190 L150 190 Z`} fill="#3a0d22" opacity={0.85} />
        {MADRE_TULIPS.map(([x, h, c]) => tulipAt(x, ground - 1, h, c))}
        <G transform={`translate(${p.x - 100 * p.scale} ${p.y - 260 * p.scale}) scale(${p.scale})`}>
          {WEEKLY_ART.diaMadre.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={40} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 17 · 2027</SvgText>
        <SvgText x={16} y={73} fontFamily={GALA_FONT} fontWeight="700" fontSize={26} letterSpacing={0.5} fill={`url(#${id}-rose)`}>Día de la Madre</SvgText>
        <SvgText x={20} y={94} fontSize={7.5} fontWeight="800" fill="#ffb3d6" letterSpacing={2.5}>♥ CARTA DE EVENTO</SvgText>
      </G>
    );
  },
};

// --- San Pedro Regalado (S20 Valladolid) ---------------------------------------
// Granate de fiestas: fuegos artificiales apagados en el cielo, una línea de
// tejados al fondo y, a la derecha, la torre dorada del campanario bajo sus dos
// palmeras de fuego (la escena de la punta de la carta, en grande).
const SPR_SCENE = { x: 262, y: 100, scale: 2.6 }; // la escena de la carta está en (100, 260)
const SPR_FIREWORKS = [[192, 62, 11, '#f7d58a'], [206, 118, 9, '#ff9a3d'], [300, 34, 8, '#f7d58a']];
// Tejados: [x, ancho, alto]
const SPR_ROOFS = [[214, 14, 12], [228, 12, 18], [284, 12, 14], [298, 16, 21], [314, 14, 12]];

const sanPedroRegalado = {
  defs: (id) => [
    <RadialGradient key="sky" id={`${id}-sky`} cx="80%" cy="55%" r="90%">
      <Stop offset="0" stopColor="#a3203d" />
      <Stop offset="0.45" stopColor="#4a0a19" />
      <Stop offset="1" stopColor="#140308" />
    </RadialGradient>,
    <LinearGradient key="title" id={`${id}-title`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff3cc" />
      <Stop offset="0.55" stopColor="#f7d58a" />
      <Stop offset="1" stopColor="#d9a23a" />
    </LinearGradient>,
    ...WEEKLY_ART.sanPedroRegalado.defs(id),
  ],
  draw: (id) => {
    const p = SPR_SCENE;
    const ground = p.y + 14 * p.scale;
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-sky)`} />
        {SPR_FIREWORKS.map(([x, y, r, c]) => <Firework key={`${x}-${y}`} x={x} y={y} r={r} phase={0} color={c} clock={null} />)}
        {SPR_ROOFS.map(([x, w, h]) => <Path key={x} d={`M${x} ${ground} L${x} ${ground - h} L${x + w / 2} ${ground - h - 5} L${x + w} ${ground - h} L${x + w} ${ground} Z`} fill="#2a0610" opacity={0.9} />)}
        <Rect x={140} y={ground} width={190} height={40} fill="#1c040b" />
        <G transform={`translate(${p.x - 100 * p.scale} ${p.y - 260 * p.scale}) scale(${p.scale})`}>
          {WEEKLY_ART.sanPedroRegalado.over(id)}
        </G>
        {/* Nombre */}
        <SvgText x={20} y={38} fontSize={9} fontWeight="800" fill="#fff" letterSpacing={3.5}>SEMANA 20 · 2027</SvgText>
        <SvgText x={17} y={64} fontFamily={GALA_FONT} fontWeight="700" fontSize={27} letterSpacing={0.5} fill={`url(#${id}-title)`}>San Pedro</SvgText>
        <SvgText x={17} y={88} fontFamily={GALA_FONT} fontWeight="700" fontSize={27} letterSpacing={0.5} fill={`url(#${id}-title)`}>Regalado</SvgText>
        <SvgText x={20} y={100} fontSize={7.5} fontWeight="800" fill="#f7d58a" letterSpacing={2.5}>★ FIESTAS DE VALLADOLID</SvgText>
      </G>
    );
  },
};

// --- Hall of Fame (edición firmada) ------------------------------------------
// Negro y oro, como la carta. Es un galardón y es personal: a la izquierda el
// trofeo dorado sobre su peana con el número; al lado "Hall of Fame" y una
// placa grabada con aquello en lo que tiene el récord de EasyFutbol; a la
// derecha su firma en oro sobre la línea de firmar. Sin datos (miniatura sin
// cargar) la placa dice "Edición firmada" y a la derecha va el laurel con la
// corona. En movimiento: el resplandor del trofeo respira y los destellos de
// oro se encienden uno a uno, crecen, giran y flotan.
const HOFC = { cx: 266, cy: 84, r: 29 }; // laurel de la derecha (sin firma)
const HOFC_CUP = { cx: 40, top: 31 }; // trofeo (copa de y 31 a la peana en y 88)
const HOFC_GLOW = { cx: 40, cy: 54 };
const HOFC_RAYS = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2; const b = a + 0.05;
  const { cx, cy } = HOFC_GLOW;
  return `M${cx} ${cy} L${(cx + 380 * Math.cos(a)).toFixed(1)} ${(cy + 380 * Math.sin(a)).toFixed(1)} L${(cx + 380 * Math.cos(b)).toFixed(1)} ${(cy + 380 * Math.sin(b)).toFixed(1)} Z`;
});
// Hojas de una corona de laurel: rama derecha y su reflejo exacto
const hofcLeaves = ({ cx, cy, r }, n, size0) => {
  const right = [];
  for (let i = 0; i < n; i += 1) {
    const a = Math.PI / 2 - (0.5 + i * (2.3 / n));
    const x = cx + r * Math.cos(a); const y = cy + r * Math.sin(a);
    const tangent = (a * 180) / Math.PI - 90;
    const size = size0 * (1 - i * 0.05);
    right.push([x, y, size, tangent + 28]);
    right.push([x, y, size * 0.9, tangent - 32]);
  }
  return [...right, ...right.map(([x, y, size, rot]) => [2 * cx - x, y, size, -rot])];
};
const HOFC_LEAVES = hofcLeaves(HOFC, 10, 6);
// Ramitas de laurel a los lados de la copa
const HOFC_CUP_LEAVES = hofcLeaves({ cx: HOFC_CUP.cx, cy: HOFC_CUP.top + 18, r: 22 }, 5, 4);
const HOFC_VEINS = [
  'M-10 128 C 30 112 60 140 104 124 S 170 100 214 118',
  'M90 -6 C 110 10 130 2 150 14',
  'M150 190 C 168 160 196 170 206 146',
  'M300 -6 C 292 20 318 30 312 54',
];
// Polvo de oro: [x, y, radio, grupo]. Nunca encima de la firma, del título
// ni de la placa: tapaba trazos y alguna letra se leía mal.
const HOFC_CLEAR = [[214, 50, 106, 60], [70, 24, 148, 76]]; // [x, y, ancho, alto]
const HOFC_DUST = Array.from({ length: 30 }, (_, i) => {
  const r = (k) => ((Math.sin((i + 5) * 91.17 * k) * 43758.5453) % 1 + 1) % 1;
  return [10 + r(1) * 300, 12 + r(2) * 150, 1.6 + r(3) * 2.6, i % 3];
}).filter(([x, y, rad]) => {
  const m = rad * 1.4 + 3; // crecen y flotan al moverse: margen
  return !HOFC_CLEAR.some(([bx, by, bw, bh]) => x + m > bx && x - m < bx + bw && y + m > by && y - m < by + bh);
});
const hofcCrown = (cx, cy, w) => {
  const top = cy - w * 0.8; const base = cy + w * 0.45;
  return `M${cx - w} ${base} L${cx - w * 1.1} ${top + w * 0.2} L${cx - w * 0.5} ${cy - w * 0.1} L${cx} ${top - w * 0.2} L${cx + w * 0.5} ${cy - w * 0.1} L${cx + w * 1.1} ${top + w * 0.2} L${cx + w} ${base} Z`;
};
// Lo que va grabado en la placa por cada récord
const HOFC_RECORD_LABELS = {
  matches: 'partidos', goals: 'goles', assists: 'asistencias', mvps: 'MVP', saves: 'paradas',
  week_streak: 'semanas seguidas', goals_match: 'goles en un partido', saves_match: 'paradas en un partido', win_streak: 'victorias seguidas',
};
// Placa grabada: dónde va y cuántas letras caben por línea (Didot cursiva 7)
const HOFC_PLATE = { x: 74, y: 63, w: 140, h: 33, maxChars: 38, lines: 2 };
/** Reparte "partidos · goles · …" en 2 líneas; lo que no cabe sale como "y N más". */
function hofcInscription(records) {
  const words = records.map((r) => HOFC_RECORD_LABELS[r.key]).filter(Boolean);
  const lines = [];
  let i = 0;
  while (i < words.length && lines.length < HOFC_PLATE.lines) {
    let line = words[i]; i += 1;
    while (i < words.length && (`${line} · ${words[i]}`).length <= HOFC_PLATE.maxChars) { line = `${line} · ${words[i]}`; i += 1; }
    lines.push(line);
  }
  if (i < words.length) lines[lines.length - 1] += ` y ${words.length - i} más`;
  return lines;
}
/**
 * Encabezado de la placa: si todos sus récords son de una sede (Asturias o
 * Valladolid, no de todo EasyFutbol), se dice de dónde son.
 */
function hofcPlateTitle(records) {
  const places = [...new Set(records.map((r) => r.place || null))];
  return places.length === 1 && places[0] ? `RÉCORD DE ${String(places[0]).toUpperCase()} EN` : 'RÉCORD DE EASYFUTBOL EN';
}
const hofcData = (extras) => {
  const hof = extras?.hof || null;
  return {
    no: hof?.no || null,
    year: hof?.season || null, // las de 2026 no lo llevan
    records: Array.isArray(hof?.records) ? hof.records : [],
    signature: hof?.signature || hof?.signature_url || null,
    // Sin firma todavía: su nombre en letra manuscrita en la línea de firmar
    name: hof ? (extras?.name || null) : null,
  };
};
// Hueco de la firma (debajo de la etiqueta de racha) y la línea de firmar
const HOFC_SIGN = { x: 222, y: 56, w: 94, h: 34, lineY: 93 };
// La letra manuscrita del nombre en la carta Hall of Fame (WeeklyCard)
const SCRIPT_FONT = Platform.select({ ios: 'Savoye LET', default: 'cursive' });

/** Trofeo: copa con asas sobre un pie y una peana con el número grabado. */
function HofcTrophy({ id, no }) {
  const { cx, top } = HOFC_CUP;
  const gold = `url(#${id}-hgold)`;
  const ink = '#5c430c';
  const bowl = `M${cx - 15} ${top} L${cx + 15} ${top} C ${cx + 15} ${top + 20} ${cx + 9} ${top + 30} ${cx} ${top + 32} C ${cx - 9} ${top + 30} ${cx - 15} ${top + 20} ${cx - 15} ${top} Z`;
  const handle = (side) => `M${cx + side * 14.5} ${top + 4} C ${cx + side * 25} ${top + 3} ${cx + side * 25} ${top + 19} ${cx + side * 9} ${top + 23}`;
  return (
    <G>
      {HOFC_CUP_LEAVES.map(([x, y, sz, rot], i) => (
        <Ellipse key={i} cx={x} cy={y - sz * 0.5} rx={sz * 0.36} ry={sz} fill={gold} stroke={ink} strokeWidth={0.2} opacity={0.85}
          rotation={rot} origin={`${x}, ${y}`} />
      ))}
      {[-1, 1].map((side) => <Path key={side} d={handle(side)} fill="none" stroke={gold} strokeWidth={2.4} strokeLinecap="round" />)}
      <Path d={bowl} fill={gold} stroke={ink} strokeWidth={0.5} />
      <Rect x={cx - 15.5} y={top - 1.6} width={31} height={2.6} rx={1} fill={gold} stroke={ink} strokeWidth={0.4} />
      {/* Brillo de la copa y la corona grabada */}
      <Path d={`M${cx - 10} ${top + 3} C ${cx - 10} ${top + 14} ${cx - 7} ${top + 22} ${cx - 3} ${top + 26}`} fill="none" stroke="#fffbe6" strokeWidth={1.2} opacity={0.55} strokeLinecap="round" />
      <Path d={hofcCrown(cx, top + 12, 5)} fill="none" stroke={ink} strokeWidth={0.7} />
      {/* Pie */}
      <Rect x={cx - 2.4} y={top + 31} width={4.8} height={8} fill={gold} stroke={ink} strokeWidth={0.4} />
      <Ellipse cx={cx} cy={top + 35} rx={4.6} ry={1.6} fill={gold} stroke={ink} strokeWidth={0.4} />
      <Path d={`M${cx - 10} ${top + 44} L${cx - 6} ${top + 39} L${cx + 6} ${top + 39} L${cx + 10} ${top + 44} Z`} fill={gold} stroke={ink} strokeWidth={0.4} />
      {/* Peana con el número */}
      <Rect x={cx - 17} y={top + 44} width={34} height={13} rx={1} fill="#16100a" stroke={gold} strokeWidth={0.9} />
      <Rect x={cx - 12} y={top + 47} width={24} height={7} rx={0.6} fill={gold} />
      <SvgText x={cx} y={top + 52.6} textAnchor="middle" fontSize={5} fontWeight="900" letterSpacing={0.6} fill="#3a2a08">{no ? `Nº ${no}` : 'HOF'}</SvgText>
    </G>
  );
}

const hallOfFameCover = {
  defs: (id) => [
    <RadialGradient key="bg" id={`${id}-hbg`} cx="14%" cy="30%" r="95%">
      <Stop offset="0" stopColor="#3d2f10" />
      <Stop offset="0.45" stopColor="#140f06" />
      <Stop offset="1" stopColor="#030201" />
    </RadialGradient>,
    <LinearGradient key="gold" id={`${id}-hgold`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.45" stopColor="#e6b94a" />
      <Stop offset="0.7" stopColor="#ffe08a" />
      <Stop offset="1" stopColor="#9c7418" />
    </LinearGradient>,
    <LinearGradient key="title" id={`${id}-htitle`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#fff4bf" />
      <Stop offset="0.55" stopColor="#f5d27a" />
      <Stop offset="1" stopColor="#c8952c" />
    </LinearGradient>,
    <RadialGradient key="halo" id={`${id}-hhalo`} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#ffd56b" stopOpacity="0.42" />
      <Stop offset="0.55" stopColor="#d4a52c" stopOpacity="0.12" />
      <Stop offset="1" stopColor="#d4a52c" stopOpacity="0" />
    </RadialGradient>,
    <LinearGradient key="line" id={`${id}-hline`} x1="0" y1="0" x2="1" y2="0">
      <Stop offset="0" stopColor="#f5d27a" stopOpacity="0" />
      <Stop offset="0.2" stopColor="#f5d27a" stopOpacity="0.9" />
      <Stop offset="1" stopColor="#f5d27a" stopOpacity="0.15" />
    </LinearGradient>,
    <LinearGradient key="plate" id={`${id}-hplate`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#2a2010" />
      <Stop offset="1" stopColor="#100c05" />
    </LinearGradient>,
  ],
  draw: (id, clock, live, extras) => {
    const { cx, cy } = HOFC;
    const P = HOFC_PLATE;
    const { no, year, records, signature, name } = hofcData(extras);
    const signed = Boolean(signature || name);
    const inscription = hofcInscription(records);
    return (
      <G>
        <Rect width={320} height={180} fill={`url(#${id}-hbg)`} />
        <G opacity={0.09}>{HOFC_RAYS.map((d, i) => <Path key={i} d={d} fill="#ffe08a" />)}</G>
        <G fill="none" stroke="#d4a52c" strokeLinecap="round">
          {HOFC_VEINS.map((d, i) => <Path key={i} d={d} strokeWidth={i % 2 ? 0.5 : 0.8} opacity={0.3} />)}
        </G>
        {live ? null : <Circle cx={HOFC_GLOW.cx} cy={HOFC_GLOW.cy} r={46} fill={`url(#${id}-hhalo)`} />}
        <Circle cx={cx} cy={signed ? 76 : cy} r={44} fill={`url(#${id}-hhalo)`} opacity={0.7} />

        {/* Izquierda: el trofeo */}
        <HofcTrophy id={id} no={no} />

        {/* El galardón: nombre y placa grabada */}
        <SvgText x={75} y={33} fontSize={6.3} fontWeight="800" fill="#f5d27a" letterSpacing={2.2}>{year > 2026 ? `GALARDÓN · TEMPORADA ${year}` : 'GALARDÓN · EASYFUTBOL'}</SvgText>
        <SvgText x={73} y={55} fontFamily={GALA_FONT} fontWeight="700" fontSize={21} letterSpacing={0.4} fill={`url(#${id}-htitle)`}>Hall of Fame</SvgText>
        <Rect x={P.x} y={P.y} width={P.w} height={P.h} rx={1.5} fill={`url(#${id}-hplate)`} stroke={`url(#${id}-hgold)`} strokeWidth={1.1} />
        <Rect x={P.x + 2.2} y={P.y + 2.2} width={P.w - 4.4} height={P.h - 4.4} rx={0.8} fill="none" stroke="#f5d27a" strokeWidth={0.35} opacity={0.6} />
        {[[P.x + 4.5, P.y + 4.5], [P.x + P.w - 4.5, P.y + 4.5], [P.x + 4.5, P.y + P.h - 4.5], [P.x + P.w - 4.5, P.y + P.h - 4.5]].map(([x, y]) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={0.9} fill="#f5d27a" />
        ))}
        {inscription.length ? (
          <G>
            <SvgText x={P.x + P.w / 2} y={P.y + 10} textAnchor="middle" fontSize={4.8} fontWeight="800" letterSpacing={1.4} fill="#f5d27a" opacity={0.8}>{hofcPlateTitle(records)}</SvgText>
            {inscription.map((line, i) => (
              <SvgText key={line} x={P.x + P.w / 2} y={P.y + (inscription.length === 1 ? 23 : 19.5 + i * 8.5)} textAnchor="middle"
                fontFamily={GALA_FONT} fontStyle="italic" fontWeight="700" fontSize={7} fill="#fff4bf">{line}</SvgText>
            ))}
          </G>
        ) : (
          <SvgText x={P.x + P.w / 2} y={P.y + P.h / 2 + 2.6} textAnchor="middle" fontSize={7} fontWeight="800" letterSpacing={2.5} fill="#f5d27a">EDICIÓN FIRMADA</SvgText>
        )}

        {/* Derecha: su firma (o su nombre manuscrito) sobre la línea de firmar o, sin datos, el laurel con la corona */}
        {signed ? (
          <G>
            <SvgText x={HOFC_SIGN.x + 1} y={HOFC_SIGN.lineY - 2} fontSize={7} fontWeight="700" fill="#f5d27a" opacity={0.7}>✕</SvgText>
            <Rect x={HOFC_SIGN.x} y={HOFC_SIGN.lineY} width={HOFC_SIGN.w} height={0.8} fill={`url(#${id}-hline)`} />
            <SvgText x={HOFC_SIGN.x + HOFC_SIGN.w / 2} y={HOFC_SIGN.lineY + 8} textAnchor="middle" fontSize={4.8} fontWeight="800" letterSpacing={1.6} fill="#f5d27a" opacity={0.75}>FIRMA</SvgText>
          </G>
        ) : (
          <G>
            {[-1, 1].map((side) => (
              <Path key={side} fill="none" stroke={`url(#${id}-hgold)`} strokeWidth={1.1} strokeLinecap="round"
                d={Array.from({ length: 13 }, (_, i) => {
                  const a = Math.PI / 2 - (0.4 + i * 0.19);
                  return `${i ? 'L' : 'M'}${(cx + side * HOFC.r * Math.cos(a)).toFixed(2)} ${(cy + HOFC.r * Math.sin(a)).toFixed(2)}`;
                }).join(' ')} />
            ))}
            {HOFC_LEAVES.map(([x, y, sz, rot], i) => (
              <Ellipse key={i} cx={x} cy={y - sz * 0.5} rx={sz * 0.36} ry={sz} fill={`url(#${id}-hgold)`} stroke="#5c430c" strokeWidth={0.3}
                rotation={rot} origin={`${x}, ${y}`} />
            ))}
            <Path d={hofcCrown(cx, cy, 17)} fill={`url(#${id}-hgold)`} stroke="#5c430c" strokeWidth={0.5} />
            <Rect x={cx - 17} y={cy + 7.6} width={34} height={4.5} rx={1} fill={`url(#${id}-hgold)`} stroke="#5c430c" strokeWidth={0.5} />
            <Circle cx={cx} cy={cy + 1} r={2.4} fill="#c21d45" stroke="#5c430c" strokeWidth={0.4} />
          </G>
        )}

        {live ? null : HOFC_DUST.map(([x, y, r, group], i) => (
          <Path key={`d${i}`} d={star4(x, y, r, 0.22)} fill="#ffe08a" opacity={group ? 0.35 : 0.8} />
        ))}
      </G>
    );
  },
  // La firma es un PNG con trazo oscuro: se tiñe de oro como en la carta.
  // Mientras no la mande, su nombre en la letra manuscrita de la carta.
  overlay: ({ u, extras }) => {
    const { signature, name } = hofcData(extras);
    const S = HOFC_SIGN;
    if (!signature && name) {
      // Savoye es estrecha (unos 0,2 em por letra): los nombres largos bajan de tamaño para no salirse ni pisar la ✕
      const size = Math.min(25, (S.w - 11) / (String(name).length * 0.21));
      return (
        <Text numberOfLines={1} adjustsFontSizeToFit
          style={{ position: 'absolute', left: (S.x + 9) * u, top: (S.y - 2) * u, width: (S.w - 11) * u, height: (S.h + 6) * u, fontFamily: SCRIPT_FONT, fontSize: size * u, lineHeight: 38 * u, color: '#f5d27a', textAlign: 'center', transform: [{ rotate: '-4deg' }], textShadowColor: '#000', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } }}>
          {name}
        </Text>
      );
    }
    if (!signature) return null;
    const source = typeof signature === 'number' ? signature : { uri: resolveSocialAvatarUrl(signature) };
    return (
      <Image source={source} resizeMode="contain" tintColor="#f5d27a"
        style={{ position: 'absolute', left: (S.x + 4) * u, top: S.y * u, width: (S.w - 6) * u, height: S.h * u, transform: [{ rotate: '-4deg' }], shadowColor: '#000', shadowOpacity: 0.9, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }} />
    );
  },
  live: ({ id, u, clock }) => {
    const pid = `${id}-lv`;
    const defs = hallOfFameCover.defs(pid);
    return (
      <>
        <LiveHalo u={u} defs={defs} clock={clock} cx={HOFC_GLOW.cx} cy={HOFC_GLOW.cy} rMin={38} rMax={50} cycles={2} fill={`url(#${pid}-hhalo)`} />
        <LiveGlints u={u} clock={clock} items={HOFC_DUST} fill="#ffe08a" />
      </>
    );
  },
};

// --- Plus (edición especial: mientras seas Plus) ---------------------------------
// Como la carta: mármol negro pulido con vetas blancas y dos de platino que se
// encienden por turnos, brillo satinado por franjas, monograma de "+" con una
// ola de luz plateada, doble filete de platino y, a la derecha, el medallón de mármol
// negro con su "+" de platino dentro de un bisel que gira, entre dos gemas de platino.
// A la izquierda "Plus" en letra de gala
// y desde cuándo es Plus (extras.plus.since). Lo que se mueve, en capas nativas.
const PC_MEDAL = { cx: 266, cy: 98, r: 22 };
// Hueco de la firma: a la derecha de "Plus", antes del medallón (zona segura del perfil)
const PC_SIGN = { x: 126, y: 50, w: 92, h: 40 };
const PC_BEZEL = { inner: 27.5, outer: 31.5 };
const PC_GEMS = [[222, 104], [310, 104]];
const PC_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const pcPlus = (x, y, a, t) => `M${x - t} ${y - a} L${x + t} ${y - a} L${x + t} ${y - t} L${x + a} ${y - t} L${x + a} ${y + t} L${x + t} ${y + t} L${x + t} ${y + a} L${x - t} ${y + a} L${x - t} ${y + t} L${x - a} ${y + t} L${x - a} ${y - t} L${x - t} ${y - t} Z`;
const pcOctagon = (cx, cy, r) => `M${Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
}).join(' L')} Z`;
// Monograma: [x, y, "+"?, franja diagonal 0–5]
const PC_WAVES = 6;
const PC_CELLS = (() => {
  const out = [];
  for (let row = 0; row < 11; row += 1) {
    for (let col = 0; col < 19; col += 1) {
      const x = col * 18 + (row % 2 ? 9 : 0) - 4; const y = row * 18 + 2;
      out.push([x, y, (row + col) % 2 === 1, Math.min(PC_WAVES - 1, Math.floor(((x + y) / 520) * PC_WAVES))]);
    }
  }
  return out;
})();
const pcCellsD = (cells, plus) => cells.filter(([, , p]) => p === plus).map(([x, y]) => (plus ? pcPlus(x, y, 3, 0.9) : star4(x, y, 2.4, 0.2))).join(' ');
const PC_GRID = { plus: pcCellsD(PC_CELLS, true), stars: pcCellsD(PC_CELLS, false) };
const PC_WAVE_D = Array.from({ length: PC_WAVES }, (_, b) => {
  const cells = PC_CELLS.filter(([, , , band]) => band === b);
  return { plus: pcCellsD(cells, true), stars: pcCellsD(cells, false) };
});
// Brillo satinado: franjas diagonales en tres grupos que se encienden por turnos
const PC_FOIL = Array.from({ length: 14 }, (_, i) => [`M${i * 30 - 150} 180 L${i * 30 - 40} 0 L${i * 30 - 24} 0 L${i * 30 - 134} 180 Z`, null, i % 3]);
// Vetas del mármol: [trazo, grosor, opacidad]
const PC_VEINS = {
  gray: [
    ['M-10 30 C40 52 90 10 150 44 S250 96 330 66', 1.2, 0.5],
    ['M-10 120 C50 100 110 156 170 124 S270 92 330 136', 1, 0.45],
    ['M-10 172 C60 150 140 186 210 160', 0.9, 0.4],
    ['M80 20 C96 54 70 80 104 112', 0.5, 0.4],
    ['M230 100 C214 126 246 146 226 176', 0.5, 0.4],
    ['M150 44 C160 62 150 80 166 96', 0.35, 0.3],
    ['M290 70 C280 92 300 110 288 132', 0.4, 0.32],
  ],
  gold: [
    ['M40 0 C70 50 24 104 78 150 S96 172 84 190', 0.9, 0.85],
    ['M196 0 C176 40 214 90 186 136 S196 166 214 190', 0.7, 0.7],
  ],
};
const PC_TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const r0 = major ? PC_BEZEL.inner - 0.4 : PC_BEZEL.inner + 1;
  const { cx, cy } = PC_MEDAL;
  return { i, major, d: `M${(cx + r0 * Math.cos(a)).toFixed(2)} ${(cy + r0 * Math.sin(a)).toFixed(2)} L${(cx + PC_BEZEL.outer * Math.cos(a)).toFixed(2)} ${(cy + PC_BEZEL.outer * Math.sin(a)).toFixed(2)}` };
}).filter((t) => t.i !== 0);
const PC_TICKS_MAJOR = PC_TICKS.filter((t) => t.major).map((t) => t.d).join(' ');
const PC_TICKS_MINOR = PC_TICKS.filter((t) => !t.major).map((t) => t.d).join(' ');
const pcGem = (x, y, s) => ({
  outline: `M${x} ${y - s} L${x + s * 0.62} ${y} L${x} ${y + s} L${x - s * 0.62} ${y} Z`,
  facets: `M${x - s * 0.62} ${y} L${x + s * 0.62} ${y} M${x} ${y - s} L${x - s * 0.22} ${y} L${x} ${y + s} L${x + s * 0.22} ${y} Z`,
});

// c: pasa cada color, escrito en amatista, a la pintura del socio.
const plusCoverFor = perPaint((c) => {
  function PcMedal({ id }) {
    const { cx, cy, r } = PC_MEDAL;
    return (
      <G>
        <Path d={pcOctagon(cx, cy, r + 3)} fill={`url(#${id}-pcgold)`} />
        <Path d={pcOctagon(cx, cy, r)} fill={`url(#${id}-pcenamel)`} stroke={c('#5b4a80')} strokeWidth={0.5} />
        <Path d={pcOctagon(cx, cy, r - 3.8)} fill="none" stroke={c('#b4a3d6')} strokeWidth={0.7} opacity={0.8} />
        <Path d={pcPlus(cx, cy, 9.5, 2.9)} fill={`url(#${id}-pcgold)`} stroke={c('#5b4a80')} strokeWidth={0.4} />
      </G>
    );
  }
  function PcBezelTicks({ id }) {
    const { cx, cy } = PC_MEDAL;
    return (
      <G>
        <Path d={PC_TICKS_MINOR} stroke={c('#7d6ca3')} strokeWidth={0.5} />
        <Path d={PC_TICKS_MAJOR} stroke={`url(#${id}-pcorange)`} strokeWidth={1.3} strokeLinecap="round" />
        <Path d={pcPlus(cx, cy - PC_BEZEL.inner - 1.6, 2.8, 0.9)} fill={`url(#${id}-pcorange)`} />
      </G>
    );
  }
  const plusCover = {
    defs: (id) => [
      <RadialGradient key="bg" id={`${id}-pcbg`} cx="80%" cy="50%" r="95%">
        <Stop offset="0" stopColor={c('#33204d')} />
        <Stop offset="0.55" stopColor={c('#180d28')} />
        <Stop offset="1" stopColor={c('#080410')} />
      </RadialGradient>,
      <LinearGradient key="gold" id={`${id}-pcgold`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#ffffff" />
        <Stop offset="0.4" stopColor={c('#b4a3d6')} />
        <Stop offset="0.65" stopColor={c('#ede6fa')} />
        <Stop offset="1" stopColor={c('#5b4a80')} />
      </LinearGradient>,
      <LinearGradient key="orange" id={`${id}-pcorange`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#ffffff" />
        <Stop offset="0.5" stopColor={c('#b4a3d6')} />
        <Stop offset="1" stopColor={c('#5b4a80')} />
      </LinearGradient>,
      <LinearGradient key="title" id={`${id}-pctitle`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#ffffff" />
        <Stop offset="0.55" stopColor={c('#cdbfe8')} />
        <Stop offset="1" stopColor={c('#7b6aa0')} />
      </LinearGradient>,
      <RadialGradient key="enamel" id={`${id}-pcenamel`} cx="40%" cy="35%" r="70%">
        <Stop offset="0" stopColor={c('#3b2458')} />
        <Stop offset="0.6" stopColor={c('#1c0f2e')} />
        <Stop offset="1" stopColor={c('#0a0512')} />
      </RadialGradient>,
      <RadialGradient key="halo" id={`${id}-pchalo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={c('#d8ccf2')} stopOpacity="0.4" />
        <Stop offset="0.6" stopColor={c('#d8ccf2')} stopOpacity="0.1" />
        <Stop offset="1" stopColor={c('#d8ccf2')} stopOpacity="0" />
      </RadialGradient>,
    ],
    draw: (id, clock, live, extras) => {
      const [y, m] = String(extras?.plus?.since || '').split('-').map(Number);
      const tag = y && m ? `MIEMBRO DESDE ${PC_MONTHS[m - 1].toUpperCase()} ${y}` : 'EDICIÓN ESPECIAL · SOCIOS';
      return (
        <G>
          <Rect width={320} height={180} fill={`url(#${id}-pcbg)`} />
          {/* Mármol negro: nube tenue y veta nítida en blanco, y dos vetas de oro */}
          <G fill="none" strokeLinecap="round">
            {PC_VEINS.gray.map(([d, w], i) => <Path key={`c${i}`} d={d} stroke={c('#e6dcf7')} strokeWidth={w * 7} opacity={0.05} />)}
            {PC_VEINS.gray.map(([d, w, o], i) => <Path key={`g${i}`} d={d} stroke={c('#e6dcf7')} strokeWidth={w} opacity={o} />)}
            {PC_VEINS.gold.map(([d, w], i) => <Path key={`h${i}`} d={d} stroke={c('#d8ccf2')} strokeWidth={w * 6} opacity={0.08} />)}
            {PC_VEINS.gold.map(([d, w, o], i) => <Path key={`o${i}`} d={d} stroke={`url(#${id}-pcgold)`} strokeWidth={w} opacity={o} />)}
          </G>
          {live ? null : PC_FOIL.map(([d], i) => <Path key={i} d={d} fill="#ffffff" opacity={0.04} />)}
          <Path d={PC_GRID.plus} fill={c('#e6dcf7')} opacity={0.05} />
          {/* Doble filete de oro */}
          <Rect x={9} y={27} width={302} height={128} rx={5} fill="none" stroke={`url(#${id}-pcgold)`} strokeWidth={1.1} />
          <Rect x={13} y={31} width={294} height={120} rx={3.5} fill="none" stroke={`url(#${id}-pcgold)`} strokeWidth={0.45} opacity={0.8} />
          {live ? null : <Circle cx={PC_MEDAL.cx} cy={PC_MEDAL.cy} r={46} fill={`url(#${id}-pchalo)`} />}
          <Circle cx={PC_MEDAL.cx} cy={PC_MEDAL.cy} r={PC_BEZEL.outer + 1.4} fill="none" stroke={`url(#${id}-pcgold)`} strokeWidth={0.7} />
          <Circle cx={PC_MEDAL.cx} cy={PC_MEDAL.cy} r={PC_BEZEL.inner - 1.6} fill="none" stroke={`url(#${id}-pcgold)`} strokeWidth={1.6} />
          {live ? null : <PcBezelTicks id={id} />}
          <PcMedal id={id} />
          {PC_GEMS.map(([x, gy]) => {
            const g = pcGem(x, gy, 9);
            return (
              <G key={x}>
                <Path d={g.outline} fill={`url(#${id}-pcgold)`} stroke={c('#5b4a80')} strokeWidth={0.7} />
                <Path d={g.facets} fill="#ffffff" fillOpacity={0.35} stroke={c('#5b4a80')} strokeWidth={0.35} />
              </G>
            );
          })}
          {/* Nombre */}
          <SvgText x={22} y={44} fontSize={8.5} fontWeight="900" fill={c('#cdbfe8')} letterSpacing={3.5}>EASYFUTBOL</SvgText>
          <SvgText x={19} y={84} fontFamily={GALA_FONT} fontWeight="700" fontSize={44} letterSpacing={1} fill={`url(#${id}-pctitle)`}>Plus</SvgText>
          <Path d={pcPlus(112, 62, 7, 2.1)} fill={`url(#${id}-pcorange)`} />
          <SvgText x={22} y={99} fontSize={7} fontWeight="900" fill={c('#9a8bbd')} letterSpacing={2.4}>{tag}</SvgText>
        </G>
      );
    },
    // Firma real del jugador (extras.plus.signature_url, la pone un admin desde
    // Panel → Firmas Plus): en platino, entre "Plus" y el medallón, un poco inclinada.
    overlay: ({ u, extras }) => {
      const signature = (plusSigned(extras) && extras?.plus?.signature_url) || null;
      if (!signature) return null;
      const source = typeof signature === 'number' ? signature : { uri: resolveSocialAvatarUrl(signature) };
      const S = PC_SIGN;
      return (
        <Image source={source} resizeMode="contain" tintColor={c('#efe9fb')}
          style={{ position: 'absolute', left: S.x * u, top: S.y * u, width: S.w * u, height: S.h * u, transform: [{ rotate: '-4deg' }], shadowColor: '#000', shadowOpacity: 0.9, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }} />
      );
    },
    live: ({ id, u, clock }) => {
      const pid = `${id}-lv`;
      const { cx, cy } = PC_MEDAL;
      const bez = PC_BEZEL.outer + 5;
      return (
        <>
          {[0, 1, 2].map((g) => (
            <Piece key={`f${g}`} u={u} box={[0, 0, 320, 180]} style={{ opacity: twinkle(clock, 0.05 + g * 0.3, 0.1, 1, 0.34) }}>
              {PC_FOIL.filter(([, , grp]) => grp === g).map(([d], i) => <Path key={i} d={d} fill="#ffffff" opacity={0.1} />)}
            </Piece>
          ))}
          {/* Vetas vivas: las de oro se encienden por turnos, las blancas respiran */}
          {PC_VEINS.gold.map(([d, w], i) => (
            <Piece key={`v${i}`} u={u} box={[0, 0, 320, 180]} style={{ opacity: twinkle(clock, 0.1 + i * 0.5, 0, 1, 0.3) }}>
              <G fill="none" strokeLinecap="round">
                <Path d={d} stroke={c('#d8ccf2')} strokeWidth={w * 7} opacity={0.22} />
                <Path d={d} stroke="#ffffff" strokeWidth={w * 1.6} opacity={0.95} />
              </G>
            </Piece>
          ))}
          <Piece u={u} box={[0, 0, 320, 180]} style={{ opacity: pulse(clock, 0, 0.7, 1) }}>
            <G fill="none" strokeLinecap="round">
              {PC_VEINS.gray.map(([d, w], i) => <Path key={i} d={d} stroke="#ffffff" strokeWidth={w * 1.2} opacity={0.35} />)}
            </G>
          </Piece>
          {PC_WAVE_D.map((wave, b) => (
            <Piece key={`w${b}`} u={u} box={[0, 0, 320, 180]} style={{ opacity: cycled(clock, 0, [[0, 0], [(b / PC_WAVES) * 0.55, 0], [(b / PC_WAVES) * 0.55 + 0.08, 1], [(b / PC_WAVES) * 0.55 + 0.2, 0], [1, 0]]) }}>
              <Path d={wave.plus} fill={c('#d8ccf2')} opacity={0.4} />
              <Path d={wave.stars} fill={c('#d8ccf2')} opacity={0.3} />
            </Piece>
          ))}
          <LiveHalo u={u} defs={plusCover.defs(pid)} clock={clock} cx={cx} cy={cy} rMin={36} rMax={48} cycles={2} fill={`url(#${pid}-pchalo)`} />
          <Piece u={u} box={[cx - bez, cy - bez, bez * 2, bez * 2]} defs={plusCover.defs(`${pid}b`)} origin={[cx, cy]}
            style={{ transform: [{ rotate: clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-30deg'] }) }] }}>
            <PcBezelTicks id={`${pid}b`} />
          </Piece>
          {/* El medallón vuelve encima del halo */}
          <Piece u={u} box={[cx - 26, cy - 26, 52, 52]} defs={plusCover.defs(`${pid}m`)}>
            <PcMedal id={`${pid}m`} />
          </Piece>
          {PC_GEMS.map(([x, gy], i) => <LiveSpark key={x} u={u} clock={clock} x={x} y={gy - 6} r={6} k={0.16} fill="#ffffff" phase={0.2 + i * 0.45} min={0} max={0.9} length={0.16} />)}
          <LiveSpark u={u} clock={clock} x={cx + 16} y={cy - 16} r={7} k={0.14} fill="#ffffff" phase={0.65} min={0} max={1} length={0.18} />
        </>
      );
    },
  };

  return plusCover;
});

export const EVENT_COVER_ART = { finDeAno, reyes, carnaval, semanaSanta, aniversario, semanaFutbol, sanValentin, ochoM, diaPadre, diaDeporte, villalar, diaLibro, diaMadre, sanPedroRegalado, founders, hallOfFame: hallOfFameCover, plus: plusCoverFor(), nicaragua: nicaraguaCover };

/** Dibujo de la portada de una carta, si tiene uno propio. */
export function eventCoverArt(theme) {
  if (theme?.art === 'plus') return plusCoverFor(theme.paint);
  return (theme?.art && EVENT_COVER_ART[theme.art]) || null;
}
