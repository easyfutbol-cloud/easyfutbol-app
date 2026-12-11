// Carta Hall of Fame (edición especial): para todos los que tienen algún
// récord, en la general o en el de Valladolid o Asturias. Sin firma la carta
// lleva su nombre en letra manuscrita; cuando nos manden la firma se añade.
//
// Primero, la lista de quién la recibiría y con qué número (no da nada):
//
//   npm run hof:grant -- --all --dry-run
//
// Con --json saca además cada carta completa en una línea (para verlas en la
// vista previa de la app antes de darlas):
//
//   npm run hof:grant -- --all --dry-run --json
//
// Dársela a todos (con aviso en el móvil; a quien ya la tiene no le cambia nada).
// Además, a quien tenía la carta y ya no tiene ningún récord (se lo han
// superado) se le quita. Empatar no la quita. El --dry-run dice a quién:
//
//   npm run hof:grant -- --all
//
// Un jugador suelto (--dry-run para ver qué llevará):
//
//   npm run hof:grant -- --user 79 --dry-run
//   npm run hof:grant -- --user 79
//
// Añadir o cambiar su firma: un PNG con fondo transparente y trazo oscuro (la
// app la pinta en dorado). Se copia a uploads/hall-of-fame/. Si aún no tiene la
// carta, se le da ya firmada:
//
//   npm run hof:grant -- --user 79 --signature /ruta/firma-79.png
import fs from 'fs';
import path from 'path';
import { pool } from '../config/db.js';
import { grantHallOfFameTo, revokeLapsedHallOfFameCards } from '../services/weeklyCardService.js';
import { listHallOfFameMembers } from '../services/hallOfFameService.js';

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
};
const dryRun = process.argv.includes('--dry-run');
const all = process.argv.includes('--all');
const json = process.argv.includes('--json');
const userId = Number(arg('--user'));
const signatureFile = arg('--signature');

const MESSAGES = {
  no_user: 'ese usuario no existe',
  no_stats: 'no tiene partidos en el Hall of Fame: no se le da',
  preview: 'solo vista previa (--dry-run): no se ha dado nada',
  granted: 'carta dada y aviso enviado',
  already: 'ya tiene la carta Hall of Fame',
  preview_signature: 'ya tiene la carta; sin --dry-run se le cambiaría la firma',
  signature_updated: 'firma cambiada',
  preview_revoke: 'ya no tiene ningún récord: sin --dry-run se le quitaría la carta',
  revoked: 'ya no tiene ningún récord: carta quitada',
};
const LABELS = { matches: 'partidos', goals: 'goles', assists: 'asistencias', mvps: 'MVP', saves: 'paradas', week_streak: 'semanas seguidas' };

/** Copia la firma a uploads/hall-of-fame y devuelve su ruta pública. */
function storeSignature(file) {
  if (!file) return null;
  if (!fs.existsSync(file)) throw new Error(`No existe la firma: ${file}`);
  if (path.extname(file).toLowerCase() !== '.png') throw new Error('La firma tiene que ser un PNG con fondo transparente');
  const name = `firma-${userId}-${Date.now()}.png`;
  if (dryRun) return `/uploads/hall-of-fame/${name}`;
  const dir = path.resolve('uploads', 'hall-of-fame');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(file, path.join(dir, name));
  return `/uploads/hall-of-fame/${name}`;
}

const recordText = (records) => (records || []).map((x) => `${x.key} ${x.value}${x.place ? ` (${x.place})` : ''}`).join(', ') || 'ninguno';

function printOne(r) {
  console.log(`${r.name || '(sin nombre)'} [${r.user_id}]${r.sede ? `  ${r.sede}` : ''}`);
  if (r.hof) {
    console.log(`  Hall of Fame Nº ${r.hof.no}`);
    console.log(`  Totales: ${Object.entries(r.hof.totals || {}).map(([k, v]) => `${v} ${LABELS[k] || k}`).join(' · ')}`);
    console.log(`  Récords: ${recordText(r.hof.records)}`);
    const signature = r.signature_url || r.hof.signature_url;
    console.log(`  Firma: ${signature || 'aún no (sale su nombre en letra manuscrita)'}`);
  }
  console.log(`→ ${MESSAGES[r.status] || r.status}`);
}

async function grantAll() {
  const members = await listHallOfFameMembers({ fresh: true });
  console.log(`${members.length} jugadores con récord en el Hall of Fame (general, Valladolid o Asturias)\n`);
  const counts = {};
  let nextNo = null;
  for (const member of members) {
    // La lista ya se ha calculado al momento: no hace falta recalcular el Hall of Fame por cada uno.
    const r = await grantHallOfFameTo(member.user_id, { apply: !dryRun, freshStats: false });
    // En la vista previa nadie se guarda: el número que tendría cada uno se cuenta aquí.
    if (r.status === 'preview') {
      nextNo = nextNo ?? r.hof.no;
      r.hof.no = nextNo;
      nextNo += 1;
    }
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (json) {
      // Una línea por carta, con lo justo para pintarla
      const card = r.card ? { overall: r.card.overall, tier: r.card.tier, position: r.card.position, provisional: r.card.provisional, matches_played: r.card.matches_played, hof: r.hof } : null;
      console.log(JSON.stringify({ id: r.user_id, name: r.name, nickname: r.nickname || null, sede: r.sede || null, card }));
      continue;
    }
    const no = r.hof?.no ? `Nº ${String(r.hof.no).padStart(2, ' ')}` : '     ';
    console.log(`${no}  ${(r.name || '(sin nombre)').padEnd(26)} [${r.user_id}]  ${r.sede || ''}  · ${recordText(r.hof?.records || member.records)}  → ${MESSAGES[r.status] || r.status}`);
  }
  // Quien ya no tiene récord pierde la carta.
  const lapsed = await revokeLapsedHallOfFameCards(members.map((m) => m.user_id), { apply: !dryRun });
  if (lapsed.length) console.log('');
  for (const r of lapsed) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    console.log(`Nº ${String(r.no ?? '?').padStart(2, ' ')}  ${(r.name || '(sin nombre)').padEnd(26)} [${r.user_id}]  → ${MESSAGES[r.status]}`);
  }
  console.log(`\nResumen: ${Object.entries(counts).map(([k, v]) => `${v} ${MESSAGES[k] || k}`).join(' · ')}`);
}

async function main() {
  if (all) {
    if (signatureFile) throw new Error('--signature va con --user, no con --all');
    return grantAll();
  }
  if (!Number.isInteger(userId) || userId <= 0) throw new Error('Uso: --all [--dry-run]  ó  --user <id> [--signature firma.png] [--dry-run]');
  return printOne(await grantHallOfFameTo(userId, { signatureUrl: storeSignature(signatureFile), apply: !dryRun }));
}

main()
  .catch((error) => { console.error(error.message || error); process.exitCode = 1; })
  .finally(() => pool.end());
