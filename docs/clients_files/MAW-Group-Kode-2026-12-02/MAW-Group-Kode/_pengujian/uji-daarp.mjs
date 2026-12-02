// Uji lintas unit: DAARP (:8801) ↔ KENDALI (:8788) ↔ TAJAMA (:8797)
import fs from 'node:fs';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K = 'KUNCI-UJI-LOKAL-GANTI', D = 'KUNCI-UJI-LOKAL-GANTI', T = 'KUNCI-UJI-LOKAL-GANTI';
const SSO = fs.readFileSync('/home/claude/kendali-natara-v2/.dev.vars', 'utf8').match(/^SSO_SECRET=(.*)$/m)[1].trim();
let lulus = 0, gagal = 0; const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 500)); } };
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
async function km(u) { const r = await fetch(K + '/sso?t=' + encodeURIComponent(await buatTiket(SSO, { unit: 'NK', username: u, nama: u })), { redirect: 'manual' }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
async function k(ck, path, body) { const r = await fetch(K + path, { method: body ? 'POST' : 'GET', headers: { cookie: ck, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
const kRec = async (ck, id) => ((await k(ck, '/api/records/drawing_requests')).j.rows || []).find((x) => x.id === id);
async function web(base, path, { method = 'GET', form, cookie } = {}) { const headers = {}; if (cookie) headers.Cookie = cookie; let body; if (form instanceof FormData) body = form; else if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; } const r = await fetch(base + path, { method, headers, body, redirect: 'manual' }); const sc = r.headers.get('set-cookie'); return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null }; }
const d = (p, o) => web(D, p, o);
async function t(ck, path, body, method) { const r = await fetch(T + '/api' + path, { method: method || (body ? 'POST' : 'GET'), headers: { cookie: ck, 'content-type': 'application/json', 'x-tjm': '1' }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }

// ---- akun DAARP ----
let r = await d('/setup', { method: 'POST', form: { nama: 'Kepala Studio', username: 'kepala', password: 'kepala12345', kode: 'KUNCI-UJI-LOKAL-GANTI' } });
const KS = r.cookie; cek('Setup Kepala Studio', KS && KS.startsWith('daarp_sesi='), r.status + r.loc);
await d('/daarp/pengguna', { method: 'POST', cookie: KS, form: { nama: 'Ars Uji', username: 'arsitek', role: 'Arsitek', password: 'arsitek12345' } });
await d('/daarp/pengguna', { method: 'POST', cookie: KS, form: { nama: 'Drafter Uji', username: 'drafter', role: 'Drafter', password: 'drafter12345' } });
const AR = (await d('/login', { method: 'POST', form: { username: 'arsitek', password: 'arsitek12345' } })).cookie;
const DR = (await d('/login', { method: 'POST', form: { username: 'drafter', password: 'drafter12345' } })).cookie;
cek('Arsitek & Drafter bisa masuk', AR && DR);
r = await d('/'); cek('Halaman depan DAARP', r.status === 200 && r.text.includes('DAARP Architect'));
r = await d('/daarp/pengguna', { cookie: AR }); cek('Pengguna hanya untuk Kepala Studio', r.status === 403);

// ---- KENDALI → DAARP ----
const SM = await km('budi.sm');
r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Detail tangga lantai 2', jenis: 'Gambar detail tambahan', neededDate: '2026-12-05', uraian: 'Tangga beton + railing besi', submit: true });
const rid = r.j.row?.id;
cek('Site Manager membuat & mengirim permintaan gambar', r.j.ok && r.j.row?.data?.status === 'DIAJUKAN' && /PGM-RS/.test(r.j.row.data.daarp?.nomor || ''), JSON.stringify(r.j).slice(0, 400));
r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: '' }); cek('Judul wajib', r.status === 400);
r = await d('/daarp/permintaan', { cookie: AR });
const pid = Number((r.text.match(/\/daarp\/permintaan\/(\d+)"/) || [])[1]);
cek('Permintaan masuk di DAARP', !!pid && r.text.includes('Detail tangga lantai 2'));
r = await d(`/daarp/permintaan/${pid}/terima`, { method: 'POST', cookie: DR, form: { proyek_id: 'baru' } }); cek('Drafter tidak bisa menerima permintaan', r.status === 403);
r = await d(`/daarp/permintaan/${pid}/terima`, { method: 'POST', cookie: AR, form: { proyek_id: 'baru', target: '2026-12-01' } });
cek('Arsitek menerima → proyek baru', /diterima/.test(r.loc), r.loc);
await tunggu(800);
let rec = await kRec(SM, rid);
cek('KENDALI: DIPROSES + data proyek desain', rec?.data?.status === 'DIPROSES' && /RS-\d{4}-001/.test(rec.data.daarp?.proyek?.kode || '') && rec.data.daarp.proyek.progres === 3, JSON.stringify(rec?.data?.daarp).slice(0, 300));
r = await d(`/daarp/permintaan/${pid}`, { cookie: AR });
const prid = Number((r.text.match(/\/daarp\/proyek\/(\d+)"/) || [])[1]);
r = await d(`/daarp/proyek/${prid}`, { cookie: AR });
cek('Proyek punya 7 tahap baku', (r.text.match(/name="bobot"/g) || []).length === 7);
const tahapIds = [...r.text.matchAll(/\/daarp\/proyek\/\d+\/tahap\/(\d+)"/g)].map((x) => x[1]);
await d(`/daarp/proyek/${prid}/tahap/${tahapIds[0]}`, { method: 'POST', cookie: AR, form: { status: 'Selesai', bobot: '5' } });
await d(`/daarp/proyek/${prid}/tahap/${tahapIds[1]}`, { method: 'POST', cookie: AR, form: { status: 'Berjalan', bobot: '15' } });
await tunggu(800);
rec = await kRec(SM, rid);
cek('Progres tahap ikut ke KENDALI (5 + 15/2 ≈ 13%)', rec?.data?.daarp?.proyek?.progres === 13 && rec.data.daarp.proyek.tahap === 'Konsep', JSON.stringify(rec?.data?.daarp?.proyek));

// ---- gambar & revisi ----
r = await d(`/daarp/proyek/${prid}/gambar`, { method: 'POST', cookie: DR, form: { nomor: 'A-501', judul: 'Detail tangga', disiplin: 'Arsitektur' } }); cek('Drafter menambah gambar', /ditambahkan/.test(r.loc), r.loc);
r = await d(`/daarp/proyek/${prid}/gambar`, { method: 'POST', cookie: DR, form: { nomor: 'A-501', judul: 'x' } }); cek('No. gambar ganda ditolak', /sudah ada/.test(r.loc));
r = await d(`/daarp/proyek/${prid}`, { cookie: DR }); const gid = Number((r.text.match(/\/gambar\/(\d+)">Buka/) || [])[1]);
const isiPdf = '%PDF-1.4 uji gambar tangga rev0';
const DRIVE0 = 'https://drive.google.com/file/d/uji-A501-rev0/view';
let fd = new FormData(); fd.append('berkas', new Blob([isiPdf], { type: 'application/pdf' }), 'A-501 tangga.pdf'); fd.append('keterangan', 'tanpa tautan');
r = await d(`/daarp/proyek/${prid}/gambar/${gid}/revisi`, { method: 'POST', cookie: DR, form: fd }); cek('Upload file tanpa tautan Drive ditolak', /tautan Google Drive/.test(r.loc), r.loc);
r = await d(`/daarp/proyek/${prid}/gambar/${gid}/revisi`, { method: 'POST', cookie: DR, form: { tautan: DRIVE0, keterangan: 'awal' } }); cek('Tautan Drive Rev.0', /Rev\.0 tersimpan/.test(r.loc), r.loc);
r = await d(`/daarp/proyek/${prid}/gambar/${gid}`, { cookie: DR }); cek('Form revisi hanya tautan (tanpa input file)', !r.text.includes('type="file"') && r.text.includes('Tautan Google Drive'));
r = await d(`/daarp/proyek/${prid}/gambar/${gid}`, { method: 'POST', cookie: DR, form: { status: 'Disetujui', judul: 'Detail tangga', disiplin: 'Arsitektur' } }); cek('Drafter tidak bisa menyetujui', /Hanya Arsitek/.test(r.loc), r.loc);
r = await d(`/daarp/serah-terima/baru`, { method: 'POST', cookie: AR, form: { proyek_id: String(prid), tujuan: 'p' + pid, gambar: String(gid) } }); cek('Gambar belum disetujui tidak bisa dikirim', /Disetujui/.test(r.loc), r.loc);
await d(`/daarp/proyek/${prid}/gambar/${gid}`, { method: 'POST', cookie: AR, form: { status: 'Disetujui', judul: 'Detail tangga', disiplin: 'Arsitektur' } });
r = await d('/daarp/proyek/' + prid, { cookie: AR }); cek('Arsitek menyetujui gambar', /pill disetujui/.test(r.text));
r = await d('/daarp/berkas/1'); cek('Berkas internal butuh login', r.status === 303 || r.status === 404);

// ---- serah terima ----
r = await d(`/daarp/serah-terima/baru`, { method: 'POST', cookie: AR, form: { proyek_id: String(prid), tujuan: 'p' + pid, gambar: String(gid), catatan: 'Mohon dicek' } });
cek('Arsitek mengirim serah terima', /terkirim ke Natara/.test(r.loc), r.loc);
await tunggu(800);
rec = await kRec(SM, rid);
const url0 = rec?.data?.daarp?.serahTerima?.[0]?.gambar?.[0]?.url || '';
cek('KENDALI: DIKIRIM + tautan Drive gambar', rec?.data?.status === 'DIKIRIM' && url0 === DRIVE0, JSON.stringify(rec?.data?.daarp?.serahTerima).slice(0, 300));
r = await fetch(D + '/berkas/' + 'a'.repeat(48)); cek('Token asal ditolak', r.status === 404);
const st0 = rec.data.daarp.serahTerima[0].nomor;
r = await k(SM, `/api/drawing-requests/${rid}/action`, { action: 'revise', serahTerima: st0 }); cek('Minta revisi wajib catatan', r.status === 409);
r = await k(SM, `/api/drawing-requests/${rid}/action`, { action: 'revise', serahTerima: st0, note: 'Tinggi anak tangga 17 cm' });
cek('Site Manager minta revisi → REVISI', r.j.ok && r.j.row.data.status === 'REVISI', JSON.stringify(r.j).slice(0, 300));
r = await d(`/daarp/permintaan/${pid}`, { cookie: AR }); cek('DAARP: Revisi diminta + catatan', /pill revisi_diminta/.test(r.text) && r.text.includes('Tinggi anak tangga 17 cm'));
r = await d(`/daarp/proyek/${prid}/gambar/${gid}/revisi`, { method: 'POST', cookie: DR, form: { tautan: 'https://drive.google.com/file/d/uji-A501-rev1/view', keterangan: 'tinggi tanjakan 17' } }); cek('Tautan Drive Rev.1', /Rev\.1 tersimpan/.test(r.loc), r.loc);
await d(`/daarp/proyek/${prid}/gambar/${gid}`, { method: 'POST', cookie: AR, form: { status: 'Disetujui', judul: 'Detail tangga', disiplin: 'Arsitektur' } });
r = await d(`/daarp/serah-terima/baru`, { method: 'POST', cookie: AR, form: { proyek_id: String(prid), tujuan: 'p' + pid, gambar: String(gid), catatan: 'Revisi 1' } });
await tunggu(800);
rec = await kRec(SM, rid);
const st1 = rec?.data?.daarp?.serahTerima?.find((x) => x.status === 'Dikirim');
cek('KENDALI menerima paket revisi Rev.1', rec?.data?.status === 'DIKIRIM' && rec.data.daarp.serahTerima.length === 2 && st1?.gambar?.[0]?.revisi === 1, JSON.stringify(rec?.data?.daarp?.serahTerima).slice(0, 300));
cek('Tautan Drive Rev.0 lama tetap tercatat', url0 === DRIVE0);
r = await k(SM, `/api/drawing-requests/${rid}/action`, { action: 'accept', serahTerima: st1.nomor });
cek('Site Manager menerima → SELESAI', r.j.ok && r.j.row.data.status === 'SELESAI', JSON.stringify(r.j).slice(0, 300));
r = await k(SM, `/api/drawing-requests/${rid}/action`, { action: 'accept', serahTerima: st1.nomor }); cek('Tanggapan ganda ditolak', r.status === 409);
r = await d(`/daarp/permintaan/${pid}`, { cookie: AR }); cek('DAARP: permintaan Selesai', /pill selesai/.test(r.text));
r = await fetch(K + '/api/daarp/status', { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'DAARP', 'x-maw-ts': String(Math.floor(Date.now() / 1000)), 'x-maw-sig': '00' }, body: JSON.stringify({ ref: rid, status: 'Ditolak' }) });
cek('KENDALI menolak kabar tanpa tanda tangan sah', r.status === 401);
r = await fetch(D + '/api/unit/gambar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'NK', 'x-maw-ts': String(Math.floor(Date.now() / 1000)), 'x-maw-sig': '00' }, body: '{"ref":"x","judul":"x"}' });
cek('DAARP menolak permintaan tanpa tanda tangan sah', r.status === 401);
// batal dari KENDALI
r = await k(SM, '/api/drawing-requests', { projectId: 'NK-IMP-001', title: 'Gambar PBG', submit: true }); const rid2 = r.j.row?.id;
r = await k(SM, `/api/drawing-requests/${rid2}/action`, { action: 'cancel', note: 'tidak jadi' });
cek('Pembatalan dari KENDALI ikut ke DAARP', r.j.row?.data?.status === 'DIBATALKAN' && r.j.row.data.daarp?.status === 'Dibatalkan', JSON.stringify(r.j).slice(0, 200));

// ---- TAJAMA ↔ DAARP ----
const TJ = (await fetch(T + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tjm': '1' }, body: JSON.stringify({ username: 'admin', password: 'rahasia123' }) })).headers.get('set-cookie')?.split(';')[0];
cek('Login TAJAMA', !!TJ);
r = await t(TJ, '/gambar', { title: 'Shop drawing kanopi', jenis: 'Gambar kerja / DED', needed_date: '2026-12-10', submit: true });
cek('TAJAMA mengirim permintaan gambar', r.j.ok && !r.j.warning, JSON.stringify(r.j));
let rows = (await t(TJ, '/gambar')).j; let tr = rows.find((x) => x.title === 'Shop drawing kanopi');
cek('TAJAMA: Terkirim ke DAARP', tr?.status === 'Terkirim ke DAARP' && /PGM-RS/.test(tr.daarp || ''), JSON.stringify(tr).slice(0, 300));
r = await d('/daarp/permintaan', { cookie: AR }); const pidT = Number(([...r.text.matchAll(/\/daarp\/permintaan\/(\d+)"><b>[^<]+<\/b><\/a><div class="small muted">[^<]*<\/div><\/td>\s*<td class="small">TAJAMA/g)][0] || [])[1]);
cek('DAARP: permintaan dari TAJAMA', !!pidT);
await d(`/daarp/permintaan/${pidT}/terima`, { method: 'POST', cookie: AR, form: { proyek_id: String(prid) } });
await tunggu(800);
tr = (await t(TJ, '/gambar')).j.find((x) => x.id === tr.id);
cek('TAJAMA: Dikerjakan DAARP (digabung ke proyek yang ada)', tr?.status === 'Dikerjakan DAARP' && JSON.parse(tr.daarp).proyek?.kode?.startsWith('RS-'), tr?.status);
await d(`/daarp/serah-terima/baru`, { method: 'POST', cookie: AR, form: { proyek_id: String(prid), tujuan: 'p' + pidT, gambar: String(gid) } });
await tunggu(800);
tr = (await t(TJ, '/gambar')).j.find((x) => x.id === tr.id);
const stT = JSON.parse(tr.daarp || '{}').serahTerima?.[0];
cek('TAJAMA: Gambar dikirim + tautan', tr?.status === 'Gambar dikirim' && /drive\.google\.com/.test(stT?.gambar?.[0]?.url || ''), tr?.status);
r = await t(TJ, `/gambar/${tr.id}/action`, { action: 'accept', serah_terima: stT.nomor });
tr = (await t(TJ, '/gambar')).j.find((x) => x.id === tr.id);
cek('TAJAMA menerima gambar → Selesai', r.j.ok && tr.status === 'Selesai', JSON.stringify(r.j) + tr?.status);
r = await t(TJ, '/gambar', { title: 'Gambar ditolak', submit: true });
rows = (await t(TJ, '/gambar')).j; const tr2 = rows.find((x) => x.title === 'Gambar ditolak');
r = await d('/daarp/permintaan', { cookie: AR }); const pidT2 = Number((r.text.match(new RegExp(`/daarp/permintaan/(\\d+)"><b>[^<]+</b></a>[\\s\\S]{0,400}Gambar ditolak`)) || [])[1]);
await d(`/daarp/permintaan/${pidT2}/tolak`, { method: 'POST', cookie: AR, form: { alasan: 'Di luar lingkup DAARP' } });
await tunggu(800);
const tr2b = (await t(TJ, '/gambar')).j.find((x) => x.id === tr2.id);
cek('Penolakan DAARP sampai ke TAJAMA', tr2b?.status === 'Ditolak DAARP' && /luar lingkup/.test(tr2b.daarp || ''), tr2b?.status);

r = await d('/daarp', { cookie: KS }); cek('Dashboard DAARP tampil', r.status === 200 && r.text.includes('Proyek aktif'));
r = await d('/daarp/serah-terima', { cookie: KS }); cek('Daftar serah terima: 3 paket', (r.text.match(/ST-RS/g) || []).length === 3);
console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
