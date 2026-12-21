// Enlace público de un partido (/partido/<id>). WhatsApp solo convierte en
// pulsable un enlace http(s): se comparte este, la vista previa enseña día, hora,
// campo y plazas libres, y el botón abre el partido en la app. No enseña quién
// está apuntado. Los partidos privados no tienen enlace.
// La página va montada en la raíz (sin /api), igual que /liga/<código>; las
// mediciones que manda la app van en matchLinkApi, montado en /api.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../config/db.js';
import { requireAuth } from '../middlewares/auth.js';
import { PUBLIC_LINK_BASE } from '../services/profileShareService.js';
import { describeMatchLink, isAppLinkEvent, isBotUserAgent } from '../services/matchLinkRules.js';

const router = Router();
export const matchLinkApi = Router();

const STORE_URL = 'https://easyfutbol.es';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const positiveId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

async function loadPublicMatch(id) {
  const [[row]] = await pool.query(
    `SELECT m.id, m.title, m.starts_at, m.status, m.city, COALESCE(m.is_private, 0) AS is_private,
            f.name AS field_name, f.image_url AS field_image_url, l.name AS location_name,
            (m.capacity - m.spots_taken - (SELECT COUNT(*) FROM match_waitlist mw
               WHERE mw.match_id = m.id AND mw.status = 'offered' AND mw.offer_expires_at > NOW())) AS spots_remaining
     FROM matches m
     JOIN fields f ON f.id = m.field_id
     LEFT JOIN locations l ON l.id = m.location_id
     WHERE m.id = ?`,
    [id]
  );
  if (!row || Number(row.is_private) === 1) return null;
  return row;
}

const page = ({ title, head = '', body }) => `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
${head}
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#0a0a0a; color:#fff; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; padding:20px; box-sizing:border-box; }
  .card { width:100%; max-width:380px; text-align:center; background:#15171c; border:1px solid #252830; border-radius:28px; padding:30px 22px; box-sizing:border-box; }
  .ball { font-size:50px; }
  .eyebrow { margin-top:8px; color:#ff7a32; font-size:11px; font-weight:800; letter-spacing:2.5px; }
  h1 { font-size:24px; margin:8px 0 0; }
  .when { margin-top:12px; font-size:16px; font-weight:700; }
  .place { color:#aaa; font-size:14px; margin-top:4px; }
  .status { display:inline-block; margin-top:16px; padding:6px 12px; border-radius:999px; color:#ff7a32; border:1px solid rgba(255,90,0,.45); font-size:13px; font-weight:800; }
  .status.closed { color:#aaa; border-color:#333; }
  a.button { display:block; margin-top:22px; background:#ff5a00; color:#fff; text-decoration:none; font-weight:800; padding:15px 22px; border-radius:14px; }
  a.secondary { display:block; margin-top:12px; color:#ff7a32; text-decoration:none; font-weight:700; font-size:14px; }
</style>
</head>
<body>
${body}
</body>
</html>`;

router.get('/partido/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const notFound = () => res.status(404).set('Content-Type', 'text/html; charset=utf-8').send(page({
    title: 'Partido no encontrado · EasyFutbol',
    body: `<div class="card"><div class="ball">⚽</div><h1>Partido no encontrado</h1><p style="color:#aaa">Este enlace ya no es válido.</p><a class="button" href="easyfutbol://">Ver partidos en la app</a><a class="secondary" href="${STORE_URL}">¿No tienes la app? Descárgala</a></div>`,
  }));
  if (!id) return notFound();

  try {
    const row = await loadPublicMatch(id);
    if (!row) return notFound();
    const link = describeMatchLink(row);

    if (!isBotUserAgent(req.get('user-agent'))) {
      pool.query("INSERT INTO match_link_events (match_id, event) VALUES (?, 'open')", [id])
        .catch((error) => console.error('[GET /partido/:id] open', error));
    }

    const url = `${PUBLIC_LINK_BASE}/partido/${id}`;
    const appUrl = ['open', 'full'].includes(link.state) ? `easyfutbol://partido/${id}?src=link` : 'easyfutbol://';
    const image = row.field_image_url
      ? (/^https?:\/\//i.test(row.field_image_url) ? row.field_image_url : `${PUBLIC_LINK_BASE}${row.field_image_url.startsWith('/') ? '' : '/'}${row.field_image_url}`)
      : null;
    const description = [[link.when, link.place].filter(Boolean).join(' · '), link.status].filter(Boolean).join('. ');
    const head = [
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="EasyFutbol">',
      `<meta property="og:title" content="${escapeHtml(`⚽ ${link.title}`)}">`,
      `<meta property="og:description" content="${escapeHtml(description)}">`,
      `<meta property="og:url" content="${escapeHtml(url)}">`,
      image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
      `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    ].filter(Boolean).join('\n');

    res.set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'no-store').send(page({
      title: `${link.title} · EasyFutbol`,
      head,
      body: `<div class="card">
  <div class="ball">⚽</div>
  <div class="eyebrow">PARTIDO · EASYFUTBOL</div>
  <h1>${escapeHtml(link.title)}</h1>
  ${link.when ? `<div class="when">${escapeHtml(link.when)}</div>` : ''}
  ${link.place ? `<div class="place">${escapeHtml(link.place)}</div>` : ''}
  <div class="status${['open', 'full'].includes(link.state) ? '' : ' closed'}">${escapeHtml(link.status)}</div>
  <a class="button" href="${escapeHtml(appUrl)}">${escapeHtml(link.button)}</a>
  <a class="secondary" href="${STORE_URL}">¿No tienes la app? Descárgala</a>
</div>`,
    }));
  } catch (error) {
    console.error('[GET /partido/:id]', error);
    res.status(500).send('No se pudo cargar el partido');
  }
});

const eventLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, msg: 'Demasiadas solicitudes. Prueba de nuevo en unos minutos.' },
});

/** POST /api/matches/:id/link-events — body { event: share | app_open | booking }. Solo mide, nunca falla para el jugador. */
matchLinkApi.post('/matches/:id/link-events', requireAuth, eventLimiter, async (req, res) => {
  const id = positiveId(req.params.id);
  const event = req.body?.event;
  if (!id || !isAppLinkEvent(event)) return res.status(400).json({ ok: false, msg: 'Evento inválido' });
  try {
    const [[match]] = await pool.query('SELECT COALESCE(is_private, 0) AS is_private FROM matches WHERE id = ?', [id]);
    if (!match || Number(match.is_private) === 1) return res.status(404).json({ ok: false, msg: 'Partido no encontrado' });
    await pool.query('INSERT INTO match_link_events (match_id, user_id, event) VALUES (?, ?, ?)', [id, req.user.id, event]);
    return res.json({ ok: true, url: `${PUBLIC_LINK_BASE}/partido/${id}` });
  } catch (error) {
    console.error('[POST /matches/:id/link-events]', error);
    return res.status(500).json({ ok: false, msg: 'No se pudo registrar' });
  }
});

export default router;
