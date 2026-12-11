import { spawn } from 'node:child_process';
import fs from 'node:fs';
const out = fs.openSync('maxesport-collecte/node_out.txt', 'a');
const err = fs.openSync('maxesport-collecte/node_err.txt', 'a');
const child = spawn(process.execPath, ['maxesport-collecte/scripts/collecte.mjs'], {
  cwd: process.cwd(),
  detached: true,
  stdio: ['ignore', out, err],
});
fs.writeFileSync('maxesport-collecte/launcher_pid.txt', String(child.pid));
child.unref();
console.log('launcher: child pid', child.pid);
