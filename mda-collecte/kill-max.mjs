import { execSync } from 'node:child_process';
import fs from 'node:fs';
const out = [];
for (const pid of [1412, 16056, 12488, 11948]) {
  try {
    const r = execSync(`taskkill /PID ${pid} /F /T`, { encoding: 'utf8' });
    out.push(`${pid}: ${r.trim()}`);
  } catch (e) {
    out.push(`${pid}: FAIL ${e.message.split('\n')[0]}`);
  }
}
// vérification
let remain = '';
try { remain = execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='node.exe'\\" | Where-Object { $_.CommandLine -match 'collecte' } | ForEach-Object { $_.ProcessId }"`, { encoding: 'utf8' }); } catch (e) { remain = 'err ' + e.message.split('\n')[0]; }
fs.writeFileSync('C:/Users/PC/Documents/novavoxx/kill_result.txt', out.join('\n') + '\nRESTE:\n' + remain + '\n');
