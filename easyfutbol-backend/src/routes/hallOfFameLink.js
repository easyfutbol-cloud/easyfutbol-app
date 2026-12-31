// Página puente del enlace del Hall of Fame (/hall-of-fame). WhatsApp e
// Instagram solo convierten en pulsable un enlace http(s): se comparte este y
// el botón abre la app directamente en el Hall of Fame. No enseña nombres,
// solo cuántos jugadores han entrado. Montado en la raíz (sin /api), igual
// que /jugador/<slug> y /liga/<código>.
import { Router } from 'express';
import { listHallOfFameMembers } from '../services/hallOfFameService.js';
import { HOF_SEASONS } from '../services/weeklyCardRules.js';
import { PUBLIC_LINK_BASE } from '../services/profileShareService.js';

const router = Router();

const STORE_URL = 'https://easyfutbol.es';
const APP_URL = 'easyfutbol://hall-of-fame';
const TITLE = 'Hall of Fame · EasyFutbol';
const DESCRIPTION = 'Los récords de EasyFutbol y los jugadores que han hecho historia.';

router.get('/hall-of-fame', async (req, res) => {
  let members = 0;
  try {
    // Quien ha entrado en cualquier temporada, sin repetir
    const ids = new Set();
    for (const { year } of HOF_SEASONS) for (const m of await listHallOfFameMembers({ year })) ids.add(m.user_id);
    members = ids.size;
  } catch (error) {
    console.error('[GET /hall-of-fame]', error);
  }
  const summary = members ? `${members} ${members === 1 ? 'jugador ha' : 'jugadores han'} entrado ya.` : '';
  const head = [
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${TITLE}">`,
    `<meta property="og:description" content="${DESCRIPTION}${summary ? ` ${summary}` : ''}">`,
    `<meta property="og:url" content="${PUBLIC_LINK_BASE}/hall-of-fame">`,
    '<meta name="twitter:card" content="summary">',
  ].join('\n');

  res.set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'public, max-age=300').send(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
${head}
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#0a0a0a; color:#fff; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; padding:20px; box-sizing:border-box; }
  .card { width:100%; max-width:380px; text-align:center; background:linear-gradient(160deg,#1d1a12,#0d0c09); border:1px solid #5a4a22; border-radius:28px; padding:32px 22px; box-sizing:border-box; }
  .trophy { font-size:56px; }
  .eyebrow { margin-top:10px; color:#d9b45a; font-size:11px; font-weight:800; letter-spacing:3px; }
  h1 { font-size:30px; margin:6px 0 0; color:#f3d98b; font-family:Georgia,'Times New Roman',serif; }
  p { color:#b9b2a0; font-size:14px; line-height:1.5; }
  .count { color:#f3d98b; font-weight:800; }
  a.button { display:block; margin-top:22px; background:linear-gradient(90deg,#c9a14a,#f3d98b,#c9a14a); color:#1a1408; text-decoration:none; font-weight:900; padding:14px 22px; border-radius:14px; }
  a.secondary { display:block; margin-top:12px; color:#ff7a32; text-decoration:none; font-weight:700; font-size:14px; }
</style>
</head>
<body>
<div class="card">
  <div class="trophy">🏆</div>
  <div class="eyebrow">LEYENDAS · EASYFUTBOL</div>
  <h1>Hall of Fame</h1>
  <p>${DESCRIPTION}</p>
  ${summary ? `<p class="count">${summary}</p>` : ''}
  <a class="button" href="${APP_URL}">Ver el Hall of Fame en la app</a>
  <a class="secondary" href="${STORE_URL}">¿No tienes la app? Descárgala</a>
</div>
</body>
</html>`);
});

export default router;
