export const PRIMARY_TABS = [
  { key: 'home', label: 'Inicio', route: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'matches', label: 'Partidos', route: 'Matchs', icon: 'football-outline', activeIcon: 'football' },
  { key: 'myMatches', label: 'Mis partidos', route: 'MisPartidos', icon: 'calendar-outline', activeIcon: 'calendar' },
  { key: 'friends', label: 'Social', route: 'Social', icon: 'people-outline', activeIcon: 'people' },
  { key: 'profile', label: 'Perfil', route: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
];

const ROUTE_TAB = {
  Home: 'home',
  HomeTournament: 'home',
  TournamentDetail: 'home',
  TournamentRules: 'home',
  Matchs: 'matches',
  Match: 'matches',
  MisPartidos: 'myMatches',
  PostMatchSummary: 'myMatches',
  Social: 'friends',
  HallOfFame: 'friends',
  WeeklyAwards: 'friends',
  SocialPrivacy: 'friends',
  PlayerSocialProfile: 'friends',
  FriendQr: 'friends',
  FriendGroupDetail: 'friends',
  FriendLeagueDetail: 'friends',
  FriendLeagueEdit: 'friends',
  Notifications: 'profile',
  NotificationPreferences: 'profile',
  Profile: 'profile',
  MyPublicProfile: 'profile',
  Stats: 'profile',
  MySeason: 'profile',
  Achievements: 'profile',
  Challenges: 'profile',
  EasyPointsShop: 'profile',
  EasyPass: 'profile',
  Plus: 'profile',
  PlusLocker: 'profile',
  PlusMonthly: 'profile',
  Faq: 'profile',
  WeeklyLineupVote: 'home',
  WeeklyLineupResult: 'home',
  WeeklyLineupNominee: 'home',
};

// Las pantallas del panel de admin también llevan la barra de abajo.
const ROUTES_WITHOUT_PRIMARY_NAV = new Set([
  'Access',
  'VerifyEmail',
  'PrivacyPolicy',
  'WeeklyCardsAlbum',
  'PlusLocker',
  'PlusMonthly',
  'ClaimTicket',
  'Wrapped',
  'CommunityWrapped',
]);

export function getActiveTab(routeName) {
  return ROUTE_TAB[routeName] || null;
}

export function shouldShowPrimaryNav(routeName) {
  return Boolean(routeName) && !ROUTES_WITHOUT_PRIMARY_NAV.has(routeName);
}

// Fondo común (portada del jugador o el de EasyFutbol): el navegador lo pone detrás de
// todas las pantallas salvo las que lo pintan ellas mismas y las que tienen un diseño
// propio a pantalla completa (acceso, Wrapped, demo de liga, reglas del torneo en claro).
const OWN_BACKDROP_ROUTES = new Set([
  'Home', 'Matchs', 'MisPartidos', 'Social', 'Profile', 'EasyPass',
  'Access', 'VerifyEmail', 'Wrapped', 'CommunityWrapped', 'TournamentRules',
]);

export function usesSharedBackdrop(routeName, isLeague = false) {
  return Boolean(routeName) && !isLeague && !OWN_BACKDROP_ROUTES.has(routeName);
}
