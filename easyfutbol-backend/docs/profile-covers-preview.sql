-- Solo lectura: cuántos jugadores tendrían ya cada portada de reto.
-- Sirve para ajustar los objetivos de profileCoverRules.js antes de lanzar.
-- (La racha de 8 semanas se calcula en código y no sale aquí.)
SELECT
  COUNT(*)                         AS jugadores_con_partidos,
  SUM(matches_played >= 10)        AS vestuario_10_partidos,
  SUM(matches_played >= 50)        AS veterano_50_partidos,
  SUM(goals >= 25)                 AS goleador_25_goles,
  SUM(assists >= 20)               AS asistente_20_asist,
  SUM(saves >= 40)                 AS muralla_40_paradas,
  SUM(mvp_count >= 5)              AS mvp_5
FROM (
  SELECT user_id, COUNT(*) AS matches_played, COALESCE(SUM(goals),0) AS goals,
         COALESCE(SUM(assists),0) AS assists, COALESCE(SUM(saves),0) AS saves,
         COALESCE(SUM(is_mvp),0) AS mvp_count
  FROM match_player_stats GROUP BY user_id
) t;

SELECT COUNT(DISTINCT user_id) AS premio_semanal FROM weekly_awards;
