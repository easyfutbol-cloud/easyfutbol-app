import { Router } from 'express';
import { pool } from '../config/db.js';
import { getLineupRecord } from '../services/weeklyLineupService.js';
import { requireAuth } from '../middlewares/auth.js';
import { activePlusSql } from '../services/subscriptionService.js';
import { attachPlusLooks } from '../services/plusLookService.js';
import { getLocationFilter, getPeriodBounds } from '../services/rankingScope.js';
import { getSeasonHighlights } from '../services/seasonHighlightsService.js';
import { getWrapped } from '../services/wrappedService.js';
import { getCommunityWrapped } from '../services/communityWrappedService.js';

const router = Router();

/**
 * Ranking de jugadores
 * Suma goles + asistencias + MVP filtrando por periodo usando la fecha real del partido
 */
router.get('/stats/top-players', async (req, res) => {
  try {
    const { period = 'monthly' } = req.query;
    const locationFilter = getLocationFilter(req.query);

    const bounds = getPeriodBounds(period, req.query.reference_date || req.query.referenceDate);
    const dateWhere = 'AND m.starts_at >= ? AND m.starts_at < ?';

    const sql = `
      SELECT
        u.id,
        u.name,
        u.avatar_url,
        MAX(${activePlusSql('u.id')}) AS is_plus,
        MAX(COALESCE(m.location_id, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 2 ELSE 1 END)) AS location_id,
        MAX(COALESCE(l.name, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'Asturias' ELSE 'Valladolid' END)) AS location_name,
        MAX(COALESCE(l.slug, CASE WHEN LOWER(m.city) IN ('avilés','aviles','oviedo','gijón','gijon','asturias') THEN 'asturias' ELSE 'valladolid' END)) AS location_slug,
        COALESCE(SUM(mps.goals), 0) AS goals,
        COALESCE(SUM(mps.assists), 0) AS assists,
        COALESCE(SUM(mps.is_mvp), 0) AS mvps,
        COALESCE(SUM(mps.goals + mps.assists), 0) AS total,
        COALESCE(SUM(CASE WHEN mps.result = 'win' THEN 1 ELSE 0 END), 0) AS wins,
        COALESCE(SUM(CASE WHEN mps.result = 'loss' THEN 1 ELSE 0 END), 0) AS losses,
        COALESCE(SUM(CASE WHEN mps.result = 'draw' THEN 1 ELSE 0 END), 0) AS draws
      FROM match_player_stats mps
      JOIN users u ON u.id = mps.user_id
      JOIN matches m ON m.id = mps.match_id
      LEFT JOIN locations l ON l.id = m.location_id
      WHERE 1=1
      ${dateWhere}
      ${locationFilter.sql}
      GROUP BY u.id, u.name, u.avatar_url
      HAVING total > 0
      ORDER BY total DESC, goals DESC, mvps DESC
      LIMIT 50
    `;

    const [rows] = await pool.query(sql, [bounds.start, bounds.end, ...locationFilter.params]);
    await attachPlusLooks(pool, rows);

    res.json({
      ok: true,
      period: {
        type: period,
        start: bounds.start,
        end: bounds.end,
      },
      data: rows.map((row) => ({
        ...row,
        is_plus: Boolean(row.is_plus),
        isPlus: Boolean(row.is_plus),
        location_id: Number(row.location_id || 0),
        locationId: Number(row.location_id || 0),
        location_name: row.location_name,
        locationName: row.location_name,
        location_slug: row.location_slug,
        locationSlug: row.location_slug,
        goals: Number(row.goals || 0),
        assists: Number(row.assists || 0),
        mvps: Number(row.mvps || 0),
        total: Number(row.total || 0),
        wins: Number(row.wins || 0),
        losses: Number(row.losses || 0),
        draws: Number(row.draws || 0),
      })),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, msg: 'Error generando ranking' });
  }
});


router.get('/stats/me/month', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;

    const locationFilter = getLocationFilter(req.query);

    const sql = `
      SELECT
        ranked.user_id,
        ranked.goals,
        ranked.assists,
        ranked.total,
        ranked.wins,
        ranked.losses,
        ranked.draws,
        ranked.position
      FROM (
        SELECT
          totals.user_id,
          totals.goals,
          totals.assists,
          totals.total,
          totals.wins,
          totals.losses,
          totals.draws,
          DENSE_RANK() OVER (
            ORDER BY totals.total DESC, totals.goals DESC, totals.assists DESC
          ) AS position
        FROM (
          SELECT
            mps.user_id,
            COALESCE(SUM(mps.goals), 0) AS goals,
            COALESCE(SUM(mps.assists), 0) AS assists,
            COALESCE(SUM(mps.goals + mps.assists), 0) AS total,
            COALESCE(SUM(CASE WHEN mps.result = 'win' THEN 1 ELSE 0 END), 0) AS wins,
            COALESCE(SUM(CASE WHEN mps.result = 'loss' THEN 1 ELSE 0 END), 0) AS losses,
            COALESCE(SUM(CASE WHEN mps.result = 'draw' THEN 1 ELSE 0 END), 0) AS draws
          FROM match_player_stats mps
          JOIN matches m ON m.id = mps.match_id
          WHERE m.starts_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
            AND m.starts_at < DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 1 MONTH), '%Y-%m-01')
            ${locationFilter.sql}
          GROUP BY mps.user_id
          HAVING total > 0
        ) totals
      ) ranked
      WHERE ranked.user_id = ?
    `;

    const [rows] = await pool.query(sql, [...locationFilter.params, userId]);
    const row = rows[0];

    return res.json({
      ok: true,
      goals: Number(row?.goals || 0),
      assists: Number(row?.assists || 0),
      wins: Number(row?.wins || 0),
      losses: Number(row?.losses || 0),
      draws: Number(row?.draws || 0),
      rank: row?.position ? Number(row.position) : null,
    });
  } catch (e) {
    console.error('Error en /stats/me/month:', e);
    return res.status(500).json({
      ok: false,
      msg: 'Error cargando estadísticas mensuales',
    });
  }
});

/** GET /api/stats/me/highlights — tu pareja ideal y en qué estás entre los mejores de tu sede. */
router.get('/stats/me/highlights', requireAuth, async (req, res) => {
  try {
    res.json({ ok: true, data: await getSeasonHighlights(pool, Number(req.user.id)) });
  } catch (e) {
    console.error('Error en /stats/me/highlights:', e);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar lo mejor de tu temporada' });
  }
});

/**
 * GET /api/stats/me/season — totales de toda la vida del jugador (no solo
 * el mes en curso, como /stats/me/month): partidos jugados, goles,
 * asistencias, paradas, veces MVP y récord de victorias/derrotas/empates.
 */
router.get('/stats/me/season', requireAuth, async (req, res) => {
  try {
    const [[row]] = await pool.query(
      `SELECT
         COUNT(*) AS matches_played,
         COALESCE(SUM(mps.goals), 0) AS goals,
         COALESCE(SUM(mps.assists), 0) AS assists,
         COALESCE(SUM(mps.saves), 0) AS saves,
         COALESCE(SUM(mps.is_mvp), 0) AS mvp_count,
         COALESCE(SUM(CASE WHEN mps.result = 'win' THEN 1 ELSE 0 END), 0) AS wins,
         COALESCE(SUM(CASE WHEN mps.result = 'loss' THEN 1 ELSE 0 END), 0) AS losses,
         COALESCE(SUM(CASE WHEN mps.result = 'draw' THEN 1 ELSE 0 END), 0) AS draws
       FROM match_player_stats mps
       WHERE mps.user_id = ?`,
      [req.user.id]
    );

    const matchesPlayed = Number(row?.matches_played || 0);
    const decided = Number(row?.wins || 0) + Number(row?.losses || 0) + Number(row?.draws || 0);
    // Si falla (p. ej. sin las tablas del 8), la temporada se ve igual.
    const weeklyLineup = await getLineupRecord(pool, req.user.id).catch((error) => {
      console.error('[season lineup record]', error?.message || error);
      return null;
    });

    res.json({
      ok: true,
      data: {
        matches_played: matchesPlayed,
        goals: Number(row?.goals || 0),
        assists: Number(row?.assists || 0),
        saves: Number(row?.saves || 0),
        mvp_count: Number(row?.mvp_count || 0),
        wins: Number(row?.wins || 0),
        losses: Number(row?.losses || 0),
        draws: Number(row?.draws || 0),
        weekly_lineup: weeklyLineup,
        win_rate: decided ? Math.round((Number(row.wins || 0) / decided) * 100) : null,
      },
    });
  } catch (e) {
    console.error('Error en /stats/me/season:', e);
    res.status(500).json({ ok: false, msg: 'Error cargando tu temporada' });
  }
});

/**
 * GET /api/stats/me/history — partido a partido, más reciente primero.
 * Query: limit (máx. 50, por defecto 20), offset.
 */
router.get('/stats/me/history', requireAuth, async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const [rows] = await pool.query(
      `SELECT m.id AS match_id, m.title, m.starts_at, m.city, f.name AS field_name,
              mps.goals, mps.assists, mps.saves, CAST(mps.is_mvp AS UNSIGNED) AS is_mvp, mps.result
       FROM match_player_stats mps
       JOIN matches m ON m.id = mps.match_id
       LEFT JOIN fields f ON f.id = m.field_id
       WHERE mps.user_id = ?
       ORDER BY m.starts_at DESC, m.id DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, limit, offset]
    );

    res.json({
      ok: true,
      data: rows.map((r) => ({
        match_id: r.match_id,
        title: r.title,
        starts_at: r.starts_at,
        location: r.field_name || r.city || null,
        goals: Number(r.goals || 0),
        assists: Number(r.assists || 0),
        saves: Number(r.saves || 0),
        is_mvp: Boolean(r.is_mvp),
        result: r.result || null,
      })),
      has_more: rows.length === limit,
    });
  } catch (e) {
    console.error('Error en /stats/me/history:', e);
    res.status(500).json({ ok: false, msg: 'No se pudo cargar tu historial' });
  }
});

/**
 * GET /api/stats/me/wrapped?year=2026 — resumen del año del jugador
 * ("wrapped"): totales, mejor mes y partido, costumbres, con quién y contra
 * quién jugó más, mejores compañeros, némesis y tipo de jugador.
 * Solo partidos jugados en la app (desde abril de 2026).
 */
router.get('/stats/me/wrapped', requireAuth, async (req, res) => {
  try {
    const currentYear = new Date().getUTCFullYear();
    const year = Number(req.query.year) || currentYear;
    if (!Number.isInteger(year) || year < 2026 || year > currentYear) {
      return res.status(400).json({ ok: false, msg: 'Año no válido' });
    }
    const data = await getWrapped(Number(req.user.id), year);
    res.json({ ok: true, data });
  } catch (e) {
    console.error('Error en /stats/me/wrapped:', e);
    res.status(500).json({ ok: false, msg: 'No se pudo preparar tu resumen del año' });
  }
});

/**
 * GET /api/stats/community/wrapped?year=2026&location_id= — resumen del año
 * de toda la comunidad (o de una sede): partidos, jugadores, meses, líderes,
 * récords, parejas, blancos contra negros y el hueco de quien lo mira.
 * Solo partidos jugados en la app (desde abril de 2026).
 */
router.get('/stats/community/wrapped', requireAuth, async (req, res) => {
  try {
    const currentYear = new Date().getUTCFullYear();
    const year = Number(req.query.year) || currentYear;
    if (!Number.isInteger(year) || year < 2026 || year > currentYear) {
      return res.status(400).json({ ok: false, msg: 'Año no válido' });
    }
    const rawLocation = Number(req.query.location_id || 0);
    const locationId = Number.isInteger(rawLocation) && rawLocation > 0 ? rawLocation : null;
    const data = await getCommunityWrapped({ year, userId: Number(req.user.id), locationId });
    res.json({ ok: true, data });
  } catch (e) {
    console.error('Error en /stats/community/wrapped:', e);
    res.status(500).json({ ok: false, msg: 'No se pudo preparar el resumen de la comunidad' });
  }
});

export default router;
