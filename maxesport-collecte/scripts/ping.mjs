import fs from 'node:fs';
fs.writeFileSync('ping_result.txt', 'pong ' + new Date().toISOString() + '\n');
