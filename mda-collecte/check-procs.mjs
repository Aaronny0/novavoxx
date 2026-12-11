import { execSync } from 'node:child_process';
import fs from 'node:fs';
let out = '';
try {
  out = execSync(
    `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='node.exe'\\" | Select-Object ProcessId,CommandLine | ConvertTo-Json"`,
    { encoding: 'utf8', timeout: 15000 }
  );
} catch(e) { out = 'err: ' + e.message; }
fs.writeFileSync('C:/Users/PC/Documents/novavoxx/mda-collecte/running_procs.txt', out);
