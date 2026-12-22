// Carta Plus (edición especial): la tiene quien es Plus mientras lo sea. Esto
// da la carta a los Plus que no la tienen y se la quita a quien ya no es Plus.
// Primero mira la lista:
//
//   npm run plus:cards -- --dry-run
//   npm run plus:cards
//
// Para que vaya sola (cada 30 minutos y al abrir el álbum), PLUS_CARDS_AUTO=1
// en el .env y reiniciar. Antes tiene que estar publicada la app que la pinta.
import { pool } from '../config/db.js';
import { syncPlusCards } from '../services/weeklyCardService.js';

const dryRun = process.argv.includes('--dry-run');

const LABELS = {
  preview_grant: 'se le daría',
  preview_revoke: 'se le quitaría (ya no es Plus)',
  preview_tier: 'su carta subiría de nivel por antigüedad',
  tier: 'carta con el nivel de su antigüedad',
  granted: 'carta dada y aviso enviado',
  revoked: 'carta quitada',
  already: 'ya la tenía',
  no_stats: 'sin partidos jugados: la recibirá cuando juegue',
};

async function main() {
  const results = await syncPlusCards({ apply: !dryRun });
  if (!results.length) console.log('Nada que cambiar: todos los Plus tienen su carta y nadie más la tiene.');
  for (const r of results) {
    console.log(`  ${r.name || ''} [${r.user_id}]${r.plus?.since ? `  Plus desde ${r.plus.since}` : ''}  → ${LABELS[r.status] || r.status}`);
  }
  const count = (status) => results.filter((r) => r.status === status).length;
  console.log(dryRun
    ? `Vista previa: ${count('preview_grant')} a dar, ${count('preview_revoke')} a quitar. No se ha cambiado nada.`
    : `Hecho: ${count('granted')} dadas, ${count('revoked')} quitadas, ${count('no_stats')} sin partidos.`);
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => pool.end());
