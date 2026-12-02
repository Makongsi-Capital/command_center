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
const DK = await login(D);
const TK = (await fetch(T + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tjm': '1' }, body: JSON.stringify({ username: 'admin', password: 'rahasia123' }) })).headers.get('set-cookie')?.split(';')[0];
cek('Login', SM && ADM && DK && TK);
// --- rekening kosong → peringatan di kartu Tagihkan
let r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Gambar kanopi', jenis: 'Gambar detail tambahan', neededDate: '2026-12-05', submit: true });
const gid = r.j.row?.id; const dp = q('daarp-website', `SELECT id, nomor FROM permintaan WHERE ref='${gid}'`)[0];
let s = await ssr(D, `/daarp/permintaan/${dp.id}`, { cookie: DK });
cek('Peringatan rekening kosong di kartu Tagihkan', s.text.includes('Rekening penerimaan belum diisi'), s.status);
s = await ssr(D, '/daarp/keuangan/rekening', { cookie: DK, form: { rekening: 'BCA 123456 a.n. Ruaka Studio' } });
s = await ssr(D, `/daarp/permintaan/${dp.id}`, { cookie: DK });
cek('Peringatan hilang setelah rekening diisi', !s.text.includes('Rekening penerimaan belum diisi'));
// --- batas persetujuan Direksi
r = await k(ADM, '/api/finance/settings', { unitBillApproval: 2000000 }, 'PUT');
cek('Atur batas ACC Direksi Rp2 jt', r.status === 200 && r.j.settings?.unitBillApproval === 2000000, JSON.stringify(r.j));
s = await ssr(D, '/daarp/keuangan/tagihan', { cookie: DK, form: { unit: 'NK', ref_jenis: 'gambar', ref: gid, ref_lokal: dp.nomor, judul: 'Jasa gambar kanopi', nominal: '2500000', jatuh_tempo: '2026-12-20', kembali: `/daarp/permintaan/${dp.id}` } });
const ub = q('kendali-natara-v2', `SELECT id FROM app_records WHERE collection='unit_bills' AND json_extract(data_json,'$.ref')='${gid}'`)[0];
cek('Tagihan Rp2,5 jt masuk KENDALI', !!ub);
const tk = q('kendali-natara-v2', `SELECT data_json FROM app_records WHERE collection='workflow_tasks' AND json_extract(data_json,'$.sourceId')='${ub.id}' AND json_extract(data_json,'$.status')='OPEN'`)[0];
cek('Tugas "Setujui Pembayaran" untuk Direktur', tk && JSON.parse(tk.data_json).stage === 'UB_APPROVE' && JSON.parse(tk.data_json).assigneeRole === 'direktur', tk?.data_json);
r = await k(ADM, `/api/unit-bills/${encodeURIComponent(ub.id)}/pay`, bayarFd(2500000));
cek('Bayar sebelum ACC ditolak (409)', r.status === 409 && /persetujuan Direksi/.test(r.j.message), JSON.stringify(r));
r = await k(SM, `/api/unit-bills/${encodeURIComponent(ub.id)}/approve`, { note: 'x' });
cek('Site Manager tidak bisa menyetujui', r.status === 403);
r = await k(ADM, `/api/unit-bills/${encodeURIComponent(ub.id)}/approve`, { note: 'OK lanjut' });
cek('Direksi/Administrator menyetujui', r.status === 200, JSON.stringify(r));
const tk2 = q('kendali-natara-v2', `SELECT data_json FROM app_records WHERE collection='workflow_tasks' AND json_extract(data_json,'$.sourceId')='${ub.id}' AND json_extract(data_json,'$.status')='OPEN'`)[0];
cek('Tugas pindah ke Finance "Bayar Tagihan"', tk2 && JSON.parse(tk2.data_json).stage === 'UB_PAY', tk2?.data_json);
r = await k(ADM, `/api/unit-bills/${encodeURIComponent(ub.id)}/pay`, bayarFd(2500000));
cek('Bayar setelah ACC berhasil', r.status === 200 && r.j.ok, JSON.stringify(r).slice(0, 300));
await k(ADM, '/api/finance/settings', { unitBillApproval: 10000000 }, 'PUT');
// --- cetak invoice / kwitansi
const dt = q('daarp-website', `SELECT id FROM tu_tagihan WHERE ref='${gid}'`)[0];
s = await ssr(D, `/daarp/keuangan/tagihan/${dt.id}/cetak`, { cookie: DK });
cek('Ruaka: kwitansi (lunas) + terbilang', s.status === 200 && s.text.includes('KWITANSI') && s.text.includes('Dua Juta Lima Ratus Ribu Rupiah'.replace(' Rupiah', '')) && s.text.includes('LUNAS'), s.text.slice(0, 200));
s = await ssr(D, `/daarp/keuangan/tagihan/${dt.id}/cetak`);
cek('Cetak butuh login', s.status === 303 || s.status === 302 || s.status === 403, s.status);
s = await ssr(D, '/daarp/keuangan', { cookie: DK });
cek('Tautan Invoice/Kwitansi di Keuangan', /\/keuangan\/tagihan\/\d+\/cetak/.test(s.text));
const kres = await fetch(K + `/api/unit-bills/${encodeURIComponent(ub.id)}/cetak`, { headers: { cookie: ADM } });
const ktxt = await kres.text();
cek('KENDALI: kwitansi tagihan', kres.status === 200 && ktxt.includes('KWITANSI') && ktxt.includes('Natara Konstruksi'), kres.status);
const tt = (await t(TK, '/tagihan-unit')).j.rows.find((x) => x.arah === 'keluar');
const tres = await fetch(T + `/api/tagihan-unit/${tt.id}/cetak`, { headers: { cookie: TK } });
const ttxt = await tres.text();
cek('TAJAMA: invoice/kwitansi', tres.status === 200 && /INVOICE|KWITANSI/.test(ttxt) && ttxt.includes('TAJAMA'), tres.status);
// --- riwayat aktivitas di MAW
const MAW = 'http://127.0.0.1:8789';
const mk = (await ssr(MAW, '/login', { form: { username: 'admin', password: 'admin12345' } })).cookie;
s = await ssr(MAW, '/holding/antar-unit?segarkan=1', { cookie: mk });
cek('MAW: Riwayat aktivitas', s.text.includes('Riwayat aktivitas') && s.text.includes('Menyetujui pembayaran') && s.text.includes('Menagih') && s.text.includes('Membayar'), s.status);
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
