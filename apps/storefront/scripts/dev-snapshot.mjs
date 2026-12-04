// `next dev` en mode capture (par défaut) : chaque lecture publique de l'API est enregistrée dans src/data/catalog-snapshot.json.
// Avec l'argument `readonly` : simule la vitrine en ligne sans API (lecture de la capture uniquement).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const readonly = process.argv.includes('readonly');
const child = spawn('npx', ['next', 'dev', '-p', process.env.PORT ?? '3000'], {
  cwd: resolve(import.meta.dirname, '..'),
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ...(readonly ? { NOVAVOX_FORCE_SNAPSHOT: '1' } : { NOVAVOX_SNAPSHOT_RECORD: '1' }) },
});
child.on('exit', (code) => process.exit(code ?? 0));
