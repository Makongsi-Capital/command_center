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
cek('Login semua unit', SM && ADM && DK && AK && BK);

// ===== DAARP → Natara =====
let r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Gambar tangga', jenis: 'Gambar detail tambahan', neededDate: '2026-12-05', submit: true });
const gid = r.j.row?.id;
const dp = q('daarp-website', `SELECT id, nomor FROM permintaan WHERE ref='${gid}'`)[0];
let s = await ssr(D, `/daarp/permintaan/${dp.id}`, { cookie: DK });
cek('DAARP: kartu Tagihkan di permintaan', s.text.includes('Tagihkan ke Natara'), s.status);
s = await ssr(D, '/daarp/keuangan/tagihan', { cookie: DK, form: { unit: 'NK', ref_jenis: 'gambar', ref: gid, ref_lokal: dp.nomor, judul: 'Jasa gambar tangga', nominal: '5000000', jatuh_tempo: '2026-12-10', keterangan: 'termin 1', kembali: `/daarp/permintaan/${dp.id}` } });
cek('DAARP tagihkan ke Natara', s.loc.includes('ok=') && s.loc.includes('dikirim'), s.loc);
r = await k(ADM, '/api/unit-bills');
let bill = (r.j.rows || []).find((x) => x.data.unit === 'DAARP' && x.data.ref === gid);
cek('KENDALI menerima tagihan DAARP (proyek terhubung)', bill && bill.data.amount === 5000000 && bill.data.projectId === 'NK-IMP-001' && bill.data.status === 'DITAGIHKAN', JSON.stringify(r.j).slice(0, 300));
r = await k(SM, '/api/unit-bills/' + encodeURIComponent(bill.id) + '/pay', bayarFd(5000000));
cek('Site Manager tidak boleh membayar', r.status === 403, r.status);
r = await k(ADM, '/api/unit-bills/' + encodeURIComponent(bill.id) + '/pay', bayarFd(5000000));
cek('KENDALI bayar + bukti → terkirim', r.j.ok && r.j.sent === true, JSON.stringify(r.j).slice(0, 300));
const cashId = r.j.row?.data?.cashOutId;
let co = (await k(ADM, '/api/records/cash_out')).j.rows?.find((x) => x.id === cashId);
cek('KENDALI: Cash Out proyek tercatat (Antar Unit, PAID)', co && co.data.amount === 5000000 && co.data.status === 'PAID' && co.data.category === 'Antar Unit', JSON.stringify(co).slice(0, 300));
cek('KENDALI: bukti tersimpan sebagai dokumen', !!r.j.row?.data?.proofDocumentId);
let dt = q('daarp-website', `SELECT * FROM tu_tagihan WHERE arah='keluar' AND ref='${gid}'`)[0];
cek('DAARP: tagihan Dibayar + bukti diterima', dt?.status === 'Dibayar' && dt.bukti_id && dt.bayar_nominal === 5000000, JSON.stringify(dt));
cek('DAARP: kas masuk tercatat', q('daarp-website', `SELECT nominal FROM kas WHERE id=${dt.kas_id} AND arah='masuk'`)[0]?.nominal === 5000000);
s = await ssr(D, `/daarp/keuangan/bukti/${dt.bukti_id}`, { cookie: DK });
cek('DAARP: bukti bisa dibuka', s.status === 200, s.status);
s = await ssr(D, '/daarp/keuangan', { cookie: DK });
cek('DAARP: halaman Keuangan tampil', s.text.includes('Tagihan ke unit lain') && s.text.includes(dt.nomor), s.status);
s = await ssr(D, `/daarp/keuangan/tagihan/${dt.id}/tolak`, { cookie: DK, form: { alasan: 'Nominal transfer kurang' } });
cek('DAARP tolak bukti', s.loc.includes('ok='), s.loc);
cek('DAARP: kas masuk dibatalkan', q('daarp-website', `SELECT COUNT(*) n FROM kas WHERE id=${dt.kas_id}`)[0].n === 0);
bill = (await k(ADM, '/api/unit-bills')).j.rows.find((x) => x.id === bill.id);
co = (await k(ADM, '/api/records/cash_out')).j.rows?.find((x) => x.id === cashId);
cek('KENDALI: tagihan kembali "Bukti ditolak", Cash Out CANCELLED', bill.data.status === 'BUKTI_DITOLAK' && bill.data.rejectReason === 'Nominal transfer kurang' && co?.data.status === 'CANCELLED', JSON.stringify({ b: bill.data.status, c: co?.data.status }));
r = await k(ADM, '/api/unit-bills/' + encodeURIComponent(bill.id) + '/pay', bayarFd(5000000));
cek('KENDALI bayar ulang', r.j.ok && r.j.sent, JSON.stringify(r.j).slice(0, 200));
cek('DAARP: Dibayar lagi', q('daarp-website', `SELECT status FROM tu_tagihan WHERE id=${dt.id}`)[0].status === 'Dibayar');

// ===== ATI → Natara (jasa tukang) =====
await k(SM, '/api/records/ati_work_requests', { id: 'tagih-ati-1', data: { projectId: 'NK-IMP-001', date: '2026-11-26', requestedByUserId: 'USR-BUDI', workPackage: 'Bekisting', requiredWorkers: 2, requiredSkill: 'Bekisting', startDate: '2026-12-01', endDate: '2026-12-10' } });
r = await k(SM, '/api/ati/ati_work_requests/tagih-ati-1/action', { action: 'submit' });
const ap = q('ati-website', `SELECT id, nomor FROM permintaan WHERE ref='tagih-ati-1'`)[0];
s = await ssr(A, `/ati/permintaan/${ap?.id}`, { cookie: AK });
cek('ATI: kartu Tagihkan di permintaan', s.text.includes('Tagihkan ke Natara'), s.status);
s = await ssr(A, '/ati/keuangan/tagihan', { cookie: AK, form: { unit: 'NK', ref_jenis: 'tukang', ref: 'tagih-ati-1', ref_lokal: ap.nomor, judul: 'Jasa tukang bekisting', nominal: '3200000', kembali: `/ati/permintaan/${ap.id}` } });
cek('ATI tagihkan ke Natara', s.loc.includes('ok='), s.loc);
bill = (await k(ADM, '/api/unit-bills')).j.rows.find((x) => x.data.unit === 'ATI' && x.data.ref === 'tagih-ati-1');
cek('KENDALI menerima tagihan ATI', bill?.data.amount === 3200000 && bill.data.projectId === 'NK-IMP-001');
r = await k(ADM, '/api/unit-bills/' + encodeURIComponent(bill.id) + '/pay', bayarFd(3200000));
cek('KENDALI bayar ATI', r.j.ok && r.j.sent, JSON.stringify(r.j).slice(0, 200));
const at = q('ati-website', `SELECT * FROM tu_tagihan WHERE ref='tagih-ati-1'`)[0];
cek('ATI: kas masuk 3,2 jt + bukti', at?.status === 'Dibayar' && q('ati-website', `SELECT nominal FROM kas WHERE id=${at.kas_id}`)[0]?.nominal === 3200000 && at.bukti_id, JSON.stringify(at));

// ===== TAJAMA → Natara (pekerjaan dari SPK) =====
const kNK = env('tajama-website', 'KUNCI_NK'); const ref = 'TJM-TAGIH-' + Date.now();
r = await signed(T, '/api/unit/pekerjaan', { ref, proyek: 'Losari', lokasi: 'Losari', pekerjaan: 'Railing', lingkup: 'x', items: [{ uraian: 'Railing', volume: 1, satuan: 'ls', harga: 8000000 }], nilai: 8000000, spk: { nomor: 'SPK-9', mulai: '2026-12-01', selesai: '2026-12-20' }, kontak: { nama: 'Budi', hp: '0811' } }, 'NK', kNK);
const TJ = (await fetch(T + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tjm': '1' }, body: JSON.stringify({ username: 'admin', password: 'rahasia123' }) })).headers.get('set-cookie')?.split(';')[0];
const uj = q('tajama-website', `SELECT job_id FROM unit_jobs WHERE ref='${ref}'`)[0];
r = await t(TJ, '/tagihan-unit', { job_id: uj?.job_id, nominal: 4000000, judul: 'Railing termin 1', keterangan: 'DP 50%' });
cek('TAJAMA tagihkan ke Natara', r.j.ok && r.j.terkirim, JSON.stringify(r.j));
cek('TAJAMA: jurnal tagihan terbit', q('tajama-website', `SELECT amount FROM finance_entries WHERE kind='tagihan' AND number='${r.j.nomor}'`)[0]?.amount === 4000000);
const tjNomor = r.j.nomor;
bill = (await k(ADM, '/api/unit-bills')).j.rows.find((x) => x.data.unit === 'TJM' && x.data.number === tjNomor);
cek('KENDALI menerima tagihan TAJAMA', bill?.data.amount === 4000000, JSON.stringify(bill?.data).slice(0, 200));
r = await k(ADM, '/api/unit-bills/' + encodeURIComponent(bill.id) + '/pay', (() => { const f = bayarFd(4000000); f.set('projectId', 'NK-IMP-001'); return f; })());
cek('KENDALI bayar TAJAMA', r.j.ok && r.j.sent, JSON.stringify(r.j).slice(0, 200));
const tt = q('tajama-website', `SELECT * FROM tu_tagihan WHERE nomor='${tjNomor}'`)[0];
cek('TAJAMA: kas masuk tercatat + bukti', tt?.status === 'Dibayar' && q('tajama-website', `SELECT amount FROM finance_entries WHERE id=${tt.kas_id} AND kind='kas_masuk'`)[0]?.amount === 4000000 && tt.bukti_id, JSON.stringify(tt));
r = await fetch(T + '/api/files/' + tt.bukti_id, { headers: { cookie: TJ } });
cek('TAJAMA: bukti bisa dibuka', r.status === 200, r.status);
r = await t(TJ, '/tagihan-unit', { job_id: uj?.job_id, nominal: 4000000, judul: 'Railing termin 2' });
const tj2 = r.j;
r = await t(TJ, `/tagihan-unit/${tj2.id}/batal`, { alasan: 'salah nominal' });
bill = (await k(ADM, '/api/unit-bills')).j.rows.find((x) => x.data.number === tj2.nomor);
cek('TAJAMA batalkan → KENDALI ikut Dibatalkan', r.j.ok && bill?.data.status === 'DIBATALKAN', JSON.stringify(bill?.data?.status));

// ===== Bangun Nusa → TAJAMA (tagihan internal) & TAJAMA membayar =====
execFileSync('python3', ['-c', `
import sqlite3,glob
f=[x for x in glob.glob('/home/claude/bangun-nusa/.wrangler/state/v3/d1/*/*.sqlite') if 'metadata' not in x][0]
c=sqlite3.connect(f); c.execute("INSERT OR IGNORE INTO internal_invoices (nomor, ke_unit, mode, total, jatuh_tempo) VALUES ('INV-UJI-TJM','TJM','per_order',750000,'2026-12-10')"); c.commit()`]);
const inv = q('bangun-nusa', `SELECT id FROM internal_invoices WHERE nomor='INV-UJI-TJM'`)[0];
s = await ssr(B, `/bn/tagihan/${inv.id}`, { cookie: BK });
cek('BN: tombol Tagihkan di tagihan internal', s.text.includes('Tagihkan ke TAJAMA'), s.status);
s = await ssr(B, '/bn/keuangan/tagihan', { cookie: BK, form: { unit: 'TJM', ref_jenis: 'invoice', ref: 'MR-TJM-UJI', ref_lokal: 'INV-UJI-TJM', judul: 'Material Bangun Nusa INV-UJI-TJM', nominal: '750000', kembali: `/bn/tagihan/${inv.id}` } });
cek('BN tagihkan ke TAJAMA', s.loc.includes('ok='), s.loc);
r = await t(TJ, '/tagihan-unit');
const tm = r.j.rows.find((x) => x.arah === 'masuk' && x.unit === 'BN');
cek('TAJAMA menerima tagihan BN', tm?.nominal === 750000, JSON.stringify(r.j).slice(0, 300));
const fd = new FormData(); fd.append('tanggal', '2026-11-26'); fd.append('nominal', '750000'); fd.append('bukti', new Blob([PNG], { type: 'image/png' }), 'tf.png');
r = await t(TJ, `/tagihan-unit/${tm.id}/bayar`, null, 'POST', fd);
cek('TAJAMA bayar BN + bukti', r.j.ok && r.j.terkirim, JSON.stringify(r.j));
cek('TAJAMA: pengeluaran tercatat', q('tajama-website', `SELECT amount FROM finance_entries WHERE number='${tm.nomor}' AND kind IN ('opex','bayar_mitra')`)[0]?.amount === 750000);
const bt = q('bangun-nusa', `SELECT * FROM tu_tagihan WHERE arah='keluar' AND ref_lokal='INV-UJI-TJM'`)[0];
cek('BN: kas masuk + tagihan internal LUNAS', bt?.status === 'Dibayar' && q('bangun-nusa', `SELECT status FROM internal_invoices WHERE id=${inv.id}`)[0].status === 'lunas', JSON.stringify(bt));
s = await ssr(B, `/bn/keuangan/tagihan/${bt.id}/tolak`, { cookie: BK, form: { alasan: 'dana belum masuk' } });
cek('BN tolak bukti → tagihan internal kembali belum', q('bangun-nusa', `SELECT status FROM internal_invoices WHERE id=${inv.id}`)[0].status === 'belum', s.loc);
cek('TAJAMA: pengeluaran dibatalkan', q('tajama-website', `SELECT COUNT(*) n FROM finance_entries WHERE number='${tm.nomor}' AND kind IN ('opex','bayar_mitra')`)[0].n === 0);

// ===== Ringkasan ke MAW =====
cek('Tidak ada tagihan tertunda di outbox', [['daarp-website'], ['ati-website'], ['bangun-nusa'], ['tajama-website']].every(([rp]) => q(rp, `SELECT COUNT(*) n FROM tu_outbox WHERE terkirim IS NULL`)[0].n === 0));

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
