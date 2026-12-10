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
import { Circle, Ellipse, G, Image as SvgImage, LinearGradient, Mask, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Firework, GALA_FONT, King, LOGO_WHITE, LiveFirework, LiveHalo, LiveSpark, Piece, WEEKLY_ART, cycled, star4 } from './weeklyCardArt';
import { AnimatedCircle, AnimatedLine, AnimatedPath, AnimatedRect, pulse, twinkle } from './legendMotion';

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

export const EVENT_COVER_ART = { finDeAno, reyes, carnaval, sanValentin, founders };
