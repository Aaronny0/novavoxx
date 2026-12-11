import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const r = spawnSync(process.execPath, ['--check', 'maxesport-collecte/scripts/collecte.mjs'], { encoding: 'utf8' });
fs.writeFileSync('check.txt', `status=${r.status}\nstdout=${r.stdout}\nstderr=${r.stderr}\n`);
