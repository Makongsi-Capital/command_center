// Uji lintas unit: website ATI (:8799) ↔ KENDALI (:8788) ↔ Bangun Nusa (:8790)
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { buatTiket } from '/home/claude/sipatuo/src/lib/sso.js';
const K = 'KUNCI-UJI-LOKAL-GANTI', A = 'http://127.0.0.1:8799', B = 'KUNCI-UJI-LOKAL-GANTI';
const SSO = fs.readFileSync('/home/claude/kendali-natara-v2/.dev.vars', 'utf8').match(/^SSO_SECRET=(.*)$/m)[1].trim();
let lulus = 0, gagal = 0; const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 500)); } };
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
async function km(u) { const r = await fetch(K + '/sso?t=' + encodeURIComponent(await buatTiket(SSO, { unit: 'NK', username: u, nama: u })), { redirect: 'manual' }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
async function k(ck, path, { method = 'GET', body } = {}) { const h = { cookie: ck }; let b = body; if (body) { h['content-type'] = 'application/json'; b = JSON.stringify(body); } const r = await fetch(K + path, { method, headers: h, body: b }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, j }; }
async function kall(ck, c) { return (await k(ck, '/api/records/' + c)).j.rows || []; }
async function web(base, path, { method = 'GET', form, cookie } = {}) { const headers = {}; if (cookie) headers.Cookie = cookie; let body; if (form) { body = form instanceof URLSearchParams ? form : new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; } const r = await fetch(base + path, { method, headers, body, redirect: 'manual' }); const sc = r.headers.get('set-cookie'); return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null }; }
const a = (path, o) => web(A, path, o), bn = (path, o) => web(B, path, o);
const sqlK = (q) => execSync(`cd /home/claude/kendali-natara-v2 && node_modules/.bin/wrangler d1 execute ${JSON.parse(fs.readFileSync('/home/claude/kendali-natara-v2/wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')).d1_databases[0].database_name} --local --command ${JSON.stringify(q)}`, { stdio: 'pipe' }).toString();

// ---- data lama ATI di KENDALI (dibuat sebelum website ATI) ----
const now = new Date().toISOString();
const rec = (c, id, d) => `INSERT OR REPLACE INTO app_records(collection,id,data_json,updated_at) VALUES('${c}','${id}','${JSON.stringify(d).replace(/'/g, "''")}','${now}')`;
sqlK([
  rec('tukang', 'tk-lama-1', { atiId: 'ATI-0007', name: 'Andi Lama', phone: '0811', workerType: 'TUKANG', atiLevel: 'L3', skill1: 'Pasangan Batu & Plester', skill2: 'Acian Lama', rating: 82, dailyRate: 150000, status: 'AKTIF', availability: 'HARIAN' }),
  rec('tukang', 'tk-lama-2', { name: 'Budi Lama', workerType: 'HELPER', atiLevel: 'L0', status: 'AKTIF' }),
  rec('ati_assessments', 'as-lama-1', { workerId: 'tk-lama-1', projectId: 'NK-IMP-001', date: '2026-10-01', quality: 4, productivity: 4, discipline: 5, safety: 4, teamwork: 4, score: 82, notes: 'rapi' }),
  rec('pelatihan', 'pl-1', { workerId: 'tk-lama-1', name: 'Plester dasar', date: '2026-09-01', trainer: 'Pak Instruktur', status: 'LULUS' }),
  rec('pelatihan', 'pl-2', { workerId: 'tk-lama-2', name: 'Plester dasar', date: '2026-09-01', trainer: 'Pak Instruktur', status: 'REMEDIAL' }),
  rec('ati_field_issues', 'is-1', { date: '2026-10-05', workerId: 'tk-lama-2', problem: 'Sering terlambat', status: 'IN PROGRESS' }),
  rec('ati_issue_evaluations', 'ev-1', { issueId: 'is-1', date: '2026-10-12', rootCause: 'jarak rumah', resolution: 'pindah mess', status: 'OPEN' }),
].join('; '));

// ---- akun ATI ----
let r = await a('/setup', { method: 'POST', form: { nama: 'Kepala ATI', username: 'kepala', password: 'kepala12345', kode: 'uji-ati-123' } });
const KP = r.cookie || (await a('/login', { method: 'POST', form: { username: 'kepala', password: 'kepala12345' } })).cookie;
cek('Setup Kepala ATI', KP && KP.startsWith('ati_sesi='), r.status + r.loc);
await a('/ati/pengguna', { method: 'POST', cookie: KP, form: { nama: 'Admin ATI', username: 'admin.ati', role: 'Admin ATI', password: 'admin12345' } });
await a('/ati/pengguna', { method: 'POST', cookie: KP, form: { nama: 'Instruktur', username: 'instr', role: 'Instruktur ATI', password: 'instr12345' } });
const AD = (await a('/login', { method: 'POST', form: { username: 'admin.ati', password: 'admin12345' } })).cookie;
const IN = (await a('/login', { method: 'POST', form: { username: 'instr', password: 'instr12345' } })).cookie;
cek('Admin & Instruktur ATI bisa masuk', AD && IN);
r = await a('/', {}); cek('Halaman depan publik ATI', r.status === 200 && r.text.includes('Akademi Tukang Indonesia'));
r = await a('/ati/impor', { cookie: AD }); cek('Impor hanya untuk Kepala ATI', r.status === 403);

// ---- impor dari KENDALI ----
r = await a('/ati/impor', { method: 'POST', cookie: KP });
cek('Impor dari KENDALI: 2 tukang, 1 asesmen, 1 pelatihan, 1 masalah, 1 evaluasi', /2 tukang, 1 asesmen, 1 pelatihan, 1 masalah, 1 evaluasi/.test(r.loc), r.loc);
r = await a('/ati/impor', { method: 'POST', cookie: KP });
cek('Impor ulang tidak menggandakan', /0 tukang, 0 asesmen, 0 pelatihan, 0 masalah, 0 evaluasi/.test(r.loc), r.loc);
r = await a('/ati/tukang', { cookie: AD });
cek('Andi (L3) → Mahir dengan ATI ID lama ATI-0007', r.text.includes('Andi Lama') && r.text.includes('ATI-0007') && /Andi Lama[\s\S]{0,600}mahir/i.test(r.text), r.text.slice(0, 0));
const idAndi = Number((r.text.match(/href="\/ati\/tukang\/(\d+)"><b>Andi Lama/) || [])[1]);
r = await a(`/ati/tukang/${idAndi}`, { cookie: AD });
cek('Nilai skill awal dari rating (82) & skill2 baru masuk daftar', r.text.includes('Pasangan Batu &amp; Plester') && r.text.includes('82') && r.text.includes('Acian Lama'));
r = await a('/ati/pelatihan', { cookie: AD });
cek('Pelatihan per peserta digabung jadi satu pelatihan', (r.text.match(/Plester dasar/g) || []).length === 1);
await tunggu(800);
let SM = await km('budi.sm'), KA = await km('admin');
let tk = await kall(KA, 'tukang');
const andiK = tk.find((x) => x.id === 'tk-lama-1');
cek('KENDALI: tukang lama mendapat ATI ID & level baru (salinan dari ATI)', andiK?.data?.atiManaged && andiK.data.atiId === 'ATI-0007' && andiK.data.atiLevel === 'Mahir', JSON.stringify(andiK?.data).slice(0, 300));
cek('KENDALI: Budi juga mendapat ATI ID baru', /^ATI-\d{4}$/.test(tk.find((x) => x.id === 'tk-lama-2')?.data?.atiId || ''));

// ---- KENDALI tidak lagi mengubah data ATI ----
r = await k(KA, '/api/records/tukang', { method: 'POST', body: { id: 'x1', data: { name: 'Baru di KENDALI', workerType: 'TUKANG' } } });
cek('KENDALI menolak tambah tukang (dikelola ATI)', r.status === 409, JSON.stringify(r.j));
r = await k(KA, '/api/records/ati_assessments', { method: 'POST', body: { id: 'x2', data: {} } });
cek('KENDALI menolak tambah asesmen', r.status === 409);
r = await k(KA, '/api/auth/me'); cek('KENDALI memberi tahu frontend alamat ATI', !!r.j.ati?.url, JSON.stringify(r.j.ati));

// ---- tukang baru di ATI → muncul di KENDALI ----
r = await a('/ati/tukang/baru', { method: 'POST', cookie: KP, form: { nama: 'Candra Baru', no_hp: '0822', jenis_tenaga: 'TUKANG', level: 'Terampil', ketersediaan: 'HARIAN', status: 'AKTIF', tarif_harian: '140.000', 'skill:Pasangan Batu & Plester': '75' } });
const idCandra = Number((r.loc.match(/\/ati\/tukang\/(\d+)/) || [])[1]);
cek('Kepala ATI menambah tukang baru', !!idCandra, r.loc);
r = await a('/ati/tukang/baru', { method: 'POST', cookie: IN, form: { nama: 'X' } }); cek('Instruktur tidak bisa menambah tukang', r.status === 403);
await tunggu(800); tk = await kall(KA, 'tukang');
const candraK = tk.find((x) => x.data.name === 'Candra Baru');
cek('Tukang baru tersalin ke KENDALI (untuk absensi & upah)', candraK?.data?.atiManaged && candraK.data.dailyRate === 140000 && candraK.data.skill1 === 'Pasangan Batu & Plester', JSON.stringify(candraK?.data).slice(0, 300));

// ---- asesmen ATI → nilai skill naik & tersinkron ----
r = await a('/ati/asesmen/baru', { method: 'POST', cookie: IN, form: { tukang_id: String(idCandra), tanggal: '2026-11-20', skill: 'Pasangan Batu & Plester', mutu: '5', produktivitas: '5', disiplin: '5', k3: '4', kerjasama: '5' } });
cek('Instruktur menilai Candra (skor 98)', /skor 98/.test(r.loc), r.loc);
await tunggu(800); tk = await kall(KA, 'tukang');
cek('Nilai skill baru ikut ke KENDALI', tk.find((x) => x.data.name === 'Candra Baru')?.data?.atiSkills?.[0]?.nilai === 98, JSON.stringify(tk.find((x) => x.data.name === 'Candra Baru')?.data?.atiSkills));

// ---- permintaan tukang KENDALI → ATI ----
const me = (await k(SM, '/api/auth/me')).j.user;
r = await k(SM, '/api/records/ati_work_requests', { method: 'POST', body: { id: 'req-1', data: { projectId: 'NK-IMP-001', date: '2026-11-22', requestedByUserId: me.id, workPackage: 'Plester lantai 2', requiredWorkers: 2, requiredSkill: 'Pasangan Batu & Plester', startDate: '2026-11-25', endDate: '2026-12-10', status: 'DRAFT' } } });
cek('Site Manager membuat permintaan tukang (draft)', r.j.ok, JSON.stringify(r.j).slice(0, 300));
r = await k(SM, '/api/ati/ati_work_requests/req-1/action', { method: 'POST', body: { action: 'submit' } });
cek('Kirim ke ATI → DIAJUKAN dengan nomor ATI', r.j.ok && r.j.row.data.status === 'DIAJUKAN' && /PTK-ATI/.test(r.j.row.data.ati?.nomor || ''), JSON.stringify(r.j).slice(0, 400));
r = await k(KA, '/api/ati/ati_work_requests/req-1/action', { method: 'POST', body: { action: 'process' } });
cek('KENDALI tidak bisa memproses (dilakukan di ATI)', r.status === 409);
r = await a('/ati/permintaan', { cookie: AD });
const pid = Number((r.text.match(/\/ati\/permintaan\/(\d+)"/) || [])[1]);
cek('Permintaan masuk di ATI', !!pid && r.text.includes('Plester lantai 2'));
await a(`/ati/permintaan/${pid}/aksi`, { method: 'POST', cookie: AD, form: { aksi: 'proses' } });
await tunggu(800);
cek('KENDALI: DIPROSES', (await kall(SM, 'ati_work_requests')).find((x) => x.id === 'req-1')?.data?.status === 'DIPROSES');
r = await a(`/ati/permintaan/${pid}`, { cookie: AD });
cek('Kandidat cocok keahlian: Andi & Candra, Budi tidak', r.text.includes('Andi Lama') && r.text.includes('Candra Baru') && !/value="\d+"[^>]*><\/td><td><a href="\/ati\/tukang\/\d+">Budi Lama/.test(r.text));
const f = new URLSearchParams(); f.append('skill', 'Pasangan Batu & Plester'); f.append('tukang', String(idAndi)); f.append('tukang', String(idCandra));
r = await a(`/ati/permintaan/${pid}/tugaskan`, { method: 'POST', cookie: AD, form: f });
cek('Admin ATI menugaskan 2 tukang', /2 tukang ditugaskan/.test(r.loc), r.loc);
await tunggu(800);
let req = (await kall(SM, 'ati_work_requests')).find((x) => x.id === 'req-1');
cek('KENDALI: TERPENUHI + daftar tukang dari ATI', req?.data?.status === 'TERPENUHI' && req.data.ati.tukang.length === 2 && req.data.ati.tukang.some((t) => t.nama === 'Candra Baru' && t.tarifHarian === 140000), JSON.stringify(req?.data?.ati).slice(0, 400));
r = await a(`/ati/permintaan/${pid}`, { cookie: AD });
cek('Tukang yang sudah ditugaskan tidak muncul lagi sebagai kandidat', !/name="tukang" value="\d+"/.test(r.text));

// ---- absensi di KENDALI terbaca di ATI ----
r = await k(SM, '/api/records/daily_workers', { method: 'POST', body: { id: 'dw-1', data: { projectId: 'NK-IMP-001', workerId: candraK.id, workerName: 'Candra Baru', date: '2026-11-20', attendanceStatus: 'HADIR', dailyRate: 140000, amount: 140000, status: 'RECORDED' } } });
cek('Absensi Candra tercatat di KENDALI', r.j.ok, JSON.stringify(r.j).slice(0, 200));
r = await a(`/ati/tukang/${idCandra}?kehadiran=1`, { cookie: AD });
cek('ATI menampilkan kehadiran & upah dari KENDALI', r.text.includes('2026-11-20') && /140\.000/.test(r.text) && r.text.includes('HADIR'), (r.text.match(/Kehadiran[\s\S]{0,600}/) || [''])[0]);

// ---- selesai ----
r = await k(SM, '/api/ati/ati_work_requests/req-1/action', { method: 'POST', body: { action: 'complete', notes: 'pekerjaan selesai' } });
cek('Site Manager menyelesaikan → SELESAI', r.j.ok && r.j.row.data.status === 'SELESAI', JSON.stringify(r.j).slice(0, 300));
r = await a(`/ati/permintaan/${pid}`, { cookie: AD });
cek('ATI: permintaan Selesai, tukang kembali tersedia', /pill selesai/.test(r.text) && !/pill ditugaskan/.test(r.text));

// ---- permintaan dibatalkan ----
await k(SM, '/api/records/ati_work_requests', { method: 'POST', body: { id: 'req-2', data: { projectId: 'NK-IMP-001', date: '2026-11-22', requestedByUserId: me.id, workPackage: 'Bongkar bekisting', requiredWorkers: 1, workerCategory: 'helper', status: 'DRAFT' } } });
r = await k(SM, '/api/ati/ati_work_requests/req-2/action', { method: 'POST', body: { action: 'submit' } });
r = await k(SM, '/api/ati/ati_work_requests/req-2/action', { method: 'POST', body: { action: 'cancel', notes: 'tidak jadi' } });
cek('Pembatalan dari KENDALI ikut ke ATI', r.j.row?.data?.status === 'DIBATALKAN' && r.j.row.data.ati.status === 'Dibatalkan', JSON.stringify(r.j).slice(0, 300));
r = await fetch(K + '/api/ati/status', { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'ATI', 'x-maw-ts': String(Math.floor(Date.now() / 1000)), 'x-maw-sig': '00' }, body: '{"ref":"req-1"}' });
cek('Kabar ATI tanpa tanda tangan sah ditolak KENDALI', r.status === 401);
r = await fetch(A + '/api/unit/permintaan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'NK', 'x-maw-ts': String(Math.floor(Date.now() / 1000)), 'x-maw-sig': '00' }, body: '{"ref":"z"}' });
cek('ATI menolak permintaan tanpa tanda tangan sah', r.status === 401);

// ---- masalah lapangan ----
r = await a('/ati/masalah/baru', { method: 'POST', cookie: AD, form: { tanggal: '2026-11-21', kategori: 'Masalah tim', proyek: 'Kayana', uraian: 'Tim plester kurang koordinasi', pic: 'Admin' } });
const mid = Number((r.loc.match(/\/ati\/masalah\/(\d+)/) || [])[1]);
cek('Admin mencatat masalah tim', !!mid, r.loc);
await a(`/ati/masalah/${mid}/status`, { method: 'POST', cookie: AD, form: { aksi: 'mulai' } });
r = await a(`/ati/masalah/${mid}/evaluasi`, { method: 'POST', cookie: AD, form: { hasil: 'Selesai' } }); cek('Admin tidak bisa mengisi evaluasi (Instruktur)', r.status === 403);
r = await a(`/ati/masalah/${mid}/evaluasi`, { method: 'POST', cookie: IN, form: { tanggal: '2026-11-28', hasil: 'Selesai', akar: 'pembagian kerja', tindakan: 'briefing pagi' } });
cek('Evaluasi pekanan Selesai → menunggu ditutup', /menunggu ditutup/.test(r.loc), r.loc);
r = await a(`/ati/masalah/${mid}/status`, { method: 'POST', cookie: AD, form: { aksi: 'tutup' } }); cek('Admin tidak bisa menutup', /Tidak berwenang/.test(r.loc));
r = await a(`/ati/masalah/${mid}/status`, { method: 'POST', cookie: KP, form: { aksi: 'tutup', catatan: 'beres' } });
r = await a(`/ati/masalah/${mid}`, { cookie: KP }); cek('Kepala ATI menutup masalah', /pill closed/.test(r.text));

// ---- request material ATI → Bangun Nusa ----
const KT = (await bn('/login', { method: 'POST', form: { username: 'kepala', password: 'kepala12345' } })).cookie || (await bn('/setup', { method: 'POST', form: { nama: 'Kepala Toko', username: 'kepala', password: 'kepala12345', kode: fs.readFileSync('/home/claude/bangun-nusa/.dev.vars', 'utf8').match(/^SETUP_KODE=(.*)$/m)[1].trim() } })).cookie;
const fm = new URLSearchParams({ keperluan: 'Pelatihan plester angkatan 3', tgl_butuh: '2026-12-01', alamat: 'Workshop ATI', kontak: 'Instruktur', lanjut: 'ajukan' });
for (const [n, s, sat, q, h] of [['Semen Tonasa 50 kg', 'PCC', 'sak', '10', '60000'], ['Pasir pasang', '', 'm3', '2', '']]) { fm.append('i_nama', n); fm.append('i_spek', s); fm.append('i_satuan', sat); fm.append('i_qty', q); fm.append('i_harga', h); }
r = await a('/ati/material/baru', { method: 'POST', cookie: IN, form: fm });
const mrid = Number((r.loc.match(/\/ati\/material\/(\d+)/) || [])[1]);
cek('Instruktur membuat & mengajukan request material', /Diajukan/.test(r.loc), r.loc);
r = await a(`/ati/material/${mrid}/aksi`, { method: 'POST', cookie: AD, form: { aksi: 'teruskan' } }); cek('Belum di-ACC tidak bisa diteruskan', /tidak sesuai/.test(r.loc));
r = await a(`/ati/material/${mrid}/aksi`, { method: 'POST', cookie: AD, form: { aksi: 'acc' } }); cek('Admin tidak bisa ACC', /tidak sesuai/.test(r.loc));
await a(`/ati/material/${mrid}/aksi`, { method: 'POST', cookie: KP, form: { aksi: 'acc' } });
r = await a(`/ati/material/${mrid}/aksi`, { method: 'POST', cookie: AD, form: { aksi: 'teruskan', cara_bayar: 'per_order' } });
r = await a(`/ati/material/${mrid}`, { cookie: AD });
cek('Admin ATI meneruskan ke Bangun Nusa', /Terkirim ke Bangun Nusa/.test(r.text) && /ORD-BN/.test(r.text), (r.text.match(/alert[^<]*<\/div>/) || [''])[0]);
let p = await bn('/bn/order', { cookie: KT });
const oid = Number([...p.text.matchAll(/\/bn\/order\/(\d+)"/g)].map((x) => Number(x[1])).sort((x, y) => y - x)[0]);
p = await bn(`/bn/order/${oid}`, { cookie: KT });
cek('Order ATI tampil di Bangun Nusa', p.text.includes('Pelatihan plester angkatan 3') && p.text.includes('Rp 60.000'));
const itemIds = [...p.text.matchAll(/name="item" value="(\d+)"/g)].map((x) => x[1]);
const fb = new URLSearchParams(); itemIds.forEach((x, i) => { fb.append('item', x); fb.append('material', ''); fb.append('qty', ['10', '2'][i]); fb.append('harga', ['65000', '250000'][i]); fb.append('ket', ''); }); fb.append('keterangan', 'Harga semen 65rb'); fb.append('aksi', 'terima');
p = await bn(`/bn/order/${oid}/putus`, { method: 'POST', cookie: KT, form: fb });
await tunggu(1500);
r = await a(`/ati/material/${mrid}`, { cookie: AD });
cek('Kabar BN masuk ATI: negosiasi harga', /pill negosiasi_harga/.test(r.text) && r.text.includes('Setujui harga Bangun Nusa'), p.loc);
r = await a(`/ati/material/${mrid}/nego`, { method: 'POST', cookie: AD, form: { aksi: 'setuju', catatan: 'ok' } });
r = await a(`/ati/material/${mrid}`, { cookie: AD });
cek('Admin ATI menyetujui harga → diterima Bangun Nusa', /Diterima Bangun Nusa/.test(r.text), (r.text.match(/alert[^<]*<\/div>/) || [''])[0]);
const fs2 = new URLSearchParams(); itemIds.forEach((x, i) => { fs2.append('item', x); fs2.append('qty', ['10', '2'][i]); }); fs2.append('pengantar', ''); fs2.append('kendaraan', 'DD 2');
await bn(`/bn/order/${oid}/siapkan`, { method: 'POST', cookie: KT, form: fs2 });
p = await bn(`/bn/order/${oid}`, { cookie: KT }); const d1 = (p.text.match(/\/kirim\/(\d+)/) || [])[1];
await bn(`/bn/order/${oid}/kirim/${d1}`, { method: 'POST', cookie: KT, form: { pengantar: 'Pak Udin', kendaraan: 'DD 2', perkiraan_tiba: '2026-12-01' } });
await bn(`/bn/order/${oid}/sampai/${d1}`, { method: 'POST', cookie: KT, form: { catatan: '' } });
await tunggu(1500);
r = await a(`/ati/material/${mrid}`, { cookie: IN });
const sj = (r.text.match(/name="surat_jalan" value="([^"]+)"/) || [])[1];
cek('Barang sampai → tombol Diterima di ATI', /Barang sampai/.test(r.text) && !!sj);
r = await a(`/ati/material/${mrid}/terima`, { method: 'POST', cookie: IN, form: { surat_jalan: sj, catatan: 'lengkap' } });
r = await a(`/ati/material/${mrid}`, { cookie: IN });
cek('Instruktur menekan Diterima → Selesai', /pill selesai/.test(r.text), (r.text.match(/alert[^<]*<\/div>/) || [''])[0]);
p = await bn(`/bn/order/${oid}`, { cookie: KT }); cek('Order di Bangun Nusa selesai', /Selesai/i.test(p.text));


// ---- hapus tukang (data contoh) → salinan di KENDALI ikut hilang ----
r = await a('/ati/tukang/baru', { method: 'POST', cookie: KP, form: { nama: 'Contoh Hapus', jenis_tenaga: 'TUKANG', level: 'Pemula', ketersediaan: 'HARIAN', status: 'NONAKTIF' } });
const hid = (r.loc.match(/\/ati\/tukang\/(\d+)/) || [])[1];
await tunggu(500);
const hk = (await kall(await km('admin'), 'tukang')).find((x) => x.data.name === 'Contoh Hapus');
cek('Tukang contoh tersalin ke KENDALI', hid && hk, r.loc);
r = await a(`/ati/tukang/${hid}`, { cookie: KP }); cek('Tombol hapus tampil', r.text.includes('Hapus tukang ini'));
r = await a(`/ati/tukang/${hid}/hapus`, { method: 'POST', cookie: IN }); cek('Instruktur tidak bisa hapus tukang', r.status === 403);
r = await a(`/ati/tukang/${hid}/hapus`, { method: 'POST', cookie: KP });
cek('Kepala ATI hapus tukang', r.loc.startsWith('/ati/tukang?') || r.loc.startsWith('/ati/tukang'), r.status + r.loc);
r = await a(`/ati/tukang/${hid}`, { cookie: KP }); cek('Tukang hilang di ATI', r.status === 404);
await tunggu(500);
cek('Salinan di KENDALI ikut terhapus', !(await kall(await km('admin'), 'tukang')).find((x) => x.data.name === 'Contoh Hapus'));
const dipakai = (await kall(await km('admin'), 'tukang')).length;
r = await a('/ati', { cookie: KP }); cek('Dashboard ATI tampil', r.status === 200 && r.text.includes('Tukang aktif'));
console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
