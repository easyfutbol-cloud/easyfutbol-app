// Carta de Navidad 2026: un sobre en Inicio el 24 y el 25 de diciembre.
// En Valladolid hay dos (los de siempre y el resto) y en Asturias una, y las
// firman los organizadores de cada sede.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const LETTER_FROM = Date.parse('2026-12-23T23:00:00Z'); // 24 dic, 00:00 en Madrid
export const LETTER_TO = Date.parse('2026-12-25T23:00:00Z'); // 26 dic, 00:00: ese día sale la carta de Fin de año
const APP_LAUNCH = Date.parse('2026-03-31T22:00:00Z'); // 1 abr 2026, 00:00 en Madrid
const FOUNDERS_KEY = '2026-founders';
const seenKey = (userId) => `christmasLetter2026:${userId}`;

export const letterOpen = (now = Date.now()) => now >= LETTER_FROM && now < LETTER_TO;

/**
 * Jugador de siempre: jugó en Valladolid en abril de 2026 (tiene la carta
 * Founders de esa sede) o ya tenía cuenta antes de la app.
 */
const isVeteran = ({ cards, memberSince }) => (cards || []).some((card) => card.key === FOUNDERS_KEY && card.sede === 'valladolid')
  || Date.parse(memberSince) < APP_LAUNCH;

/**
 * La carta que le toca a un jugador, o null. `sede` es la de su último partido.
 * Los textos hablan de haber jugado: sin partidos no hay carta.
 */
export function letterFor({ sede, cards, memberSince, matches }) {
  if (!(Number(matches) > 0)) return null;
  if (sede === 'asturias') return ASTURIAS_LETTER;
  if (sede !== 'valladolid') return null;
  return isVeteran({ cards, memberSince }) ? VETERAN_LETTER : COMMUNITY_LETTER;
}

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// Los ids de los firmantes son los de components/letter/signatures.js.
const VALLADOLID = {
  greeting: (name) => (name ? `Buenas, ${name}:` : 'Buenas:'),
  closing: 'Felices fiestas, nos vemos en el campo. Jugar nunca fue tan fácil.',
  signers: [{ id: 'roberto', name: 'Roberto Merchán' }, { id: 'mario', name: 'Mario Tapias' }],
};
export const VETERAN_LETTER = {
  ...VALLADOLID,
  paragraphs: [
    'Este año la familia EasyFutbol no ha parado de crecer y tú nos has acompañado desde el principio.',
    'Has vivido las reservas a través de nuestra web y el lanzamiento de la app. Has jugado con nosotros cuando los partidos semanales aún no eran tantos y cuando no se grababan. Has estado ahí jugada tras jugada hasta las primeras celebraciones y por eso hoy también queremos celebrar que formes parte de nuestra comunidad. Todos estos pasos os los debemos a vosotros.',
    'Queremos que 2027 sea un año de novedades y mucho más fútbol, de llegar cada vez a más personas sin descuidar a los de siempre, porque en EasyFutbol tenemos claro cuál es nuestro mayor regalo: nuestra gente.',
  ],
};
/** El resto de jugadores de Valladolid. */
export const COMMUNITY_LETTER = {
  ...VALLADOLID,
  paragraphs: [
    'Este año la familia EasyFutbol no ha parado de crecer, y tú eres parte de ese crecimiento.',
    'Quizá llegaste por un amigo o quizá te apuntaste sin conocer a nadie. Da igual cómo fuera: te pusiste las botas, saltaste al campo y desde ese día esto también es tuyo. Cada partido sale adelante por gente como tú, y por eso hoy queremos darte las gracias.',
    'Queremos que 2027 sea un año de novedades y mucho más fútbol, y que lo vivas con nosotros desde el primer partido. Porque en EasyFutbol tenemos claro cuál es nuestro mayor regalo: nuestra gente.',
  ],
};
export const ASTURIAS_LETTER = {
  greeting: (name) => (name ? `¡Buenas, ${name}!` : '¡Buenas!'),
  paragraphs: [
    'Este año ha sido muy especial para nosotros. Nos habéis visto llegar desde Valladolid con un proyecto lleno de ilusión, nacer y crecer en San Fernando y, poco a poco, seguir expandiéndonos.',
    'Empezamos con apenas un partido a la semana y hoy, mirando atrás, vemos todo lo que hemos conseguido juntos. Han llegado nuevos campos, más partidos, una app, estadísticas, vídeos y, sobre todo, muchísimas personas que han hecho suyo este proyecto.',
    'Nada de esto habría sido posible sin vosotros, los que estuvisteis desde el principio y los que os habéis ido sumando por el camino.',
    'Miramos al 2027 con la misma ilusión del primer día y con muchas ganas de seguir creciendo y compartiendo fútbol con todos vosotros.',
    'Gracias por confiar en nosotros y por formar parte de esta familia.',
  ],
  closing: '¡Felices fiestas!',
  signers: [{ id: 'javi', name: 'Javi Arasa' }, { id: 'varo', name: 'Álvaro Martínez' }],
};

export const letterSeen = async (userId) => Boolean(await AsyncStorage.getItem(seenKey(userId)));
export const markLetterSeen = (userId) => AsyncStorage.setItem(seenKey(userId), '1').catch(() => {});
