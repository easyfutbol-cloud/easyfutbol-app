// Calendario de cartas semanales de 2027: una por semana, de lunes a domingo
// (hora de Madrid). La semana 1 empieza el lunes 4 de enero; del 1 al 3 de
// enero cuentan como la semana de Nochevieja de 2026.
//
// level: 'special' (edición especial: no se gana por semana, p. ej. Founders),
// 'legendary' (6–8 al año, diseño más trabajado), 'event' (fechas
// conocidas) o 'theme' (semana temática). Las semanas con `bySede` tienen un
// diseño distinto en cada sede.
//
// Diseño de cada carta (WeeklyCard):
//   base   fondo del escudo [centro, medio, borde]
//   rim    borde metálico (4 tonos)
//   accent color de la posición, etiquetas y pie
//   motif  decoración de fondo (ver WeeklyCard: stars, snow, confetti…)
//   motifColors colores de la decoración
//   icon   emblema grande (MaterialCommunityIcons)
//   label  texto del pie
//   art    ilustración propia (weeklyCardArt), opcional

const GOLD = ['#fff4bf', '#d4a52c', '#ffe08a', '#8a6414'];
const SILVER = ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b'];
const ORANGE = ['#ffd29a', '#ff5a00', '#ff9a3d', '#b32700'];
const HOLO = ['#ffe0c2', '#ff5a00', '#ffd56b', '#ff8fd0', '#8fe3ff', '#ff7a1a'];
const BRONZE = ['#f0b383', '#8a4f26', '#d99a62', '#5c3216'];

const t = (title, label, level, base, rim, accent, motif, motifColors, icon, extra = {}) => ({ title, label, level, base, rim, accent, motif, motifColors, icon, ...extra });

const WEEKS = [
  [1, '4–10 ene', t('Reyes', 'REYES', 'legendary', ['#4b2a8a', '#24124d', '#0c0618'], GOLD, '#ffd56b', 'stars', ['#ffe08a', '#ffffff'], 'crown', { art: 'reyes' })],
  [2, '11–17 ene', t('Cuesta de enero', 'CUESTA DE ENERO', 'theme', ['#24507a', '#102740', '#060d16'], ['#e6f2ff', '#7fa6c9', '#cfe3f5', '#3d5a75'], '#a9d2f5', 'snow', ['#ffffff', '#cfe3f5'], 'snowflake', { art: 'cuesta' })],
  [3, '18–24 ene', t('Blue Monday', 'BLUE MONDAY', 'theme', ['#2d46b9', '#131f5c', '#05081c'], ['#e3e9ff', '#6f82d6', '#c3cefa', '#2a3a85'], '#ffb36b', 'none', [], 'umbrella', { art: 'blueMonday' })],
  [4, '25–31 ene', t('Semana del portero', 'SEMANA DEL PORTERO', 'theme', ['#1f7a3a', '#0d3b1c', '#04140a'], ['#d9ffe6', '#3fae6a', '#b6f0cb', '#1d5c35'], '#8ef0b0', 'net', ['#d9ffe6'], 'hand-back-left', { art: 'portero' })],
  [5, '1–7 feb', t('Carnaval', 'CARNAVAL', 'legendary', ['#7a1f8a', '#3a0d47', '#12041a'], GOLD, '#ff9ee0', 'none', [], 'drama-masks', { art: 'carnaval' })],
  [6, '8–14 feb', t('San Valentín', 'SAN VALENTÍN', 'event', ['#b0123c', '#5a0820', '#1a0309'], ['#ffd1dc', '#e8436a', '#ffb3c4', '#7a1530'], '#ff9fb5', 'hearts', ['#ff9fb5', '#ffd1dc'], 'heart', { art: 'sanValentin' })],
  [7, '15–21 feb', t('Semana del gol', 'SEMANA DEL GOL', 'theme', ['#c2410c', '#5c1d05', '#160702'], ORANGE, '#ffb07a', 'rays', ['#ffd2b0'], 'soccer', { art: 'semanaGol' })],
  [8, '22–28 feb', t('Semana de la asistencia', 'SEMANA DE LA ASISTENCIA', 'theme', ['#0d9488', '#064e46', '#021614'], ['#ccfbf1', '#14b8a6', '#99f6e4', '#0f5f56'], '#5eead4', 'none', [], 'shoe-cleat', { art: 'asistencia' })],
  [9, '1–7 mar', t('Semana del regate', 'SEMANA DEL REGATE', 'theme', ['#2e2e2e', '#151515', '#050505'], ['#fff8b0', '#facc15', '#fde68a', '#a16207'], '#facc15', 'none', [], 'run-fast', { art: 'regate' })],
  [10, '8–14 mar', t('8M · Fútbol para todas', '8M · FÚTBOL PARA TODAS', 'event', ['#6d28d9', '#33106b', '#0f0420'], ['#ead9ff', '#9b5cf6', '#d4b8ff', '#4c1d95'], '#c4a1ff', 'petals', ['#d4b8ff', '#ffffff'], 'human-female', { art: 'ochoM' })],
  [11, '15–21 mar', t('Día del Padre', 'DÍA DEL PADRE', 'event', ['#9a5b2a', '#4a2810', '#160b04'], ['#fde7c3', '#c08a4a', '#f0cf9a', '#6b4220'], '#f5d3a1', 'pitch', ['#f5d3a1'], 'human-male-child', { art: 'diaPadre' })],
  [12, '22–28 mar', t('Semana Santa', 'SEMANA SANTA', 'legendary', ['#6b1020', '#33070f', '#100205'], GOLD, '#f0cf8a', 'rays', ['#f0cf8a'], 'candle', { art: 'semanaSanta' })],
  [13, '29 mar–4 abr', t('Llega la primavera', 'PRIMAVERA', 'theme', ['#67c25a', '#2c7a2a', '#0b2309'], ['#ffe3f1', '#7bc95a', '#ffc6e4', '#3a6e25'], '#ffb3d9', 'petals', ['#ffd1e8', '#fff4a3', '#ffffff'], 'flower', { art: 'primavera' })],
  [14, '5–11 abr', t('Día del Deporte', 'DÍA DEL DEPORTE', 'event', ['#454b57', '#1f232b', '#08090c'], ['#ffffff', '#9aa1aa', '#e3e6ea', '#5d636b'], '#ffd23f', 'stripes', ['#22b8cf', '#ffd23f', '#ff5ab4'], 'medal', { art: 'diaDeporte' })],
  [15, '12–18 abr', t('Semana de la remontada', 'SEMANA DE LA REMONTADA', 'theme', ['#1f3326', '#101a13', '#040806'], ['#d1fae5', '#22c55e', '#a7f3d0', '#14532d'], '#86efac', 'none', [], 'trending-up', { art: 'remontada' })],
  [16, '19–25 abr', null, {
    valladolid: t('Villalar · Día de Castilla y León', 'VILLALAR', 'event', ['#6b2177', '#330d3a', '#100413'], ['#f3d9ff', '#a64fc0', '#e0b5f0', '#5a1d69'], '#e3a6f5', 'stripes', ['#a64fc0'], 'castle', { art: 'villalar' }),
    asturias: t('Día del Libro', 'DÍA DEL LIBRO', 'event', ['#1e2f5c', '#0f1833', '#050914'], ['#fbeccb', '#c9a25a', '#f0d9a8', '#6b5326'], '#f0d9a8', 'none', [], 'book-open-variant', { art: 'diaLibro' }),
  }],
  [17, '26 abr–2 may', t('Día de la Madre', 'DÍA DE LA MADRE', 'event', ['#be3a7a', '#5e1739', '#1c0611'], ['#ffe0ef', '#f472b6', '#ffc2de', '#831843'], '#ffb3d6', 'petals', ['#ffc2de', '#ffffff'], 'flower-tulip', { art: 'diaMadre' })],
  [18, '3–9 may', t('Semana del MVP', 'SEMANA DEL MVP', 'theme', ['#a16207', '#4d2e03', '#160d01'], GOLD, '#fde68a', 'stars', ['#fde68a'], 'star-circle', { art: 'semanaMvp' })],
  [19, '10–16 may', t('Aniversario EasyFutbol', 'ANIVERSARIO · 2 AÑOS', 'legendary', ['#262626', '#0f0f0f', '#030303'], GOLD, '#ff9a3d', 'none', [], 'cake-variant', { art: 'aniversario' })],
  [20, '17–23 may', null, {
    valladolid: t('San Pedro Regalado', 'SAN PEDRO REGALADO', 'event', ['#7a1027', '#3a0712', '#110205'], GOLD, '#f7d58a', 'fireworks', ['#f7d58a', '#ff9a3d'], 'church', { art: 'sanPedroRegalado' }),
    asturias: t('Última jornada', 'ÚLTIMA JORNADA', 'event', ['#2e2e33', '#151518', '#050506'], SILVER, '#e4e4e7', 'pitch', ['#e4e4e7'], 'flag-checkered', { art: 'ultimaJornada' }),
  }],
  [21, '24–30 may', t('Semana del fútbol', 'SEMANA DEL FÚTBOL', 'legendary', ['#1e3a8a', '#0b1a45', '#030714'], GOLD, '#fde68a', 'stars', ['#ffffff', '#bfdbfe'], 'soccer', { art: 'semanaFutbol' })],
  [22, '31 may–6 jun', t('Fin de curso', 'FIN DE CURSO', 'theme', ['#e2580f', '#7c2d12', '#1c0a03'], ['#ffedd5', '#fb923c', '#fed7aa', '#9a3412'], '#fde047', 'confetti', ['#fde047', '#ffffff', '#7dd3fc'], 'school', { art: 'finCurso' })],
  [23, '7–13 jun', t('Noches de fútbol', 'NOCHES DE FÚTBOL', 'theme', ['#1e293b', '#0b1220', '#020409'], ['#e2e8f0', '#64748b', '#cbd5e1', '#334155'], '#cbd5e1', 'stars', ['#ffffff', '#cbd5e1'], 'stadium-variant', { art: 'nochesFutbol' })],
  [24, '14–20 jun', t('Semana del calor', 'SEMANA DEL CALOR', 'theme', ['#f2b705', '#c2410c', '#2a0802'], ['#fff7cc', '#f59e0b', '#fde68a', '#9a3412'], '#fff3c4', 'sun', ['#fff3c4'], 'white-balance-sunny', { art: 'semanaCalor' })],
  [25, '21–27 jun', t('San Juan', 'SAN JUAN', 'event', ['#3d1a3a', '#170a1c', '#05030a'], ['#ffe0b0', '#f97316', '#ffc27a', '#9a3412'], '#fdba74', 'none', [], 'fire', { art: 'sanJuan' })],
  [26, '28 jun–4 jul', t('Mundial femenino', 'MUNDIAL FEMENINO', 'event', ['#15803d', '#0a3d1d', '#021208'], ['#fef9c3', '#facc15', '#fef08a', '#854d0e'], '#fde047', 'pitch', ['#fde047'], 'earth', { art: 'mundialFemenino' })],
  [27, '5–11 jul', t('Verano · piscina', 'VERANO', 'theme', ['#0891b2', '#064a5c', '#021a21'], ['#d5fbff', '#22d3ee', '#a5f3fc', '#155e75'], '#a5f3fc', 'waves', ['#a5f3fc', '#ffffff'], 'pool', { art: 'piscina' })],
  [28, '12–18 jul', null, {
    valladolid: t('Verano · chiringuito', 'VERANO', 'theme', ['#d97706', '#6b3a03', '#1c0f01'], ['#fff4cc', '#fbbf24', '#fde68a', '#92400e'], '#fde68a', 'sun', ['#fde68a'], 'palm-tree', { art: 'chiringuito' }),
    asturias: t('Semana de la sidra', 'SEMANA DE LA SIDRA', 'theme', ['#5f7a14', '#2c3a08', '#0c1102'], ['#f3ffc4', '#a3c72d', '#e1f59a', '#4d6310'], '#e1f59a', 'none', [], 'glass-mug-variant', { art: 'sidra' }),
  }],
  [29, '19–25 jul', t('Final del Mundial femenino', 'FINAL DEL MUNDIAL', 'event', ['#854d0e', '#3f2406', '#120a01'], GOLD, '#fde68a', 'rays', ['#fde68a'], 'trophy-variant')],
  [30, '26 jul–1 ago', t('Noches de agosto', 'NOCHES DE AGOSTO', 'theme', ['#6b21a8', '#2e0d4a', '#0c0316'], ['#f5d0fe', '#c026d3', '#f0abfc', '#701a75'], '#f0abfc', 'stars', ['#f0abfc', '#ffffff'], 'weather-sunset')],
  [31, '2–8 ago', t('Fútbol a la fresca', 'FÚTBOL A LA FRESCA', 'theme', ['#1e3a5f', '#0c1a2e', '#03080f'], ['#e0ecff', '#6b8fbf', '#c2d6f2', '#2c4466'], '#bcd4f5', 'moon', ['#fff4bf', '#ffffff'], 'weather-night')],
  [32, '9–15 ago', null, {
    asturias: t('Semana Grande', 'SEMANA GRANDE', 'event', ['#0c4a6e', '#062538', '#020b12'], ['#e0f2fe', '#38bdf8', '#bae6fd', '#075985'], '#7dd3fc', 'fireworks', ['#7dd3fc', '#fde68a', '#ff9ee0'], 'firework'),
    valladolid: t('Pleno verano', 'PLENO VERANO', 'theme', ['#ea580c', '#7a2604', '#1f0901'], ['#ffe8b0', '#f59e0b', '#ffd27a', '#92400e'], '#fdba74', 'sun', ['#ffd27a'], 'sunglasses'),
  }],
  [33, '16–22 ago', t('¡Vuelve LaLiga!', 'VUELVE LALIGA', 'event', ['#334155', '#141b26', '#05070a'], SILVER, '#f1f5f9', 'pitch', ['#f1f5f9'], 'soccer-field')],
  [34, '23–29 ago', t('Pretemporada', 'PRETEMPORADA', 'theme', ['#52525b', '#232326', '#0a0a0b'], ORANGE, '#ffb07a', 'stripes', ['#ff5a00'], 'traffic-cone')],
  [35, '30 ago–5 sep', t('Vuelta a la rutina', 'VUELTA A LA RUTINA', 'theme', ['#475569', '#1e2733', '#080b0f'], ['#e2e8f0', '#7f8ea3', '#cbd5e1', '#3f4b5c'], '#cbd5e1', 'stripes', ['#7f8ea3'], 'clock-outline')],
  [36, '6–12 sep', null, {
    valladolid: t('Fiestas de Valladolid', 'FIESTAS DE VALLADOLID', 'legendary', ['#7a1027', '#3a0712', '#110205'], GOLD, '#ffd56b', 'fireworks', ['#ffd56b', '#ff9a3d', '#ffffff'], 'firework'),
    asturias: t('Día de Asturias', 'DÍA DE ASTURIAS', 'legendary', ['#1e40af', '#0b1d57', '#030a1f'], GOLD, '#fde68a', 'stars', ['#fde68a', '#ffffff'], 'cross'),
  }],
  [37, '13–19 sep', t('Vuelta al cole', 'VUELTA AL COLE', 'theme', ['#14532d', '#0a2a17', '#030f08'], ['#fef9c3', '#eab308', '#fde68a', '#713f12'], '#fde047', 'net', ['#fef9c3'], 'pencil')],
  [38, '20–26 sep', null, {
    asturias: t('San Mateo', 'SAN MATEO', 'event', ['#1e3a8a', '#0f1d47', '#040817'], GOLD, '#fde68a', 'fireworks', ['#fde68a', '#93c5fd'], 'party-popper'),
    valladolid: t('Llega el otoño', 'OTOÑO', 'theme', ['#9a3412', '#4a1806', '#150602'], ['#ffe4c7', '#ea7a2a', '#ffc89a', '#7c2d12'], '#fdba74', 'leaves', ['#ea7a2a', '#fbbf24'], 'leaf-maple'),
  }],
  [39, '27 sep–3 oct', t('Otoño', 'OTOÑO', 'theme', ['#7c2d12', '#3d1408', '#120502'], BRONZE, '#f0b383', 'leaves', ['#d99a62', '#8a4f26'], 'leaf')],
  [40, '4–10 oct', t('Semana de la lluvia', 'SEMANA DE LA LLUVIA', 'theme', ['#475569', '#1f2630', '#090b0e'], ['#e2e8f0', '#7f8ea3', '#cbd5e1', '#3f4b5c'], '#cbd5e1', 'drops', ['#cbd5e1'], 'weather-pouring')],
  [41, '11–17 oct', t('Puente del Pilar', 'PUENTE DEL PILAR', 'event', ['#b91c1c', '#5c0d0d', '#170303'], ['#fef3c7', '#f5c542', '#fde68a', '#92400e'], '#fde68a', 'stripes', ['#f5c542'], 'flag-variant')],
  [42, '18–24 oct', null, {
    valladolid: t('Seminci', 'SEMINCI', 'event', ['#18181b', '#0b0b0d', '#000000'], GOLD, '#facc15', 'spotlights', ['#fde68a'], 'movie-open'),
    asturias: t('Semana del cine', 'SEMANA DEL CINE', 'theme', ['#18181b', '#0b0b0d', '#000000'], SILVER, '#e4e4e7', 'spotlights', ['#ffffff'], 'filmstrip'),
  }],
  [43, '25–31 oct', t('Halloween', 'HALLOWEEN', 'legendary', ['#3b1d0a', '#180b03', '#050201'], ['#ffd3a0', '#ff7a1a', '#ffb366', '#8a3200'], '#ff9a3d', 'moon', ['#ff9a3d', '#ffd3a0'], 'halloween')],
  [44, '1–7 nov', t('Noches largas', 'NOCHES LARGAS', 'theme', ['#1e1b4b', '#0d0b24', '#03020b'], ['#e0e7ff', '#6366f1', '#c7d2fe', '#312e81'], '#a5b4fc', 'moon', ['#c7d2fe', '#ffffff'], 'clock-time-four-outline')],
  [45, '8–14 nov', t('Semana del frío', 'SEMANA DEL FRÍO', 'theme', ['#1e40af', '#0c1e52', '#030918'], ['#ffffff', '#93c5fd', '#dbeafe', '#1e3a8a'], '#bfdbfe', 'snow', ['#ffffff', '#dbeafe'], 'snowflake-variant')],
  [46, '15–21 nov', t('Semana del hat-trick', 'SEMANA DEL HAT-TRICK', 'theme', ['#991b1b', '#4a0b0b', '#140202'], ORANGE, '#fca5a5', 'flames', ['#ffb347', '#ff5a00'], 'numeric-3-circle')],
  [47, '22–28 nov', t('Black Friday', 'BLACK FRIDAY', 'event', ['#1a1a1a', '#0a0a0a', '#000000'], ORANGE, '#ff7a32', 'stripes', ['#ff5a00'], 'tag')],
  [48, '29 nov–5 dic', t('Wrapped 2027', 'WRAPPED 2027', 'event', ['#7c3aed', '#3b0f4f', '#0b0b0d'], ['#fde68a', '#f472b6', '#a78bfa', '#4c1d95'], '#f9a8d4', 'confetti', ['#f472b6', '#a78bfa', '#fde68a'], 'chart-donut')],
  [49, '6–12 dic', t('Puente de diciembre', 'PUENTE DE DICIEMBRE', 'event', ['#b91c1c', '#5c0d0d', '#170303'], ['#ffffff', '#e5e7eb', '#fecaca', '#7f1d1d'], '#fecaca', 'snow', ['#ffffff'], 'gift')],
  [50, '13–19 dic', t('Luces de Navidad', 'LUCES DE NAVIDAD', 'theme', ['#1e3a5f', '#0c1a2e', '#03080f'], GOLD, '#fde68a', 'bulbs', ['#fde68a', '#f87171', '#4ade80', '#60a5fa'], 'string-lights')],
  [51, '20–26 dic', t('Navidad', 'NAVIDAD', 'legendary', ['#14532d', '#0a2a17', '#030f08'], GOLD, '#fde68a', 'snow', ['#ffffff', '#fde68a'], 'pine-tree')],
  [52, '27 dic–2 ene', t('Nochevieja y Año Nuevo', 'NOCHEVIEJA', 'legendary', ['#171717', '#0a0a0a', '#000000'], GOLD, '#facc15', 'confetti', ['#facc15', '#e5e7eb', '#fde68a'], 'glass-flute')],
];

export const LEVEL_NAMES = { special: 'Edición especial', legendary: 'Legendaria', event: 'Evento', theme: 'Temática' };

/**
 * Lista plana para la galería: una entrada por semana y, en las semanas por
 * sede, una por sede. `key` identifica la carta (p. ej. 2027-w36-asturias).
 */
export const WEEKLY_CARDS_2027 = WEEKS.flatMap(([week, dates, theme, bySede]) => (bySede
  ? Object.entries(bySede).map(([sede, value]) => ({ key: `2027-w${week}-${sede}`, year: 2027, week, dates, sede, ...value }))
  : [{ key: `2027-w${week}`, year: 2027, week, dates, sede: null, ...theme }]));

/**
 * Cartas especiales fuera del calendario semanal. `week` es null: el pie
 * muestra el año en lugar de la semana.
 * - Fin de año 2026: legendaria de bienvenida para todos los que han jugado
 *   al menos un partido en 2026.
 */
export const SPECIAL_CARDS = [
  {
    key: '2026-fin-de-ano', year: 2026, week: null, dates: '31 dic 2026', sede: null,
    ...t('Fin de año 2026', 'FIN DE AÑO', 'legendary', ['#2a2347', '#110e24', '#05040c'], GOLD, '#ffd56b', 'stars', ['#ffe08a', '#ffffff'], 'party-popper', { art: 'finDeAno' }),
  },
  {
    // Edición especial para quienes jugaron en abril de 2026 (Valladolid) o en
    // los 4 primeros partidos de Asturias. Lleva su número de fundador.
    key: '2026-founders', year: 2026, week: null, dates: 'Abril 2026', sede: null,
    ...t('Founders', 'FOUNDERS', 'special', ['#3a1a08', '#120905', '#040302'], HOLO, '#ffb07a', 'none', [], 'flag-variant', { art: 'founders' }),
  },
  {
    // Edición especial firmada para quien entra en el Hall of Fame (se da a
    // mano, jugador a jugador). Lleva sus totales, sus récords y su firma.
    key: '2026-hall-of-fame', year: 2026, week: null, dates: 'Edición firmada', sede: null,
    ...t('Hall of Fame', 'HALL OF FAME', 'special', ['#2b2210', '#0e0b05', '#030201'], GOLD, '#f5d27a', 'none', [], 'trophy', { art: 'hallOfFame' }),
  },
  {
    // La de 2027 va sola: la tiene quien tenga un récord del año, mientras no se
    // lo superen, y el 31 de diciembre se queda para siempre. Mismo dibujo en azul noche.
    key: '2027-hall-of-fame', year: 2027, week: null, dates: 'Mientras tengas un récord', sede: null,
    ...t('Hall of Fame 2027', 'TEMPORADA 2027', 'special', ['#15305c', '#081530', '#02060f'], GOLD, '#f5d27a', 'none', [], 'trophy', { art: 'hallOfFame' }),
  },
  {
    // Edición especial Plus: la tiene quien es Plus mientras lo sea (se da y se
    // quita sola). Mármol amatista (morado oscuro) con plata lila; lleva desde cuándo es Plus.
    key: '2026-plus', year: 2026, week: null, dates: 'Mientras seas Plus', sede: null,
    ...t('Plus', 'EASYFUTBOL PLUS', 'special', ['#2e1c47', '#160b25', '#0a0512'], ['#ffffff', '#b4a3d6', '#5b4a80', '#ede6fa', '#4a3b6b'], '#cdbfe8', 'none', [], 'plus-circle', { art: 'plus' }),
  },
  {
    // Edición especial de un grupo: se da a mano a sus jugadores (nicaragua:grant).
    // Lago Cocibolca de noche con los volcanes de Ometepe, en azul y blanco.
    key: '2026-nicaragua', year: 2026, week: null, dates: 'Edición de grupo', sede: null,
    ...t('Nicaragua', 'NICARAGUA', 'special', ['#1d56c4', '#0b2a78', '#040d2c'], ['#ffffff', '#2f74ff', '#dcebff', '#1240a8', '#ffffff', '#2f74ff'], '#a9d4ff', 'none', [], 'volcano', { art: 'nicaragua' }),
  },
  {
    // Clubes del Hall of Fame: una carta por club al llegar a la cifra.
    // Partidos y goles: 25 bronce, 50 plata, 100 oro; goles también 200 (platino).
    key: '2026-club-matches-25', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 25 partidos', 'CLUB 25 PARTIDOS', 'special', ['#3b2413', '#170d06', '#060302'], BRONZE, '#f0b383', 'none', [], 'calendar-check', { art: 'clubMatches25' }),
  },
  {
    key: '2026-club-matches-50', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 50 partidos', 'CLUB 50 PARTIDOS', 'special', ['#2c3138', '#13161a', '#050607'], SILVER, '#dfe4ea', 'none', [], 'calendar-check', { art: 'clubMatches50' }),
  },
  {
    key: '2026-club-matches-100', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 100 partidos', 'CLUB 100 PARTIDOS', 'special', ['#33270f', '#130e05', '#050301'], GOLD, '#ffd56b', 'none', [], 'calendar-check', { art: 'clubMatches100' }),
  },
  {
    key: '2026-club-goals-25', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 25 goles', 'CLUB 25 GOLES', 'special', ['#3b2413', '#170d06', '#060302'], BRONZE, '#f0b383', 'none', [], 'soccer', { art: 'clubGoals25' }),
  },
  {
    key: '2026-club-goals-50', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 50 goles', 'CLUB 50 GOLES', 'special', ['#2c3138', '#13161a', '#050607'], SILVER, '#dfe4ea', 'none', [], 'soccer', { art: 'clubGoals50' }),
  },
  {
    key: '2026-club-goals-100', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 100 goles', 'CLUB 100 GOLES', 'special', ['#33270f', '#130e05', '#050301'], GOLD, '#ffd56b', 'none', [], 'soccer', { art: 'clubGoals100' }),
  },
  {
    key: '2026-club-goals-200', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 200 goles', 'CLUB 200 GOLES', 'special', ['#1c2440', '#0a0e1c', '#030409'], ['#ffffff', '#a9c4e8', '#f4f7ff', '#6c7fa0'], '#cfe3ff', 'none', [], 'soccer', { art: 'clubGoals200' }),
  },
  {
    key: '2026-club-mvps-10', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 10 MVP', 'CLUB 10 MVP', 'special', ['#3b2413', '#170d06', '#060302'], BRONZE, '#f0b383', 'none', [], 'star', { art: 'clubMvp10' }),
  },
  {
    key: '2026-club-mvps-25', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 25 MVP', 'CLUB 25 MVP', 'special', ['#2c3138', '#13161a', '#050607'], SILVER, '#dfe4ea', 'none', [], 'star', { art: 'clubMvp25' }),
  },
  {
    key: '2026-club-mvps-50', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 50 MVP', 'CLUB 50 MVP', 'special', ['#33270f', '#130e05', '#050301'], GOLD, '#ffd56b', 'none', [], 'star', { art: 'clubMvp50' }),
  },
  {
    key: '2026-club-saves-25', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 25 paradas', 'CLUB 25 PARADAS', 'special', ['#3b2413', '#170d06', '#060302'], BRONZE, '#f0b383', 'none', [], 'hand-back-left', { art: 'clubSaves25' }),
  },
  {
    key: '2026-club-saves-50', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 50 paradas', 'CLUB 50 PARADAS', 'special', ['#2c3138', '#13161a', '#050607'], SILVER, '#dfe4ea', 'none', [], 'hand-back-left', { art: 'clubSaves50' }),
  },
  {
    key: '2026-club-saves-100', year: 2026, week: null, dates: 'Club del Hall of Fame', sede: null,
    ...t('Club 100 paradas', 'CLUB 100 PARADAS', 'special', ['#33270f', '#130e05', '#050301'], GOLD, '#ffd56b', 'none', [], 'hand-back-left', { art: 'clubSaves100' }),
  },
];
