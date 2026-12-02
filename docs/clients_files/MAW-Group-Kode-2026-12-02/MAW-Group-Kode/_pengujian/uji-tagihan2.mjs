// Uji tagihan antar unit: penagih (DAARP, ATI, Bangun Nusa, TAJAMA) → pembayar (KENDALI, TAJAMA) dengan bukti transfer.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K = 'KUNCI-UJI-LOKAL-GANTI', D = 'KUNCI-UJI-LOKAL-GANTI', T = 'KUNCI-UJI-LOKAL-GANTI', B = 'KUNCI-UJI-LOKAL-GANTI', A = 'http://127.0.0.1:8799';
const env = (repo, k) => fs.readFileSync(`/home/claude/${repo}/.dev.vars`, 'utf8').match(new RegExp(`^${k}=(.*)$`, 'm'))[1].trim();
let lulus = 0, gagal = 0; const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 500)); } };
function q(repo, sql) { return JSON.parse(execFileSync('python3', ['-c', `
import sqlite3,glob,json,sys
f=[x for x in glob.glob('/home/claude/${repo}/.wrangler/state/v3/d1/*/*.sqlite') if 'metadata' not in x][0]
c=sqlite3.connect(f); c.row_factory=sqlite3.Row
print(json.dumps([{k:(None if isinstance(r[k],bytes) else r[k]) for k in r.keys()} for r in c.execute(sys.argv[1])]))`, sql]).toString()); }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const SSO = env('kendali-natara-v2', 'SSO_SECRET');
async function km(u) { const r = await fetch(K + '/sso?t=' + encodeURIComponent(await buatTiket(SSO, { unit: 'NK', username: u, nama: u })), { redirect: 'manual' }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
async function k(ck, path, body, method) { const r = await fetch(K + path, { method: method || (body ? 'POST' : 'GET'), headers: { cookie: ck, ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) }, body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
async function ssr(base, path, { method = 'GET', cookie = '', form = null, fd = null } = {}) {
  const r = await fetch(base + path, { method: form || fd ? 'POST' : method, redirect: 'manual', headers: { cookie, origin: base, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form).toString() : fd || undefined });
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), cookie: (r.headers.get('set-cookie') || '').split(';')[0], text: r.status === 200 ? await r.text() : '', buf: r };
}
const login = async (base) => (await ssr(base, '/login', { form: { username: 'kepala', password: 'kepala12345' } })).cookie;
async function t(ck, path, body, method, form) { const r = await fetch(T + '/api' + path, { method: method || (body || form ? 'POST' : 'GET'), headers: { cookie: ck, 'x-tjm': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: form || (body ? JSON.stringify(body) : undefined) }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
async function hmac(secret, msg) { const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function signed(base, path, body, unit, secret) { const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)); const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': unit, 'x-maw-ts': ts, 'x-maw-sig': await hmac(secret, `${ts}.${raw}`) }, body: raw }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
const bayarFd = (nominal) => { const fd = new FormData(); fd.append('date', '2026-11-26'); fd.append('amount', String(nominal)); fd.append('account', 'BCA 123 Natara'); fd.append('notes', 'uji'); fd.append('file', new Blob([PNG], { type: 'image/png' }), 'bukti.png'); return fd; };


const SM = await km('budi.sm'), ADM = await km('admin');
const DK = await login(D), AK = await login(A), BK = await login(B);
const TK = (await fetch(T + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tjm': '1' }, body: JSON.stringify({ username: 'admin', password: 'rahasia123' }) })).headers.get('set-cookie')?.split(';')[0];
cek('Login', SM && ADM && DK && AK && BK && TK);
// --- notifikasi DAARP: bukti belum dicek, badge menu, tombol Bukti sesuai
let s = await ssr(D, '/daarp/keuangan', { cookie: DK });
cek('DAARP Keuangan: perlu tindakan + bukti belum dicek', s.text.includes('Perlu tindakan') && s.text.includes('Bukti belum dicek') && s.text.includes('Bukti sesuai'), s.status);
cek('DAARP menu: badge Keuangan', /Keuangan<b style="margin-left:auto;background:#C0651C/.test(s.text.replace(/\s+/g, ' ')) || s.text.includes('background:#C0651C;color:#fff;border-radius:99px'));
const dt = q('daarp-website', `SELECT * FROM tu_tagihan WHERE status='Dibayar'`)[0];
s = await ssr(D, `/daarp/keuangan/tagihan/${dt.id}/sesuai`, { cookie: DK, form: {} });
cek('DAARP: tandai bukti sesuai', q('daarp-website', `SELECT dicek FROM tu_tagihan WHERE id=${dt.id}`)[0].dicek === 1, s.status + s.loc);
s = await ssr(D, '/daarp/keuangan', { cookie: DK });
cek('DAARP: badge hilang setelah dicek', !s.text.includes('background:#C0651C;color:#fff;border-radius:99px'));
// --- kunci hapus: KENDALI menghapus permintaan gambar yang tagihannya sudah dibayar
let r = await k(SM, `/api/drawing_requests/${encodeURIComponent(dt.ref)}/hapus`, {});
cek('KENDALI: hapus permintaan yang sudah dibayar ditolak (409)', r.status === 409 && /pembayaran/i.test(r.j.message), JSON.stringify(r));
cek('KENDALI: data tetap ada', q('kendali-natara-v2', `SELECT id FROM app_records WHERE collection='drawing_requests' AND id='${dt.ref}'`).length === 1);
// --- tagihan belum dibayar dibatalkan otomatis saat transaksi dihapus + tugas Finance
r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Gambar pagar', jenis: 'Gambar detail tambahan', neededDate: '2026-12-05', submit: true });
const gid = r.j.row?.id;
const dp = q('daarp-website', `SELECT id, nomor FROM permintaan WHERE ref='${gid}'`)[0];
s = await ssr(D, '/daarp/keuangan/tagihan', { cookie: DK, form: { unit: 'NK', ref_jenis: 'gambar', ref: gid, ref_lokal: dp.nomor, judul: 'Jasa gambar pagar', nominal: '1500000', jatuh_tempo: '2026-11-01', kembali: `/daarp/permintaan/${dp.id}` } });
const ub = q('kendali-natara-v2', `SELECT id, data_json FROM app_records WHERE collection='unit_bills' AND json_extract(data_json,'$.ref')='${gid}'`)[0];
cek('KENDALI: tagihan baru masuk', !!ub, s.loc);
const task = q('kendali-natara-v2', `SELECT data_json FROM app_records WHERE collection='workflow_tasks' AND json_extract(data_json,'$.sourceId')='${ub?.id}' AND json_extract(data_json,'$.status')='OPEN'`)[0];
cek('KENDALI: tugas Finance "Bayar Tagihan" (prioritas tinggi karena lewat jatuh tempo)', task && JSON.parse(task.data_json).assigneeRole === 'finance' && JSON.parse(task.data_json).priority === 'HIGH', task?.data_json);
s = await ssr(D, '/daarp/keuangan', { cookie: DK });
r = await k(SM, `/api/drawing_requests/${encodeURIComponent(gid)}/hapus`, {});
cek('KENDALI: hapus permintaan belum dibayar berhasil', r.status === 200, JSON.stringify(r));
cek('DAARP: tagihan otomatis Dibatalkan', q('daarp-website', `SELECT status FROM tu_tagihan WHERE ref='${gid}'`)[0]?.status === 'Dibatalkan');
cek('KENDALI: tagihan Dibatalkan & tugas ditutup', JSON.parse(q('kendali-natara-v2', `SELECT data_json FROM app_records WHERE id='${ub.id}'`)[0].data_json).status === 'DIBATALKAN'
  && q('kendali-natara-v2', `SELECT id FROM app_records WHERE collection='workflow_tasks' AND json_extract(data_json,'$.sourceId')='${ub.id}' AND json_extract(data_json,'$.status')='OPEN'`).length === 0);
// --- ATI: hapus permintaan dengan tagihan dibayar ditolak
const at = q('ati-website', `SELECT * FROM tu_tagihan WHERE status='Dibayar'`)[0];
r = await k(SM, `/api/ati_work_requests/${encodeURIComponent(at.ref)}/hapus`, {});
cek('ATI: hapus permintaan yang sudah dibayar ditolak', r.status === 409, JSON.stringify(r));
// --- TAJAMA
let t1 = await t(TK, '/tagihan-unit');
cek('TAJAMA: perlu.cek = 1', t1.j.perlu?.cek === 1, JSON.stringify(t1.j.perlu));
const tt = t1.j.rows.find((x) => x.arah === 'keluar' && x.status === 'Dibayar');
const tz = await signed(T, '/api/unit/pekerjaan/hapus', { ref: tt.ref }, 'NK', env('kendali-natara-v2', 'TAJAMA_KEY'));
cek('TAJAMA: hapus SPK dengan tagihan dibayar ditolak (409)', tz.status === 409 && /pembayaran/i.test(tz.j.message), JSON.stringify(tz));
t1 = await t(TK, `/tagihan-unit/${tt.id}/sesuai`, {});
cek('TAJAMA: tandai sesuai', t1.status === 200 && (await t(TK, '/tagihan-unit')).j.perlu.cek === 0, JSON.stringify(t1));
// --- BN: pelunasan manual dinonaktifkan
const inv = q('bangun-nusa', `SELECT id FROM internal_invoices LIMIT 1`)[0];
s = await ssr(B, `/bn/tagihan/${inv.id}/lunas`, { cookie: BK, form: {} });
cek('BN: Tandai lunas manual dinonaktifkan', /dinonaktifkan/i.test(s.loc) && q('bangun-nusa', `SELECT status FROM internal_invoices WHERE id=${inv.id}`)[0].status !== 'lunas', s.loc);
// --- MAW
const MAW = 'http://127.0.0.1:8789';
const mk = (await ssr(MAW, '/login', { form: { username: 'admin', password: 'admin12345' } })).cookie;
s = await ssr(MAW, '/holding/keuangan?segarkan=1', { cookie: mk });
cek('MAW Keuangan: baris eliminasi & konsolidasi', s.text.includes('Eliminasi antar unit') && s.text.includes('Konsolidasi grup'), s.status);
s = await ssr(MAW, '/holding/antar-unit', { cookie: mk });
cek('MAW Antar Unit: daftar semua tagihan + umur', s.text.includes('Umur tagihan terbuka') && s.text.includes('TG-RS-') && s.text.includes('TG-ATI-') && s.text.includes('TG-TJM-'), s.status);
s = await ssr(MAW, '/portal', { cookie: mk });
cek('MAW Command Center: catatan eliminasi', s.text.includes('Antar unit sudah dieliminasi'), s.status);
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
