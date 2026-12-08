// Comprueba que toda pantalla a la que se navega existe en el navegador.
// Si se borra o renombra una pantalla y queda un navigate('X') suelto, falla aquí
// en vez de en el móvil de un jugador ("The action 'NAVIGATE' was not handled").
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

const files = [path.join(ROOT, 'App.js'), ...walk(path.join(ROOT, 'src'))];
const sources = files.map((file) => ({ file: path.relative(ROOT, file), text: fs.readFileSync(file, 'utf8') }));

const registered = new Set();
for (const { text } of sources) {
  for (const match of text.matchAll(/<Stack\.Screen\s+name="([A-Za-z]+)"/g)) registered.add(match[1]);
}

// Pantallas del módulo competitivo: el código existe pero nunca se registró en el navegador.
// Se dejan fuera hasta decidir si se activa o se borra.
const KNOWN_UNREGISTERED = new Set(['CompetitiveHistory', 'AdminCompetitiveEvaluation']);

function navigationTargets() {
  const targets = [];
  const patterns = [
    /\b(?:navigate|replace|push|requireAuth|goTo|goBackOrFallback\([^,]+,)\s*\(?\s*['"]([A-Z][A-Za-z]+)['"]/g,
    /\broute:\s*['"]([A-Z][A-Za-z]+)['"]/g,
  ];
  for (const { file, text } of sources) {
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) targets.push({ file, route: match[1] });
    }
  }
  return targets;
}

test('el navegador tiene registradas las pantallas principales', () => {
  ['Home', 'Access', 'Matchs', 'Match', 'MisPartidos', 'Profile', 'Social', 'EasyPass', 'AdminPanel'].forEach((route) => {
    expect(registered.has(route)).toBe(true);
  });
});

test('todo navigate() apunta a una pantalla que existe', () => {
  const missing = navigationTargets()
    .filter(({ route }) => !registered.has(route) && !KNOWN_UNREGISTERED.has(route))
    .map(({ file, route }) => `${route} (en ${file})`);
  expect(missing).toEqual([]);
});

test('las pantallas que abren las notificaciones push existen', () => {
  const backendDir = path.join(ROOT, 'easyfutbol-backend', 'src');
  if (!fs.existsSync(backendDir)) return;
  const screens = new Set();
  for (const file of walk(backendDir)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bscreen:\s*['"]([A-Z][A-Za-z]+)['"]/g)) screens.add(match[1]);
  }
  expect([...screens].filter((route) => !registered.has(route))).toEqual([]);
});

test('los enlaces (easyfutbol://…) abren pantallas registradas', () => {
  const app = fs.readFileSync(path.join(ROOT, 'App.js'), 'utf8')
    + walk(path.join(ROOT, 'src', 'app')).map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const block = app.slice(app.indexOf('const linking'), app.indexOf('const linking') + 600);
  const linked = [...block.matchAll(/^\s+([A-Z][A-Za-z]+):\s*'/gm)].map((match) => match[1]);
  expect(linked.length).toBeGreaterThan(0);
  expect(linked.filter((route) => !registered.has(route))).toEqual([]);
});
