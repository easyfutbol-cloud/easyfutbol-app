import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { api } from '../api/client';
import WrappedShareModal from '../components/wrapped/WrappedShareCard';
import {
  Avatar, Big, Eyebrow, Huge, LinkButton, MonthBars, PeopleList, Pill, ShareButton, StatRow, StoryPlayer, TONES,
  WrappedLoading, capitalize, dateLabel, firstName, fmt, plural, wrappedStyles as styles,
} from '../components/wrapped/WrappedStories';
import { WRAPPED_YEAR } from '../utils/wrapped';

const RESULT_LABEL = { win: 'Victoria', loss: 'Derrota', draw: 'Empate' };
const TEAM_LABEL = { white: 'Blancos', black: 'Negros' };

// Lista de pantallas según los datos: las que no tienen nada que contar no
// salen (p. ej. némesis si nunca perdiste, paradas si nunca hiciste ninguna).
function buildSlides(data, { onShare, onCommunity }) {
  const t = data.totals;
  const p = data.people;
  const slides = [];
  const player = firstName(data.player?.name);

  slides.push({
    key: 'intro', tone: 'orange',
    body: (
      <>
        <Image source={TONES.orange.logo} style={styles.introLogo} resizeMode="contain" />
        <Eyebrow>EASYFUTBOL WRAPPED</Eyebrow>
        <Big style={{ fontSize: 64 }}>Tu {data.year} en el campo</Big>
        <Text style={styles.lead}>{player}, repasamos todo lo que has jugado desde que estrenamos la app en abril.</Text>
      </>
    ),
  });

  if (!t.matches) {
    slides.push({
      key: 'empty', tone: 'black',
      body: (
        <>
          <Eyebrow>ESTE AÑO</Eyebrow>
          <Big>Aún no has jugado con la app</Big>
          <Text style={styles.lead}>Apúntate a un partido y el año que viene este resumen será tuyo.</Text>
        </>
      ),
    });
    return slides;
  }

  slides.push({
    key: 'matches', tone: 'black',
    body: (
      <>
        <Eyebrow>HAS JUGADO</Eyebrow>
        <Huge>{fmt(t.matches)}</Huge>
        <Big style={{ fontSize: 40 }}>{t.matches === 1 ? 'partido' : 'partidos'}</Big>
        <Text style={styles.lead}>
          {fmt(t.hours)} horas de fútbol{data.first_match ? `. Empezaste el ${dateLabel(data.first_match.starts_at)}${data.first_match.field_name ? ` en ${data.first_match.field_name}` : ''}.` : '.'}
        </Text>
        {data.ranking?.top_percent && data.ranking.top_percent <= 50 ? (
          <Pill>Estás en el top {data.ranking.top_percent}% de jugadores más activos</Pill>
        ) : null}
      </>
    ),
  });

  slides.push({
    key: 'numbers', tone: 'orange',
    body: (
      <>
        <Eyebrow>TUS NÚMEROS</Eyebrow>
        <Big>{t.goal_contributions ? `${plural(t.goal_contributions, 'gol', 'goles')} con tu firma` : 'Lo tuyo es hacer equipo'}</Big>
        <StatRow items={[{ label: 'Goles', value: t.goals }, { label: 'Asistencias', value: t.assists }]} />
        <StatRow items={[
          { label: 'Paradas', value: t.saves, note: 'desde octubre' },
          { label: 'Veces MVP', value: t.mvps },
        ]} />
      </>
    ),
  });

  if (t.wins + t.draws + t.losses > 0) {
    slides.push({
      key: 'record', tone: 'black',
      body: (
        <>
          <Eyebrow>TU BALANCE</Eyebrow>
          <Huge>{t.win_rate}%</Huge>
          <Big style={{ fontSize: 34 }}>de partidos ganados</Big>
          <StatRow items={[{ label: 'Victorias', value: t.wins }, { label: 'Empates', value: t.draws }, { label: 'Derrotas', value: t.losses }]} />
          {data.streaks.best_win_streak >= 2 ? (
            <Text style={styles.lead}>Tu mejor racha: {plural(data.streaks.best_win_streak, 'victoria', 'victorias')} seguidas.</Text>
          ) : null}
        </>
      ),
    });
  }

  if (data.best_month && data.months.length > 1) {
    const m = data.best_month;
    slides.push({
      key: 'month', tone: 'orange',
      body: (
        <>
          <Eyebrow>TU MEJOR MES</Eyebrow>
          <Big style={{ fontSize: 60 }}>{capitalize(m.label)}</Big>
          <Text style={styles.lead}>
            {plural(m.matches, 'partido', 'partidos')}, {plural(m.goals, 'gol', 'goles')} y {plural(m.assists, 'asistencia', 'asistencias')}{m.wins ? `, con ${plural(m.wins, 'victoria', 'victorias')}` : ''}.
          </Text>
          <MonthBars months={data.months} best={m} />
        </>
      ),
    });
  }

  if (data.best_match) {
    const b = data.best_match;
    const lines = [
      b.goals ? plural(b.goals, 'gol', 'goles') : null,
      b.assists ? plural(b.assists, 'asistencia', 'asistencias') : null,
      b.saves ? plural(b.saves, 'parada', 'paradas') : null,
    ].filter(Boolean);
    slides.push({
      key: 'best-match', tone: 'black',
      body: (
        <>
          <Eyebrow>TU MEJOR PARTIDO</Eyebrow>
          <Big>{capitalize(dateLabel(b.starts_at, { weekday: 'long', day: 'numeric', month: 'long' }))}</Big>
          {b.field_name ? <Text style={styles.lead}>{b.field_name}</Text> : null}
          {b.score ? (
            <View style={styles.score}>
              <Text style={styles.scoreTeam}>Blancos</Text>
              <Text style={styles.scoreValue}>{b.score.white} - {b.score.black}</Text>
              <Text style={styles.scoreTeam}>Negros</Text>
            </View>
          ) : null}
          <View style={styles.tags}>
            {b.result ? <View style={styles.tag}><Text style={styles.tagText}>{RESULT_LABEL[b.result]}{b.team ? ` con los ${TEAM_LABEL[b.team]}` : ''}</Text></View> : null}
            {b.is_mvp ? <View style={[styles.tag, styles.tagGold]}><Text style={styles.tagText}>⭐ MVP</Text></View> : null}
          </View>
          {lines.length ? <Big style={{ fontSize: 34, marginTop: 18 }}>{lines.join(' · ')}</Big> : null}
        </>
      ),
    });
  }

  const h = data.habits;
  if (h.favorite_weekday || h.favorite_field) {
    slides.push({
      key: 'habits', tone: 'orange',
      body: (
        <>
          <Eyebrow>TUS COSTUMBRES</Eyebrow>
          {h.favorite_weekday ? <Big>Eres de {h.favorite_weekday.day}{h.favorite_hour ? ` a las ${h.favorite_hour.hour}:00` : ''}</Big> : null}
          {h.favorite_field ? <Text style={styles.lead}>Tu campo: {h.favorite_field.name} ({plural(h.favorite_field.count, 'partido', 'partidos')}){h.distinct_fields > 1 ? `. Has pisado ${h.distinct_fields} campos distintos.` : '.'}</Text> : null}
          {data.streaks.best_week_streak >= 2 ? (
            <Pill>🔥 {data.streaks.best_week_streak} semanas seguidas jugando</Pill>
          ) : null}
        </>
      ),
    });
  }

  if (p.most_with.length) {
    slides.push({
      key: 'with', tone: 'black',
      body: (
        <>
          <Eyebrow>CON QUIÉN MÁS HAS JUGADO</Eyebrow>
          <Big style={{ fontSize: 34 }}>En tu equipo</Big>
          <PeopleList people={p.most_with} unit={['partido', 'partidos']} />
          {p.distinct_players ? <Text style={styles.small}>Has compartido campo con {fmt(p.distinct_players)} jugadores distintos.</Text> : null}
        </>
      ),
    });
  }

  if (p.most_against.length) {
    slides.push({
      key: 'against', tone: 'orange',
      body: (
        <>
          <Eyebrow>CONTRA QUIÉN MÁS HAS JUGADO</Eyebrow>
          <Big style={{ fontSize: 34 }}>Tus rivales de siempre</Big>
          <PeopleList people={p.most_against} unit={['partido', 'partidos']} />
        </>
      ),
    });
  }

  if (p.best_partners.length) {
    slides.push({
      key: 'partners', tone: 'black',
      body: (
        <>
          <Eyebrow>TUS MEJORES COMPAÑEROS</Eyebrow>
          <Big style={{ fontSize: 34 }}>Con {firstName(p.best_partners[0].name)} se gana</Big>
          <PeopleList people={p.best_partners} unit={['victoria juntos', 'victorias juntos']} />
        </>
      ),
    });
  }

  if (p.nemesis.length) {
    slides.push({
      key: 'nemesis', tone: 'black',
      body: (
        <>
          <Eyebrow>TU NÉMESIS</Eyebrow>
          <Big style={{ fontSize: 40 }}>{firstName(p.nemesis[0].name)} te tiene tomada la medida</Big>
          <PeopleList people={p.nemesis} unit={['derrota', 'derrotas']} />
          {p.victims[0] ? <Text style={styles.small}>Tu venganza: le has ganado {plural(p.victims[0].count, 'vez', 'veces')} a {firstName(p.victims[0].name)}.</Text> : null}
        </>
      ),
    });
  }

  const links = data.goal_links;
  if (links.assisted_you_most || links.you_assisted_most) {
    slides.push({
      key: 'links', tone: 'orange',
      body: (
        <>
          <Eyebrow>TU SOCIO DE GOL</Eyebrow>
          {links.assisted_you_most ? (
            <>
              <Big style={{ fontSize: 36 }}>{firstName(links.assisted_you_most.name)} te dio {plural(links.assisted_you_most.count, 'gol', 'goles')}</Big>
              <PeopleList people={[links.assisted_you_most]} unit={['asistencia', 'asistencias']} />
            </>
          ) : null}
          {links.you_assisted_most ? (
            <Text style={styles.lead}>Y tú le diste {plural(links.you_assisted_most.count, 'gol', 'goles')} a {firstName(links.you_assisted_most.name)}.</Text>
          ) : null}
        </>
      ),
    });
  }

  slides.push({
    key: 'persona', tone: 'orange', final: true,
    body: (
      <>
        <Eyebrow>EN {data.year} HAS SIDO</Eyebrow>
        <Avatar url={data.player?.avatar_url} size={120} style={styles.finalAvatar} />
        <Big style={{ fontSize: 58 }}>{data.persona.title}</Big>
        <Text style={styles.lead}>{data.persona.description}</Text>
        {!data.full ? <Text style={styles.small}>Esto solo acaba de empezar: en {data.year + 1} tu resumen será mucho más grande.</Text> : null}
        <ShareButton label="Compartir mi año" onPress={onShare} />
        <LinkButton label="Ver el año de la comunidad" onPress={onCommunity} />
      </>
    ),
  });

  return slides;
}

export default function WrappedScreen({ navigation, route }) {
  const year = route?.params?.year || WRAPPED_YEAR;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [shareVisible, setShareVisible] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get('/stats/me/wrapped', { params: { year } });
      setData(res.data?.data || null);
    } catch (e) {
      setError(e?.response?.data?.msg || 'No se pudo preparar tu resumen');
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const slides = useMemo(() => (data ? buildSlides(data, {
    onShare: () => setShareVisible(true),
    onCommunity: () => navigation.replace('CommunityWrapped', { year }),
  }) : []), [data, navigation, year]);

  if (!data) {
    return <WrappedLoading error={error} onRetry={load} onClose={() => navigation.goBack()} text={`Preparando tu ${year}…`} />;
  }

  return (
    <StoryPlayer slides={slides} year={data.year} onClose={() => navigation.goBack()}>
      <WrappedShareModal visible={shareVisible} onClose={() => setShareVisible(false)} data={data} />
    </StoryPlayer>
  );
}
