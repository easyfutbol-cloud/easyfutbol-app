// src/screens/MatchsScreen.js
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useRefocusLoad } from '../utils/useFocusLoad';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
} from 'react-native';
import api from '../api/client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CoverBackdrop from '../components/CoverBackdrop';
import ScreenHeader from '../components/ScreenHeader';
import MatchDayBrowser from '../components/matches/MatchDayBrowser';
import { colors, layout, radii, spacing } from '../theme';
import {
  ASTURIAS_REGION,
  buildCityOptions,
  canonicalCity,
  pickAsturiasCity,
} from '../utils/matchCityGroups';

const STORAGE_CITY_KEY = 'ef_selected_city';

const MATCH_CARD_IMAGES = [
  require('../../assets/matches/match-2.jpg'),
  require('../../assets/matches/match-4.jpg'),
  require('../../assets/matches/match-5.jpg'),
  require('../../assets/matches/match-8.jpg'),
  require('../../assets/matches/match-9.jpg'),
];

function getMatchCardImage(match) {
  if (!MATCH_CARD_IMAGES.length) return null;

  const rawId = Number(match?.id);
  const safeIndex = Number.isFinite(rawId)
    ? Math.abs(rawId) % MATCH_CARD_IMAGES.length
    : 0;

  return MATCH_CARD_IMAGES[safeIndex];
}

function ScreenBackdrop({ children }) {
  return (
    <View style={styles.container}>
      <CoverBackdrop />
      {children}
    </View>
  );
}

export default function MatchsScreen({ navigation }) {
  const [matches, setMatches] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsConfigured, setRecommendationsConfigured] = useState(false);
  const [joinedIds, setJoinedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedCity, setSelectedCity] = useState('');
  const [citySelectorOpen, setCitySelectorOpen] = useState(false);
  const [initialCityLoaded, setInitialCityLoaded] = useState(false);

  const { regions, asturiasCities } = useMemo(
    () => buildCityOptions(matches, selectedCity),
    [matches, selectedCity]
  );
  const inAsturias = asturiasCities.includes(selectedCity);

  const filteredMatches = useMemo(() => {
    if (!selectedCity) return matches;
    return matches.filter((m) => canonicalCity(m.city) === selectedCity);
  }, [matches, selectedCity]);

  // isRefresh: true = tirar para recargar, 'silent' = al volver a la pestaña (sin indicador)
  const loadMatches = async (isRefresh = false) => {
    if (isRefresh === true) {
      setRefreshing(true);
    } else if (isRefresh !== 'silent') {
      setLoading(true);
    }

    try {
      const token = await AsyncStorage.getItem('token').catch(() => null);
      const [res, recommendationRes, inscriptionsRes] = await Promise.all([
        api.get('/matches', { params: { only_open: 1 } }),
        api.get('/me/match-recommendations').catch(() => null),
        token ? api.get('/me/inscriptions').catch(() => null) : null,
      ]);
      // Partidos a los que ya estás apuntado, para marcarlos en la lista.
      const inscriptions = Array.isArray(inscriptionsRes?.data?.data)
        ? inscriptionsRes.data.data
        : Array.isArray(inscriptionsRes?.data)
        ? inscriptionsRes.data
        : [];
      setJoinedIds(new Set(inscriptions
        .filter((i) => ['', 'confirmed', 'confirmado'].includes(String(i.status || '').toLowerCase()))
        .map((i) => String(i.match_id))));
      const payload = res.data;
      const data = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
        ? payload
        : [];
      const now = new Date();
      const upcoming = data.filter((m) => {
        if (!m.starts_at) return false;
        const d = new Date(m.starts_at);
        if (Number.isNaN(d.getTime())) return false;
        return d >= now;
      });

      setMatches(upcoming);
      setRecommendations(Array.isArray(recommendationRes?.data?.data) ? recommendationRes.data.data : []);
      setRecommendationsConfigured(Boolean(recommendationRes?.data?.configured));
      console.log('PARTIDOS API (futuros):', upcoming.length, upcoming.map((m) => m.id));
    } catch (e) {
      console.log('Error cargando partidos desde API:', e.message);
      setMatches([]);
    } finally {
      if (isRefresh) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_CITY_KEY);
        if (saved) setSelectedCity(canonicalCity(saved));
      } catch (e) {
        // ignore
      } finally {
        setInitialCityLoaded(true);
        loadMatches(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!initialCityLoaded) return;
    if (selectedCity) return;
    setCitySelectorOpen(true);
  }, [selectedCity, initialCityLoaded]);

  const onRefresh = useCallback(() => {
    loadMatches(true);
  }, []);

  useRefocusLoad(useCallback(() => { loadMatches('silent'); }, []));

  const changeCity = useCallback(async (city) => {
    setSelectedCity(city);
    setCitySelectorOpen(false);
    try {
      await AsyncStorage.setItem(STORAGE_CITY_KEY, city);
    } catch (e) {
      // ignore
    }
  }, []);

  const selectRegion = (region) => {
    if (region !== ASTURIAS_REGION) {
      changeCity(region);
    } else {
      changeCity(inAsturias ? selectedCity : pickAsturiasCity(asturiasCities, matches));
    }
  };

  const renderAsturiasSwitcher = () => {
    if (!inAsturias) return null;
    return (
      <View style={styles.citySwitcher} accessibilityRole="tablist">
        {asturiasCities.map((city) => {
          const active = city === selectedCity;
          return (
            <TouchableOpacity
              key={city}
              style={[styles.citySwitcherOption, active && styles.citySwitcherOptionActive]}
              onPress={() => changeCity(city)}
              activeOpacity={0.85}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[styles.citySwitcherText, active && styles.citySwitcherTextActive]}
                numberOfLines={1}
              >
                {city}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  if (loading) {
    return (
      <ScreenBackdrop>
        <StatusBar barStyle="light-content" />
        <View style={styles.center}>
          <ActivityIndicator color={colors.orange} />
          <Text style={styles.loadingText}>Cargando partidos…</Text>
        </View>
      </ScreenBackdrop>
    );
  }

  if (!loading && initialCityLoaded && (!selectedCity || citySelectorOpen)) {
    return (
      <ScreenBackdrop>
        <StatusBar barStyle="light-content" />
        <View style={styles.citySelectorFull}>
          <ScreenHeader
            eyebrow="EASYFUTBOL"
            title="¿Dónde quieres jugar?"
            description="Elige una sede para ver su calendario. La guardaremos como predeterminada y podrás cambiarla cuando quieras."
          />

          <View style={styles.citySelectorGrid}>
            {regions.map((c) => {
              const isAsturias = c === ASTURIAS_REGION;
              const active = isAsturias ? inAsturias : c === selectedCity;
              return (
                <TouchableOpacity
                  key={c}
                  activeOpacity={0.86}
                  onPress={() => selectRegion(c)}
                  style={[styles.citySelectorCard, active && styles.citySelectorCardActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.citySelectorCardTitle, active && styles.citySelectorCardTitleActive]}>{c}</Text>
                  <Text style={[styles.citySelectorCardMeta, active && styles.citySelectorCardMetaActive]}>
                    {active
                      ? `Sede predeterminada${isAsturias ? ` · ${selectedCity}` : ''}`
                      : isAsturias
                      ? asturiasCities.join(', ')
                      : 'Ver calendario'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScreenBackdrop>
    );
  }

  return (
    <ScreenBackdrop>
      <StatusBar barStyle="light-content" />
      <MatchDayBrowser
        matches={filteredMatches}
        cityLabel={inAsturias ? `${ASTURIAS_REGION} · ${selectedCity}` : selectedCity}
        onChangeCity={() => setCitySelectorOpen(true)}
        cityTabs={renderAsturiasSwitcher()}
        recommendations={selectedCity ? recommendations.filter((m) => canonicalCity(m.city) === selectedCity) : recommendations}
        recommendationsConfigured={recommendationsConfigured}
        joinedIds={joinedIds}
        getImage={getMatchCardImage}
        onOpenMatch={(m) => navigation.navigate('Match', { matchId: m.id })}
        onOpenPreferences={() => navigation.navigate('MatchPreferences')}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    </ScreenBackdrop>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing(2),
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing(3),
  },
  citySelectorFull: {
    flex: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: spacing(1),
  },
  citySelectorGrid: {
    gap: spacing(1.2),
  },
  citySelectorCard: {
    minHeight: 84,
    backgroundColor: 'rgba(20,20,24,0.55)',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.large,
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(2),
  },
  citySelectorCardActive: {
    backgroundColor: 'rgba(255,90,0,0.16)',
    borderColor: colors.orange,
  },
  citySelectorCardTitle: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '900',
  },
  citySelectorCardTitleActive: {
    color: colors.white,
  },
  citySelectorCardMeta: {
    color: '#999',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 5,
  },
  citySelectorCardMetaActive: {
    color: colors.orange,
  },
  citySwitcher: {
    flexDirection: 'row',
    marginBottom: spacing(1.5),
    padding: 4,
    gap: 4,
    backgroundColor: 'rgba(17,21,27,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
  },
  citySwitcherOption: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing(1),
    borderRadius: 999,
  },
  citySwitcherOptionActive: {
    backgroundColor: colors.orange,
  },
  citySwitcherText: {
    color: '#9f9f9f',
    fontSize: 14,
    fontWeight: '800',
  },
  citySwitcherTextActive: {
    color: colors.white,
    fontWeight: '900',
  },
  loadingText: {
    color: colors.gray,
    marginTop: spacing(1),
  },
});
