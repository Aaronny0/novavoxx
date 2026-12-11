import fs from 'node:fs';
const files = fs.readdirSync('maxesport-collecte/raw');
let inv = 0;
try { inv = fs.readFileSync('maxesport-collecte/inventaire.jsonl', 'utf8').trim().split('\n').filter(Boolean).length; } catch {}
fs.writeFileSync('status.txt',
  `raw files: ${files.length}\n` +
  files.filter(f => f.startsWith('products_p')).join('\n') + '\n' +
  `inventaire.jsonl lines: ${inv}\n` +
  `raw dir files: ${files.join(', ').slice(0, 2000)}\n`);
