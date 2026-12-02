// Uji ubah & hapus data lintas unit (kapan saja):
// KENDALI → DAARP / ATI / Bangun Nusa / TAJAMA, TAJAMA → DAARP / Bangun Nusa, ATI → Bangun Nusa.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K = 'KUNCI-UJI-LOKAL-GANTI', D = 'KUNCI-UJI-LOKAL-GANTI', T = 'KUNCI-UJI-LOKAL-GANTI', B = 'KUNCI-UJI-LOKAL-GANTI', A = 'http://127.0.0.1:8799';
const env = (repo, k) => fs.readFileSync(`/home/claude/${repo}/.dev.vars`, 'utf8').match(new RegExp(`^${k}=(.*)$`, 'm'))[1].trim();
const SSO = env('kendali-natara-v2', 'SSO_SECRET');
let lulus = 0, gagal = 0; const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 500)); } };
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
function q(repo, sql) { return JSON.parse(execFileSync('python3', ['-c', `
import sqlite3,glob,json,sys
f=[x for x in glob.glob('/home/claude/${repo}/.wrangler/state/v3/d1/*/*.sqlite') if 'metadata' not in x][0]
c=sqlite3.connect(f); c.row_factory=sqlite3.Row
print(json.dumps([dict(r) for r in c.execute(sys.argv[1])]))`, sql]).toString()); }
async function km(u) { const r = await fetch(K + '/sso?t=' + encodeURIComponent(await buatTiket(SSO, { unit: 'NK', username: u, nama: u })), { redirect: 'manual' }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
async function k(ck, path, body, method) { const r = await fetch(K + path, { method: method || (body ? 'POST' : 'GET'), headers: { cookie: ck, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
async function t(ck, path, body, method) { const r = await fetch(T + '/api' + path, { method: method || (body ? 'POST' : 'GET'), headers: { cookie: ck, 'content-type': 'application/json', 'x-tjm': '1' }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
async function hmac(secret, msg) { const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function signed(base, path, body, unit, secret) { const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)); const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': unit, 'x-maw-ts': ts, 'x-maw-sig': await hmac(secret, `${ts}.${raw}`) }, body: raw }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
const kRows = async (ck, col) => (await k(ck, '/api/records/' + col)).j.rows || [];

const SM = await km('budi.sm'), ADM = await km('admin');
cek('Masuk KENDALI (Site Manager & admin)', SM && ADM);

// ===== KENDALI → DAARP =====
let r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Detail kolom praktis', jenis: 'Gambar detail tambahan', neededDate: '2026-12-05', uraian: 'awal', submit: true });
const gid = r.j.row?.id;
cek('KENDALI kirim permintaan gambar', r.j.ok && r.j.row?.data?.status === 'DIAJUKAN', JSON.stringify(r.j).slice(0, 300));
r = await k(SM, '/api/drawing-requests/' + gid, { projectId: 'NK-IMP-001', title: 'Detail kolom praktis (rev)', jenis: 'Gambar detail tambahan', neededDate: '2026-12-09', uraian: 'diubah setelah terkirim' });
cek('KENDALI ubah setelah terkirim → status tetap', r.j.ok && r.j.row?.data?.status === 'DIAJUKAN', JSON.stringify(r.j).slice(0, 300));
let dp = q('daarp-website', `SELECT * FROM permintaan WHERE ref='${gid}'`)[0];
cek('DAARP ikut berubah (judul, uraian, tgl)', dp?.judul === 'Detail kolom praktis (rev)' && dp?.uraian === 'diubah setelah terkirim' && dp?.tgl_butuh === '2026-12-09', JSON.stringify(dp));
r = await k(SM, `/api/drawing_requests/${gid}/hapus`, {});
cek('KENDALI hapus permintaan gambar', r.j.ok && r.j.deleted, JSON.stringify(r.j));
cek('DAARP ikut terhapus', q('daarp-website', `SELECT id FROM permintaan WHERE ref='${gid}'`).length === 0);
cek('KENDALI: data hilang', !(await kRows(SM, 'drawing_requests')).find((x) => x.id === gid));

// ===== KENDALI → ATI =====
const me = (await k(SM, '/api/me')).j.user || {};
r = await k(SM, '/api/records/ati_work_requests', { id: 'sinkron-ati-1', data: { projectId: 'NK-IMP-001', date: '2026-11-26', requestedByUserId: me.id || 'USR-BUDI', workPackage: 'Plester', requiredWorkers: 2, requiredSkill: 'Pasangan Batu & Plester', startDate: '2026-12-01', endDate: '2026-12-10', notes: 'awal' } });
r = await k(SM, '/api/ati/ati_work_requests/sinkron-ati-1/action', { action: 'submit' });
cek('KENDALI kirim permintaan tukang ke ATI', r.j.ok, JSON.stringify(r.j).slice(0, 300));
r = await k(SM, '/api/records/ati_work_requests/sinkron-ati-1', { data: { workPackage: 'Plester & aci', requiredWorkers: 3, notes: 'tambah orang' } }, 'PUT');
cek('KENDALI ubah permintaan tukang', r.j.ok, JSON.stringify(r.j).slice(0, 300));
let ap = q('ati-website', `SELECT * FROM permintaan WHERE ref='sinkron-ati-1'`)[0];
cek('ATI ikut berubah (paket, jumlah, catatan)', ap?.paket === 'Plester & aci' && JSON.parse(ap?.kebutuhan || '[]')[0]?.jumlah === 3 && ap?.catatan === 'tambah orang', JSON.stringify(ap));
r = await k(SM, '/api/records/ati_work_requests/sinkron-ati-1', null, 'DELETE');
cek('KENDALI hapus permintaan tukang (Site Manager pembuat)', r.j.ok, JSON.stringify(r.j));
cek('ATI ikut terhapus', q('ati-website', `SELECT id FROM permintaan WHERE ref='sinkron-ati-1'`).length === 0);

// ===== KENDALI → Bangun Nusa =====
r = await k(SM, '/api/material-requests', { projectId: 'NK-IMP-001', neededDate: '2026-12-03', deliveryAddress: 'Losari', contact: '0811', notes: 'awal', items: [{ nama: 'Semen uji sinkron', satuan: 'sak', qty: 10, harga: 60000 }], submit: true });
const mid = r.j.row?.id;
cek('KENDALI buat request material', r.j.ok, JSON.stringify(r.j).slice(0, 300));
r = await k(ADM, `/api/material-requests/${mid}/action`, { action: 'ops-approve' });
r = await k(ADM, `/api/material-requests/${mid}/action`, { action: 'forward', paymentMode: 'per_order' });
cek('Diteruskan ke Bangun Nusa', r.j.ok && r.j.row?.data?.forwardedAt, JSON.stringify(r.j).slice(0, 300));
const mnum = r.j.row?.data?.number;
r = await k(SM, `/api/material-requests/${mid}`, { projectId: 'NK-IMP-001', neededDate: '2026-12-04', deliveryAddress: 'Losari blok B', contact: '0811', notes: 'ubah', items: [{ nama: 'Semen uji sinkron', satuan: 'sak', qty: 15, harga: 60000 }] });
cek('KENDALI ubah request setelah diteruskan', r.j.ok, JSON.stringify(r.j).slice(0, 300));
let bo = q('bangun-nusa', `SELECT * FROM orders WHERE ref_unit='${mnum}'`)[0];
let bi = bo ? q('bangun-nusa', `SELECT * FROM order_items WHERE order_id=${bo.id}`) : [];
cek('Bangun Nusa ikut berubah (alamat, qty)', bo?.alamat_kirim === 'Losari blok B' && bi.length === 1 && Number(bi[0].qty_diminta) === 15, JSON.stringify({ bo, bi }).slice(0, 400));
r = await k(SM, `/api/material_requests/${mid}/hapus`, {});
cek('KENDALI hapus request material', r.j.ok, JSON.stringify(r.j));
cek('Bangun Nusa ikut terhapus', q('bangun-nusa', `SELECT id FROM orders WHERE ref_unit='${mnum}'`).length === 0);

// ===== KENDALI → TAJAMA (endpoint penerima, tanda tangan seperti KENDALI) =====
const kNK = env('tajama-website', 'KUNCI_NK');
const ref = 'TJM-SINKRON-' + Date.now();
r = await signed(T, '/api/unit/pekerjaan', { ref, proyek: 'Losari', lokasi: 'Losari', pekerjaan: 'Kusen aluminium', lingkup: 'awal', items: [{ uraian: 'Kusen', volume: 10, satuan: 'unit', harga: 1000000 }], nilai: 10000000, spk: { nomor: 'SPK-1', mulai: '2026-12-01', selesai: '2026-12-20' }, kontak: { nama: 'Budi', hp: '0811' } }, 'NK', kNK);
cek('TAJAMA menerima SPK', r.j.ok, JSON.stringify(r.j).slice(0, 300));
r = await signed(T, '/api/unit/pekerjaan/ubah', { ref, pekerjaan: 'Kusen aluminium + kaca', nilai: 12500000, items: [{ uraian: 'Kusen', volume: 10, satuan: 'unit', harga: 1250000 }], spk: { nomor: 'SPK-1A', mulai: '2026-12-01', selesai: '2026-12-25' } }, 'NK', kNK);
cek('TAJAMA ubah SPK', r.j.ok, JSON.stringify(r.j).slice(0, 300));
let uj = q('tajama-website', `SELECT * FROM unit_jobs WHERE ref='${ref}'`)[0];
let job = uj ? q('tajama-website', `SELECT * FROM jobs WHERE id=${uj.job_id}`)[0] : null;
cek('TAJAMA: nilai & nomor SPK berubah', job?.contract_value === 12500000 && job?.client_spk_no === 'SPK-1A', JSON.stringify(job).slice(0, 300));
r = await signed(T, '/api/unit/pekerjaan/hapus', { ref }, 'NK', kNK);
cek('TAJAMA hapus SPK', r.j.ok, JSON.stringify(r.j));
cek('TAJAMA: pekerjaan & unit_jobs terhapus', q('tajama-website', `SELECT ref FROM unit_jobs WHERE ref='${ref}'`).length === 0 && (!uj || q('tajama-website', `SELECT id FROM jobs WHERE id=${uj.job_id}`).length === 0));
r = await signed(T, '/api/unit/pekerjaan/hapus', { ref }, 'NK', kNK);
cek('Hapus ulang aman (idempoten)', r.j.ok, JSON.stringify(r.j));

// ===== TAJAMA → DAARP & Bangun Nusa =====
const TJ = (await fetch(T + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tjm': '1' }, body: JSON.stringify({ username: 'admin', password: 'rahasia123' }) })).headers.get('set-cookie')?.split(';')[0];
cek('Login TAJAMA', !!TJ);
r = await t(TJ, '/gambar', { title: 'Shop drawing pagar', jenis: 'Gambar kerja / DED', needed_date: '2026-12-10', submit: true });
let gb = (await t(TJ, '/gambar')).j.find((x) => x.title === 'Shop drawing pagar');
cek('TAJAMA kirim permintaan gambar', gb?.sent_at, JSON.stringify(r.j));
r = await t(TJ, '/gambar/' + gb.id, { title: 'Shop drawing pagar (rev)', jenis: 'Gambar kerja / DED', uraian: 'ubah', needed_date: '2026-12-12' }, 'PUT');
cek('TAJAMA ubah setelah terkirim', r.j.ok, JSON.stringify(r.j));
dp = q('daarp-website', `SELECT * FROM permintaan WHERE ref='${gb.number}'`)[0];
cek('DAARP ikut berubah', dp?.judul === 'Shop drawing pagar (rev)' && dp?.tgl_butuh === '2026-12-12', JSON.stringify(dp));
r = await t(TJ, '/gambar/' + gb.id, null, 'DELETE');
cek('TAJAMA hapus permintaan gambar', r.j.ok, JSON.stringify(r.j));
cek('DAARP ikut terhapus', q('daarp-website', `SELECT id FROM permintaan WHERE ref='${gb.number}'`).length === 0);

r = await t(TJ, '/material', { project: 'Workshop', items: [{ nama: 'Besi hollow uji', satuan: 'btg', qty: 5, harga: 80000 }], submit: true });
const tmid = r.j.id;
await t(TJ, `/material/${tmid}/action`, { action: 'approve' });
r = await t(TJ, `/material/${tmid}/action`, { action: 'forward', payment_mode: 'per_order' });
let tm = (await t(TJ, '/material')).j.find((x) => x.id === tmid);
cek('TAJAMA teruskan material ke Bangun Nusa', tm?.forwarded_at, JSON.stringify(r.j));
r = await t(TJ, '/material/' + tmid, { project: 'Workshop', address: 'Gudang 2', items: [{ nama: 'Besi hollow uji', satuan: 'btg', qty: 8, harga: 80000 }] }, 'PUT');
cek('TAJAMA ubah material setelah diteruskan', r.j.ok, JSON.stringify(r.j));
bo = q('bangun-nusa', `SELECT * FROM orders WHERE ref_unit='${tm.number}'`)[0];
bi = bo ? q('bangun-nusa', `SELECT * FROM order_items WHERE order_id=${bo.id}`) : [];
cek('Bangun Nusa ikut berubah (TAJAMA)', bo?.alamat_kirim === 'Gudang 2' && Number(bi[0]?.qty_diminta) === 8, JSON.stringify({ bo, bi }).slice(0, 300));
r = await t(TJ, '/material/' + tmid, null, 'DELETE');
cek('TAJAMA hapus material', r.j.ok, JSON.stringify(r.j));
cek('Bangun Nusa ikut terhapus (TAJAMA)', q('bangun-nusa', `SELECT id FROM orders WHERE ref_unit='${tm.number}'`).length === 0);

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
