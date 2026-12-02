// Membuat src/static.js berisi file public/ (dipakai bila Workers Assets tidak tersedia, mis. upload lewat dashboard)
import fs from 'fs'; import path from 'path';
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const out = {};
const walk = (d) => fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) return walk(p); const ext = path.extname(f); const bin = ext === '.png' || ext === '.webp'; out['/' + path.relative('public', p).split(path.sep).join('/')] = { type: T[ext] || 'application/octet-stream', b64: bin, body: fs.readFileSync(p, bin ? 'base64' : 'utf8') }; });
walk('public');
fs.writeFileSync('src/static.js', 'export const STATIC = ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length + ' file disematkan');
