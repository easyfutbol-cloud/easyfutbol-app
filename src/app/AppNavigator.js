// Todas las pantallas de la app y las barras de navegación.
import React from 'react';
import { Platform, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StackActions } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppBottomNavigation from '../components/AppBottomNavigation';
import LeagueBottomNavigation from '../components/LeagueBottomNavigation';
import { isLeagueRoute } from '../navigation/leagueNavigation';
import { usesSharedBackdrop } from '../navigation/appNavigation';
import CoverBackdrop from '../components/CoverBackdrop';
import { navigationRef } from './navigationRef';
import AppMenu from './AppMenu';

import HomeScreen from '../screens/HomeScreen';
import AccessScreen from '../screens/AccessScreen';
import MatchScreen from '../screens/MatchScreen';
import ClaimTicketScreen from '../screens/ClaimTicketScreen';
import MatchsScreen from '../screens/MatchsScreen';
import MisPartidosScreen from '../screens/MisPartidosScreen';
import PostMatchSummaryScreen from '../screens/PostMatchSummaryScreen';
import ChallengesScreen from '../screens/ChallengesScreen';
import EasyPointsShopScreen from '../screens/EasyPointsShopScreen';
import PlusLockerScreen from '../screens/PlusLockerScreen';
import PlusMonthlyScreen from '../screens/PlusMonthlyScreen';
import StatsScreen from '../screens/StatsScreen';
import MySeasonScreen from '../screens/MySeasonScreen';
import WrappedScreen from '../screens/WrappedScreen';
import CommunityWrappedScreen from '../screens/CommunityWrappedScreen';
import HallOfFameScreen from '../screens/HallOfFameScreen';
import CardRatingInfoScreen from '../screens/CardRatingInfoScreen';
import ProfileScreen from '../screens/ProfileScreen';
import MyPublicProfileScreen from '../screens/MyPublicProfileScreen';
import FriendQrScreen from '../screens/FriendQrScreen';
import MatchPreferencesScreen from '../screens/MatchPreferencesScreen';
import ReputationScreen from '../screens/ReputationScreen';
import SportProfileScreen from '../screens/SportProfileScreen';
import AdminCreateMatchScreen from '../screens/AdminCreateMatchScreen';
import AdminMatchStatsScreen from '../screens/AdminMatchStatsScreen';
import AdminMatchStatsImportScreen from '../screens/AdminMatchStatsImportScreen';
import AdminMatchRosterScreen from '../screens/AdminMatchRosterScreen';
import AdminMatchesScreen from '../screens/AdminMatchesScreen';
import AdminScheduledMatchesScreen from '../screens/AdminScheduledMatchesScreen';
import AdminMatchEditScreen from '../screens/AdminMatchEditScreen';
import AdminNotifyScreen from '../screens/AdminNotifyScreen';
import AdminEasyPassScreen from '../screens/admineasypassscreen';
import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import AdminBusinessKpisScreen from '../screens/AdminBusinessKpisScreen';
import AdminRetentionScreen from '../screens/AdminRetentionScreen';
import AdminMatchReviewsScreen from '../screens/AdminMatchReviewsScreen';
import AdminCardEquipsScreen from '../screens/AdminCardEquipsScreen';
import AdminPlusSignaturesScreen from '../screens/AdminPlusSignaturesScreen';
import AdminWeeklyCardsScreen from '../screens/AdminWeeklyCardsScreen';
import WeeklyCardsAlbumScreen from '../screens/WeeklyCardsAlbumScreen';
import AdminFriendLeaguesScreen from '../screens/AdminFriendLeaguesScreen';
import AdminFeatureUsageScreen from '../screens/AdminFeatureUsageScreen';
import AdminSurveyScreen from '../screens/AdminSurveyScreen';
import AdminAppErrorsScreen from '../screens/AdminAppErrorsScreen';
import AdminOrganizersScreen from '../screens/AdminOrganizersScreen';
import AdminWeeklyAwardsScreen from '../screens/AdminWeeklyAwardsScreen';
import WeeklyAwardsScreen from '../screens/WeeklyAwardsScreen';
import AdminOrganizerEditScreen from '../screens/AdminOrganizerEditScreen';
import AdminPlusSubscribersScreen from '../screens/AdminPlusSubscribersScreen';
import AdminPanelScreen from '../screens/AdminPanelScreen';
import AdminFieldsScreen from '../screens/AdminFieldsScreen';
import AdminFieldEditScreen from '../screens/AdminFieldEditScreen';
import AdminMatchLiveScreen from '../screens/AdminMatchLiveScreen';
import AdminMatchSummaryScreen from '../screens/AdminMatchSummaryScreen';
import AdminWeeklyLineupScreen from '../screens/AdminWeeklyLineupScreen';
import AdminPopupsScreen from '../screens/AdminPopupsScreen';
import AdminPopupEditScreen from '../screens/AdminPopupEditScreen';
import WeeklyLineupVoteScreen from '../screens/WeeklyLineupVoteScreen';
import WeeklyLineupResultScreen from '../screens/WeeklyLineupResultScreen';
import WeeklyLineupNomineeScreen from '../screens/WeeklyLineupNomineeScreen';
import AdminUsersScreen from '../screens/AdminUsersScreen';
import AdminReportsScreen from '../screens/AdminReportsScreen';
import EasyPassScreen from '../screens/EasyPassScreen';
import PlusScreen from '../screens/PlusScreen';
import PlusReportScreen from '../screens/PlusReportScreen';
import HomeTournamentScreen from '../screens/tournament/hometournamentscreen';
import TournamentDetailScreen from '../screens/tournament/tournamentdetailscreen';
import TournamentRulesScreen from '../screens/tournament/TournamentRulesScreen';
import FaqScreen from '../screens/FaqScreen';
import SocialScreen from '../screens/SocialScreen';
import SocialPrivacyScreen from '../screens/SocialPrivacyScreen';
import PlayerSocialProfileScreen from '../screens/PlayerSocialProfileScreen';
import FriendGroupDetailScreen from '../screens/FriendGroupDetailScreen';
import FriendLeagueDetailScreen from '../screens/FriendLeagueDetailScreen';
import FriendLeagueEditScreen from '../screens/FriendLeagueEditScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import NotificationPreferencesScreen from '../screens/NotificationPreferencesScreen';
import LeaguesHomeScreen from '../screens/leagues/LeaguesHomeScreen';
import LeagueCalendarScreen from '../screens/leagues/LeagueCalendarScreen';
import LeagueStandingsScreen from '../screens/leagues/LeagueStandingsScreen';
import LeagueStatsScreen from '../screens/leagues/LeagueStatsScreen';
import LeagueTeamScreen from '../screens/leagues/LeagueTeamScreen';
import LeagueInfoScreen from '../screens/leagues/LeagueInfoScreen';
import LeagueTeamEditScreen from '../screens/leagues/LeagueTeamEditScreen';
import LeagueTeamRequestsScreen from '../screens/leagues/LeagueTeamRequestsScreen';
import LeaguePlayerScreen from '../screens/leagues/LeaguePlayerScreen';
import LeaguePlayerEditScreen from '../screens/leagues/LeaguePlayerEditScreen';
import LeaguePostponeRequestScreen from '../screens/leagues/LeaguePostponeRequestScreen';
import LeaguePostponementsScreen from '../screens/leagues/LeaguePostponementsScreen';
import LeagueCallUpScreen from '../screens/leagues/LeagueCallUpScreen';
import LeagueMatchDetailScreen from '../screens/leagues/LeagueMatchDetailScreen';
import LeagueMarketScreen from '../screens/leagues/LeagueMarketScreen';
import LeagueNotificationsScreen from '../screens/leagues/LeagueNotificationsScreen';
import LeagueTransfersAdminScreen from '../screens/leagues/LeagueTransfersAdminScreen';
import VerifyEmailScreen from '../screens/VerifyEmailScreen';
import LegalScreen from '../screens/LegalScreen';

const Stack = createNativeStackNavigator();
// Las pestañas aparecen sin deslizar, como en una barra de pestañas normal.
const TAB_OPTIONS = { animation: 'none' };

/**
 * Barra de abajo. Nunca reordena la pila: si la pestaña ya está abierta debajo,
 * vuelve a ella cerrando lo de encima; si no, la abre encima. Reordenar pantallas
 * nativas (como se hacía antes) dejaba el scroll bloqueado al cambiar de pestaña.
 */
function switchTab(routeName) {
  if (!navigationRef.isReady()) return;
  const state = navigationRef.getRootState();
  const exists = state?.routes?.some((route) => route.name === routeName);
  navigationRef.dispatch(exists ? StackActions.popTo(routeName) : StackActions.push(routeName));
}

export default function AppShell({ currentRouteName }) {
  const insets = useSafeAreaInsets();
  const extraTop = 8;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Navigator
        initialRouteName="Home"
        // Mismo fondo en toda la app: cada pantalla lleva el fondo común detrás.
        screenLayout={({ route, children }) => (usesSharedBackdrop(route.name, isLeagueRoute(route.name)) ? (
          <View style={{ flex: 1 }}>
            <CoverBackdrop />
            {children}
          </View>
        ) : children)}
        screenOptions={{
          headerShown: false,
          // Las pantallas que quedan debajo en la pila (al cambiar de pestaña se
          // apilan) dejan de redibujarse hasta que se vuelve a ellas.
          freezeOnBlur: true,
          contentStyle: {
            backgroundColor: '#0b0b0d',
            paddingTop: (insets.top || (Platform.OS === 'android' ? 24 : 0)) + extraTop,
          },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} options={TAB_OPTIONS} />
        <Stack.Screen name="Access" component={AccessScreen} />
        <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
        <Stack.Screen name="PrivacyPolicy" component={LegalScreen} />
        <Stack.Screen name="Faq" component={FaqScreen} />
        <Stack.Screen name="Match" component={MatchScreen} />
        <Stack.Screen name="ClaimTicket" component={ClaimTicketScreen} />
        <Stack.Screen name="Matchs" component={MatchsScreen} options={TAB_OPTIONS} />
        <Stack.Screen name="MisPartidos" component={MisPartidosScreen} options={TAB_OPTIONS} />
        <Stack.Screen name="PostMatchSummary" component={PostMatchSummaryScreen} />
        <Stack.Screen name="Challenges" component={ChallengesScreen} />
        <Stack.Screen name="EasyPointsShop" component={EasyPointsShopScreen} />
        <Stack.Screen name="PlusLocker" component={PlusLockerScreen} />
        <Stack.Screen name="PlusMonthly" component={PlusMonthlyScreen} />
        <Stack.Screen name="Stats" component={StatsScreen} />
        <Stack.Screen name="MySeason" component={MySeasonScreen} />
        <Stack.Screen name="HallOfFame" component={HallOfFameScreen} />
        <Stack.Screen name="WeeklyAwards" component={WeeklyAwardsScreen} />
        <Stack.Screen name="CardRatingInfo" component={CardRatingInfoScreen} />
        <Stack.Screen name="Wrapped" component={WrappedScreen} options={{ animation: 'fade', contentStyle: { backgroundColor: '#08090b', paddingTop: 0 } }} />
        <Stack.Screen name="CommunityWrapped" component={CommunityWrappedScreen} options={{ animation: 'fade', contentStyle: { backgroundColor: '#08090b', paddingTop: 0 } }} />
        <Stack.Screen name="Profile" component={ProfileScreen} options={TAB_OPTIONS} />
        <Stack.Screen name="MyPublicProfile" component={MyPublicProfileScreen} />
        <Stack.Screen name="FriendQr" component={FriendQrScreen} />
        <Stack.Screen name="MatchPreferences" component={MatchPreferencesScreen} />
        <Stack.Screen name="Reputation" component={ReputationScreen} />
        <Stack.Screen name="SportProfile" component={SportProfileScreen} />
        <Stack.Screen name="Social" component={SocialScreen} options={TAB_OPTIONS} />
        <Stack.Screen name="SocialPrivacy" component={SocialPrivacyScreen} />
        <Stack.Screen name="PlayerSocialProfile" component={PlayerSocialProfileScreen} />
        <Stack.Screen name="FriendGroupDetail" component={FriendGroupDetailScreen} />
        <Stack.Screen name="FriendLeagueDetail" component={FriendLeagueDetailScreen} />
        <Stack.Screen name="FriendLeagueEdit" component={FriendLeagueEditScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="NotificationPreferences" component={NotificationPreferencesScreen} />
        <Stack.Screen name="LeagueHome" component={LeaguesHomeScreen} />
        <Stack.Screen name="LeagueCalendar" component={LeagueCalendarScreen} />
        <Stack.Screen name="LeagueStandings" component={LeagueStandingsScreen} />
        <Stack.Screen name="LeagueRankings" component={LeagueStatsScreen} />
        <Stack.Screen name="LeagueAbout" component={LeagueInfoScreen} />
        <Stack.Screen name="LeagueTeam" component={LeagueTeamScreen} />
        <Stack.Screen name="LeagueTeamEdit" component={LeagueTeamEditScreen} />
        <Stack.Screen name="LeagueTeamRequests" component={LeagueTeamRequestsScreen} />
        <Stack.Screen name="LeaguePlayer" component={LeaguePlayerScreen} />
        <Stack.Screen name="LeaguePlayerEdit" component={LeaguePlayerEditScreen} />
        <Stack.Screen name="LeaguePostponeRequest" component={LeaguePostponeRequestScreen} />
        <Stack.Screen name="LeaguePostponements" component={LeaguePostponementsScreen} />
        <Stack.Screen name="LeagueCallUp" component={LeagueCallUpScreen} />
        <Stack.Screen name="LeagueMatchDetail" component={LeagueMatchDetailScreen} />
        <Stack.Screen name="LeagueMarket" component={LeagueMarketScreen} />
        <Stack.Screen name="LeagueNotifications" component={LeagueNotificationsScreen} />
        <Stack.Screen name="LeagueTransfersAdmin" component={LeagueTransfersAdminScreen} />
        <Stack.Screen name="HomeTournament" component={HomeTournamentScreen} />
        <Stack.Screen name="TournamentDetail" component={TournamentDetailScreen} />
        <Stack.Screen name="TournamentRules" component={TournamentRulesScreen} />
        {/* Los logros pasaron a ser hitos dentro de Racha y retos: avisos y popups viejos que abren "Achievements" llegan ahí. */}
        <Stack.Screen name="Achievements" component={ChallengesScreen} />
        <Stack.Screen name="EasyPass" component={EasyPassScreen} />
        <Stack.Screen name="Plus" component={PlusScreen} />
        <Stack.Screen name="PlusReport" component={PlusReportScreen} />
        <Stack.Screen name="AdminPanel" component={AdminPanelScreen} />
        <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
        <Stack.Screen name="AdminBusinessKpis" component={AdminBusinessKpisScreen} />
        <Stack.Screen name="AdminRetention" component={AdminRetentionScreen} />
        <Stack.Screen name="AdminMatchReviews" component={AdminMatchReviewsScreen} />
        <Stack.Screen name="AdminCardEquips" component={AdminCardEquipsScreen} />
        <Stack.Screen name="AdminPlusSignatures" component={AdminPlusSignaturesScreen} />
        <Stack.Screen name="AdminWeeklyCards" component={AdminWeeklyCardsScreen} />
        <Stack.Screen name="WeeklyCardsAlbum" component={WeeklyCardsAlbumScreen} />
        <Stack.Screen name="AdminFriendLeagues" component={AdminFriendLeaguesScreen} />
        <Stack.Screen name="AdminFeatureUsage" component={AdminFeatureUsageScreen} />
        <Stack.Screen name="AdminSurvey" component={AdminSurveyScreen} />
        <Stack.Screen name="AdminAppErrors" component={AdminAppErrorsScreen} />
        <Stack.Screen name="AdminOrganizers" component={AdminOrganizersScreen} />
        <Stack.Screen name="AdminWeeklyAwards" component={AdminWeeklyAwardsScreen} />
        <Stack.Screen name="AdminOrganizerEdit" component={AdminOrganizerEditScreen} />
        <Stack.Screen name="AdminPlusSubscribers" component={AdminPlusSubscribersScreen} />
        <Stack.Screen name="AdminMatches" component={AdminMatchesScreen} />
        <Stack.Screen name="AdminMatchEdit" component={AdminMatchEditScreen} />
        <Stack.Screen name="AdminCreateMatch" component={AdminCreateMatchScreen} />
        <Stack.Screen name="AdminFields" component={AdminFieldsScreen} />
        <Stack.Screen name="AdminFieldEdit" component={AdminFieldEditScreen} />
        <Stack.Screen name="AdminScheduledMatches" component={AdminScheduledMatchesScreen} />
        <Stack.Screen name="AdminMatchStats" component={AdminMatchStatsScreen} />
        <Stack.Screen name="AdminMatchStatsImport" component={AdminMatchStatsImportScreen} />
        <Stack.Screen name="AdminMatchRoster" component={AdminMatchRosterScreen} />
        <Stack.Screen name="AdminMatchLive" component={AdminMatchLiveScreen} />
        <Stack.Screen name="AdminMatchSummary" component={AdminMatchSummaryScreen} />
        <Stack.Screen name="AdminWeeklyLineup" component={AdminWeeklyLineupScreen} />
        <Stack.Screen name="AdminPopups" component={AdminPopupsScreen} />
        <Stack.Screen name="AdminPopupEdit" component={AdminPopupEditScreen} />
        <Stack.Screen name="WeeklyLineupVote" component={WeeklyLineupVoteScreen} />
        <Stack.Screen name="WeeklyLineupResult" component={WeeklyLineupResultScreen} />
        <Stack.Screen name="WeeklyLineupNominee" component={WeeklyLineupNomineeScreen} />
        <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
        <Stack.Screen name="AdminReports" component={AdminReportsScreen} />
        <Stack.Screen name="AdminNotify" component={AdminNotifyScreen} />
        <Stack.Screen name="AdminEasyPass" component={AdminEasyPassScreen} />
      </Stack.Navigator>

      {isLeagueRoute(currentRouteName) ? (
        <LeagueBottomNavigation
          currentRouteName={currentRouteName}
          onNavigate={(routeName) => {
            if (navigationRef.isReady() && routeName !== currentRouteName) navigationRef.navigate(routeName);
          }}
        />
      ) : (
        <AppBottomNavigation
          currentRouteName={currentRouteName}
          onNavigate={(routeName) => {
            if (routeName !== currentRouteName) switchTab(routeName);
          }}
        />
      )}
      <AppMenu currentRouteName={currentRouteName} />
    </View>
  );
}
