const url = process.argv[2] || 'https://maxesport.gg/products/pulsar-es-arm-sleeve-arm-long-es-blue';
const out = process.argv[3] || 'maxesport-collecte/raw/sample_page.html';
const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MaxesportCollecte/1.0)' } });
console.log('HTTP', res.status, 'len', res.headers.get('content-length'));
const t = await res.text();
const fs = await import('node:fs');
fs.writeFileSync(out, t);
console.log('written', out, t.length);
