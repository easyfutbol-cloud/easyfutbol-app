import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { api } from '../api/client';
import CommunityWrappedShareModal from '../components/wrapped/CommunityWrappedShareCard';
import {
  Avatar, Big, Eyebrow, Huge, LinkButton, MonthBars, PeopleList, Pill, ShareButton, StatRow, StoryPlayer, TONES,
  WrappedLoading, capitalize, dateLabel, firstName, fmt, plural, useTone, wrappedStyles,
} from '../components/wrapped/WrappedStories';
import { WRAPPED_YEAR } from '../utils/wrapped';

const LEADER_SLIDES = [
  { key: 'goals', eyebrow: 'LOS GOLEADORES', title: (p) => `${firstName(p.name)}, pichichi del año`, unit: ['gol', 'goles'] },
  { key: 'assists', eyebrow: 'LOS ASISTENTES', title: (p) => `${firstName(p.name)} repartió juego`, unit: ['asistencia', 'asistencias'] },
  { key: 'mvps', eyebrow: 'LOS MVP', title: (p) => `${firstName(p.name)}, el más votado`, unit: ['vez MVP', 'veces MVP'] },
  { key: 'matches', eyebrow: 'LOS FIJOS', title: (p) => `${firstName(p.name)} no faltó nunca`, unit: ['partido', 'partidos'] },
  { key: 'saves', eyebrow: 'LOS PORTEROS', title: (p) => `${firstName(p.name)} lo paró todo`, unit: ['parada', 'paradas'], note: 'Paradas apuntadas desde octubre.' },
  { key: 'win_rate', eyebrow: 'LOS GANADORES', title: (p) => `Con ${firstName(p.name)} se gana`, label: (p) => `${p.value}% de ${p.matches}`, note: 'Mínimo 10 partidos con resultado.' },
];

function Record({ icon, title, detail, url }) {
  const tone = useTone();
  return (
    <View style={[styles.record, { backgroundColor: tone.soft }]}>
      {url !== undefined ? <Avatar url={url} size={44} /> : <Text style={styles.recordIcon}>{icon}</Text>}
      <View style={{ flex: 1 }}>
        <Text style={styles.recordTitle} numberOfLines={2}>{title}</Text>
        <Text style={styles.recordDetail} numberOfLines={2}>{detail}</Text>
      </View>
    </View>
  );
}

function Duo({ a, b }) {
  const tone = useTone();
  return (
    <View style={styles.duo}>
      <Avatar url={a.avatar_url} size={96} style={[styles.duoAvatar, { borderColor: tone.accent }]} />
      <Avatar url={b.avatar_url} size={96} style={[styles.duoAvatar, { borderColor: tone.accent, marginLeft: -24 }]} />
    </View>
  );
}

function SedeChips({ options, selected, onSelect }) {
  return (
    <View style={styles.chips}>
      {[{ location_id: null, name: 'Toda la comunidad' }, ...options].map((option) => {
        const active = (option.location_id || null) === (selected || null);
        return (
          <TouchableOpacity
            key={option.location_id || 'all'}
            onPress={() => !active && onSelect(option.location_id || null)}
            style={[styles.chip, active && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.name}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Pantallas de la comunidad. Las que no tienen datos no salen. Los tonos
// alternan solos naranja/negro.
function buildSlides(data, { sedeName, sedeOptions, locationId, onSede, onShare, onMine }) {
  const t = data.totals;
  const slides = [];
  const where = sedeName ? `EasyFutbol ${sedeName}` : 'la comunidad';

  slides.push({
    key: 'intro',
    body: (
      <>
        <Image source={TONES.orange.logo} style={wrappedStyles.introLogo} resizeMode="contain" />
        <Eyebrow>EASYFUTBOL WRAPPED</Eyebrow>
        <Big style={{ fontSize: 60 }}>El {data.year} de {where}</Big>
        <Text style={wrappedStyles.lead}>Todo lo que hemos jugado juntos desde que estrenamos la app en abril.</Text>
      </>
    ),
  });

  if (!t.matches) {
    slides.push({
      key: 'empty',
      body: (
        <>
          <Eyebrow>ESTE AÑO</Eyebrow>
          <Big>Aquí todavía no se ha jugado</Big>
          <Text style={wrappedStyles.lead}>En cuanto haya partidos con acta, este resumen se llenará.</Text>
        </>
      ),
    });
  } else {
    slides.push({
      key: 'matches',
      body: (
        <>
          <Eyebrow>ESTE AÑO HEMOS JUGADO</Eyebrow>
          <Huge>{fmt(t.matches)}</Huge>
          <Big style={{ fontSize: 40 }}>partidos</Big>
          <Text style={wrappedStyles.lead}>
            {plural(t.hours, 'hora', 'horas')} de fútbol{t.fields > 1 ? ` en ${t.fields} campos` : ''}.
            {data.first_match ? ` El primero, el ${dateLabel(data.first_match.starts_at)}${data.first_match.field_name ? ` en ${data.first_match.field_name}` : ''}.` : ''}
          </Text>
        </>
      ),
    });

    slides.push({
      key: 'players',
      body: (
        <>
          <Eyebrow>Y LO HEMOS HECHO</Eyebrow>
          <Huge>{fmt(t.players)}</Huge>
          <Big style={{ fontSize: 40 }}>jugadores distintos</Big>
          <StatRow items={[
            { label: 'Nuevos', value: t.new_players, note: 'primer partido' },
            { label: 'Por partido', display: String(t.avg_players_per_match).replace('.', ','), note: 'de media' },
          ]} />
          {t.new_players ? <Text style={wrappedStyles.small}>{plural(t.new_players, 'jugador jugó', 'jugadores jugaron')} su primer partido con nosotros.</Text> : null}
        </>
      ),
    });

    if (data.best_month && data.months.length > 1) {
      const m = data.best_month;
      slides.push({
        key: 'months',
        body: (
          <>
            <Eyebrow>EL MES CON MÁS FÚTBOL</Eyebrow>
            <Big style={{ fontSize: 60 }}>{capitalize(m.label)}</Big>
            <Text style={wrappedStyles.lead}>
              {plural(m.matches, 'partido', 'partidos')}, {plural(m.players, 'jugador', 'jugadores')} y {plural(m.goals, 'gol', 'goles')}.
              {m.new_players ? ` ${plural(m.new_players, 'debutó', 'debutaron')}.` : ''}
            </Text>
            <MonthBars months={data.months} best={m} />
          </>
        ),
      });
    }

    slides.push({
      key: 'numbers',
      body: (
        <>
          <Eyebrow>ENTRE TODOS</Eyebrow>
          <Big>{plural(t.goals, 'gol', 'goles')}</Big>
          <StatRow items={[{ label: 'Goles', value: t.goals }, { label: 'Asistencias', value: t.assists }]} />
          <StatRow items={[
            { label: 'Paradas', value: t.saves, note: 'desde octubre' },
            { label: 'MVP', value: t.mvps },
          ]} />
        </>
      ),
    });

    const h = data.habits;
    if (h.favorite_weekday) {
      slides.push({
        key: 'habits',
        body: (
          <>
            <Eyebrow>NUESTRAS COSTUMBRES</Eyebrow>
            <Big>Somos de {h.favorite_weekday.day}{h.favorite_hour ? ` a las ${h.favorite_hour.hour}:00` : ''}</Big>
            <Text style={wrappedStyles.lead}>{plural(h.favorite_weekday.count, 'partido', 'partidos')} en {h.favorite_weekday.day}.</Text>
            {h.top_fields.length ? (
              <View style={{ marginTop: 18, gap: 10 }}>
                {h.top_fields.map((field, index) => (
                  <Record key={field.name} icon={['🥇', '🥈', '🥉'][index]} title={field.name} detail={plural(field.matches, 'partido', 'partidos')} />
                ))}
              </View>
            ) : null}
          </>
        ),
      });
    }

    if (!locationId && data.sedes.length > 1) {
      slides.push({
        key: 'sedes',
        body: (
          <>
            <Eyebrow>NUESTRAS SEDES</Eyebrow>
            <Big style={{ fontSize: 40 }}>{data.sedes.length} ciudades, un mismo balón</Big>
            {data.sedes.map((sede) => (
              <StatRow key={sede.location_id} items={[
                { label: sede.name, value: sede.matches, note: 'partidos' },
                { label: 'Jugadores', value: sede.players },
              ]} />
            ))}
          </>
        ),
      });
    }

    const c = data.colors;
    if (c.white + c.black > 0) {
      const leader = c.white === c.black ? null : c.white > c.black ? 'los Blancos' : 'los Negros';
      slides.push({
        key: 'colors',
        body: (
          <>
            <Eyebrow>BLANCOS CONTRA NEGROS</Eyebrow>
            <Big style={{ fontSize: 40 }}>{leader ? `Este año mandan ${leader}` : 'Empate técnico'}</Big>
            <View style={wrappedStyles.score}>
              <Text style={wrappedStyles.scoreTeam}>Blancos</Text>
              <Text style={wrappedStyles.scoreValue}>{fmt(c.white)} - {fmt(c.black)}</Text>
              <Text style={wrappedStyles.scoreTeam}>Negros</Text>
            </View>
            {c.draw ? <Text style={wrappedStyles.small}>Y {plural(c.draw, 'empate', 'empates')}.</Text> : null}
          </>
        ),
      });
    }

    LEADER_SLIDES.forEach((def) => {
      const list = data.leaders[def.key] || [];
      if (!list.length) return;
      slides.push({
        key: `leaders-${def.key}`,
        body: (
          <>
            <Eyebrow>{def.eyebrow}</Eyebrow>
            <Big style={{ fontSize: 34 }}>{def.title(list[0])}</Big>
            <PeopleList people={list} label={def.label || ((p) => plural(p.value, def.unit[0], def.unit[1]))} />
            {def.note ? <Text style={wrappedStyles.small}>{def.note}</Text> : null}
          </>
        ),
      });
    });

    const r = data.records;
    const records = [
      r.most_goals_in_match ? { key: 'single', url: r.most_goals_in_match.avatar_url, title: `${plural(r.most_goals_in_match.value, 'gol', 'goles')} en un partido`, detail: `${r.most_goals_in_match.name} · ${dateLabel(r.most_goals_in_match.starts_at)}` } : null,
      r.wildest_match ? { key: 'wild', icon: '🔥', title: `El partidazo: ${plural(r.wildest_match.goals, 'gol', 'goles')}`, detail: `${capitalize(dateLabel(r.wildest_match.starts_at, { weekday: 'long', day: 'numeric', month: 'long' }))}${r.wildest_match.field_name ? ` · ${r.wildest_match.field_name}` : ''}` } : null,
      r.best_win_streak ? { key: 'streak', url: r.best_win_streak.avatar_url, title: `${plural(r.best_win_streak.value, 'victoria', 'victorias')} seguidas`, detail: r.best_win_streak.name } : null,
      r.best_week_streak ? { key: 'iron', url: r.best_week_streak.avatar_url, title: `${r.best_week_streak.value} semanas seguidas jugando`, detail: `${r.best_week_streak.name}, el incombustible` } : null,
    ].filter(Boolean);
    if (records.length) {
      slides.push({
        key: 'records',
        body: (
          <>
            <Eyebrow>LOS RÉCORDS DEL AÑO</Eyebrow>
            <Big style={{ fontSize: 40 }}>Para la historia</Big>
            <View style={{ marginTop: 18, gap: 10 }}>
              {records.map(({ key, ...record }) => <Record key={key} {...record} />)}
            </View>
          </>
        ),
      });
    }

    const duo = data.duos[0];
    const link = data.connections[0];
    if (duo || link) {
      slides.push({
        key: 'duos',
        body: (
          <>
            <Eyebrow>{duo ? 'LA PAREJA DEL AÑO' : 'LA CONEXIÓN DEL AÑO'}</Eyebrow>
            {duo ? (
              <>
                <Duo a={duo.players[0]} b={duo.players[1]} />
                <Big style={{ fontSize: 36 }}>{firstName(duo.players[0].name)} y {firstName(duo.players[1].name)}</Big>
                <Text style={wrappedStyles.lead}>{plural(duo.count, 'partido', 'partidos')} en el mismo equipo.</Text>
              </>
            ) : null}
            {link ? (
              <View style={{ marginTop: 18, gap: 10 }}>
                {data.connections.slice(0, 3).map((item) => (
                  <Record
                    key={`${item.assister.user_id}-${item.scorer.user_id}`}
                    url={item.scorer.avatar_url}
                    title={`${firstName(item.assister.name)} → ${firstName(item.scorer.name)}`}
                    detail={`${plural(item.count, 'gol', 'goles')} asistidos`}
                  />
                ))}
              </View>
            ) : null}
          </>
        ),
      });
    }

    if (data.you) {
      const y = data.you;
      slides.push({
        key: 'you',
        body: (
          <>
            <Eyebrow>Y TÚ, EN TODO ESTO</Eyebrow>
            <Huge>{fmt(y.matches)}</Huge>
            <Big style={{ fontSize: 34 }}>de los {fmt(t.matches)} partidos llevaban tu nombre</Big>
            <StatRow items={[
              { label: 'Tus goles', value: y.goals, note: `${String(y.share_of_goals).replace('.', ',')}% del total` },
              { label: 'Puesto', display: `${y.rank}º`, note: `de ${fmt(y.total)}` },
            ]} />
            {y.top_percent <= 50 ? <Pill>Top {y.top_percent}% de jugadores más activos</Pill> : null}
          </>
        ),
      });
    }
  }

  slides.push({
    key: 'final', final: true,
    body: (
      <>
        <Eyebrow>GRACIAS POR JUGAR</Eyebrow>
        <Big style={{ fontSize: 48 }}>Nos vemos en el campo en {data.year + 1}</Big>
        {sedeOptions.length > 1 ? <SedeChips options={sedeOptions} selected={locationId} onSelect={onSede} /> : null}
        {t.matches ? <ShareButton label="Compartir el año" onPress={onShare} /> : null}
        <LinkButton label="Ver mi año" onPress={onMine} />
      </>
    ),
  });

  return slides.map((slide, index) => ({ ...slide, tone: index % 2 ? 'black' : 'orange' }));
}

export default function CommunityWrappedScreen({ navigation, route }) {
  const year = route?.params?.year || WRAPPED_YEAR;
  const [locationId, setLocationId] = useState(route?.params?.locationId || null);
  const [sedeOptions, setSedeOptions] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [shareVisible, setShareVisible] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setData(null);
    try {
      const params = locationId ? { year, location_id: locationId } : { year };
      const res = await api.get('/stats/community/wrapped', { params });
      const next = res.data?.data || null;
      setData(next);
      // Las sedes para cambiar de vista salen del resumen de toda la comunidad.
      if (!locationId && next?.sedes?.length) {
        setSedeOptions(next.sedes.filter((sede) => sede.location_id).map(({ location_id, name }) => ({ location_id, name })));
      }
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo preparar el resumen de la comunidad');
    }
  }, [year, locationId]);

  useEffect(() => { load(); }, [load]);

  const sedeName = locationId ? (sedeOptions.find((sede) => sede.location_id === locationId)?.name || data?.sedes?.[0]?.name || null) : null;

  const slides = useMemo(() => (data ? buildSlides(data, {
    sedeName,
    sedeOptions,
    locationId,
    onSede: setLocationId,
    onShare: () => setShareVisible(true),
    onMine: () => navigation.replace('Wrapped', { year }),
  }) : []), [data, sedeName, sedeOptions, locationId, navigation, year]);

  if (!data) {
    return <WrappedLoading error={error} onRetry={load} onClose={() => navigation.goBack()} text={`Preparando el ${year} de la comunidad…`} />;
  }

  return (
    <StoryPlayer key={locationId || 'all'} slides={slides} year={data.year} onClose={() => navigation.goBack()}>
      <CommunityWrappedShareModal visible={shareVisible} onClose={() => setShareVisible(false)} data={data} sedeName={sedeName} />
    </StoryPlayer>
  );
}

const styles = StyleSheet.create({
  record: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  recordIcon: { fontSize: 30, width: 44, textAlign: 'center' },
  recordTitle: { color: '#fff', fontSize: 17, fontWeight: '900' },
  recordDetail: { color: 'rgba(255,255,255,.78)', fontSize: 13, fontWeight: '700', marginTop: 2, textTransform: 'none' },
  duo: { flexDirection: 'row', marginVertical: 18 },
  duoAvatar: { borderWidth: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 24 },
  chip: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,.6)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  chipTextActive: { color: '#C24400' },
});
