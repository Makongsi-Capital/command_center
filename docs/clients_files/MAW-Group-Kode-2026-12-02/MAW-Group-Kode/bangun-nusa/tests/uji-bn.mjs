// Uji alur Bangun Nusa terhadap wrangler dev lokal (:8790) dengan state D1 baru.
// Penerima pemberitahuan TAJAMA tiruan berjalan di :8799.
import http from 'node:http';
import { execSync } from 'node:child_process';
import { buatTiket } from '../../sipatuo/src/lib/sso.js';
import { hmacHex } from '../src/lib/unit-api.js';

const B = 'KUNCI-UJI-LOKAL-GANTI';
const KUNCI_TJM = 'KUNCI-UJI-LOKAL-GANTI', SSO = 'KUNCI-UJI-LOKAL-GANTI';
let lulus = 0, gagal = 0;
const cek = (n, c, i = '') => { if (c) { lulus++; console.log('✔', n); } else { gagal++; console.log('✘', n, String(i).slice(0, 300)); } };

// ---- penerima pemberitahuan tiruan (website TAJAMA) ----
const masuk = [];
const srv = http.createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  const sah = req.headers['x-bn-sig'] === await hmacHex(KUNCI_TJM, `${req.headers['x-bn-ts']}.${raw}`) && req.headers['x-bn-unit'] === 'BN';
  masuk.push({ path: req.url, sah, body: JSON.parse(raw) });
  res.writeHead(sah ? 200 : 401, { 'content-type': 'application/json' }); res.end('{"ok":true}');
}).listen(8799);
execSync(`cd ${new URL('..', import.meta.url).pathname} && npx wrangler d1 execute bangun-nusa-db --local --command "UPDATE units SET app_url='http://127.0.0.1:8799' WHERE kode='TJM'"`, { stdio: 'ignore' });

async function req(path, { method = 'GET', form, cookie } = {}) {
  const headers = {}; if (cookie) headers.Cookie = cookie;
  let body; if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(B + path, { method, headers, body, redirect: 'manual' });
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text: await r.text(), cookie: sc ? sc.split(';')[0] : null };
}
async function api(path, data, { unit = 'TJM', kunci = KUNCI_TJM, ts = Math.floor(Date.now() / 1000) } = {}) {
  const body = JSON.stringify(data);
  const r = await fetch(B + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-bn-unit': unit, 'x-bn-ts': String(ts), 'x-bn-sig': await hmacHex(kunci, `${ts}.${body}`) }, body });
  return { status: r.status, j: await r.json() };
}
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
const idDari = (loc) => Number((loc.match(/\/bn\/order\/(\d+)/) || [])[1]);

// ---- setup & pengguna ----
let r = await req('/setup', { method: 'POST', form: { nama: 'Kepala Toko', username: 'kepala', password: 'kepala12345', kode: 'KUNCI-UJI-LOKAL-GANTI' } });
const KT = r.cookie;
cek('Setup Kepala Toko', !!KT && r.loc === '/bn', r.loc);
r = await req('/bn/pengguna', { method: 'POST', cookie: KT, form: { nama: 'Gudang Satu', username: 'gudang1', role: 'Gudang', password: 'gudang12345' } });
cek('Tambah pengguna Gudang', r.loc.includes('ok='), r.loc);
await req('/bn/pengguna', { method: 'POST', cookie: KT, form: { nama: 'Sopir', username: 'antar1', role: 'Pengiriman', password: 'antar12345' } });
r = await req('/bn/pengguna', { method: 'POST', cookie: KT, form: { nama: 'Ganda', username: 'GUDANG1', role: 'Kasir' } });
cek('Username ganda ditolak', r.loc.includes('err='), r.loc);
const GD = (await req('/login', { method: 'POST', form: { username: 'gudang1', password: 'gudang12345' } })).cookie;
const AN = (await req('/login', { method: 'POST', form: { username: 'antar1', password: 'antar12345' } })).cookie;
cek('Gudang & Pengiriman bisa login', !!GD && !!AN);
cek('Gudang tidak bisa buka kasir', (await req('/bn/kasir', { cookie: GD })).status === 403);
cek('Gudang tidak bisa kelola pengguna', (await req('/bn/pengguna', { cookie: GD })).status === 403);

// ---- katalog ----
const data = 'kode\tnama\tkategori\tsatuan\tharga\tstok_awal\nSMN-50\tSemen Tonasa 50 kg\tSemen\tsak\t65000\t100\nBSI-10\tBesi beton 10 mm\tBesi\tbatang\t95.000\t50\nPSR-01\tPasir pasang\tAgregat\tm3\t250000\t0';
r = await req('/bn/impor', { method: 'POST', cookie: KT, form: { data, aksi: 'simpan' } });
cek('Impor 3 material', r.loc.includes('3 material baru'), r.loc);
r = await req('/');
cek('Katalog publik tampil dengan harga', r.text.includes('Semen Tonasa 50 kg') && r.text.includes('Rp 65.000'));
r = await fetch(B + '/api/katalog').then((x) => x.json());
cek('API katalog publik', r.ok && r.materials.length === 3);

// ---- API order ----
const order1 = { ref: 'REQ-TJM-001', proyek: 'Ruko Panakkukang', alamat_kirim: 'Jl. Boulevard 10', tgl_dibutuhkan: '2026-11-25', pemesan: { nama: 'Andi', kontak: '0812' },
  items: [{ kode: 'SMN-50', qty: 120 }, { nama: 'besi beton 10 mm', qty: 10 }, { nama: 'Cat tembok putih', satuan: 'pail', qty: 5 }] };
let a = await api('/api/unit/order', order1);
cek('Order masuk lewat API', a.status === 201 && a.j.status === 'masuk' && a.j.items.length === 3, JSON.stringify(a.j));
cek('Barang dicocokkan ke katalog (kode & nama)', a.j.items[0].harga_satuan === 65000 && a.j.items[1].kode === 'BSI-10' && a.j.items[2].kode === '');
a = await api('/api/unit/order', order1);
cek('Order ganda (ref sama) tidak dobel', a.j.ulang === true);
cek('Tanda tangan salah ditolak', (await api('/api/unit/order', order1, { kunci: 'salah' })).status === 401);
cek('Waktu kedaluwarsa ditolak', (await api('/api/unit/order', order1, { ts: Math.floor(Date.now() / 1000) - 900 })).status === 401);
cek('Unit tanpa kunci ditolak', (await api('/api/unit/order', order1, { unit: 'ATI' })).status === 401);

r = await req('/bn/order', { cookie: KT });
const oid = Number((r.text.match(/\/bn\/order\/(\d+)"/) || [])[1]);
cek('Order tampil di daftar', !!oid && r.text.includes('Ruko Panakkukang'));
r = await req(`/bn/order/${oid}`, { cookie: KT });
const itemIds = [...r.text.matchAll(/name="item" value="(\d+)"/g)].map((x) => x[1]);
const smnId = (r.text.match(/<option value="(\d+)"[^>]*>Semen Tonasa/) || [])[1];
const bsiId = (r.text.match(/<option value="(\d+)"[^>]*>Besi beton/) || [])[1];
const putus = (qty, ket, aksi = 'terima') => {
  const f = new URLSearchParams();
  itemIds.forEach((id, i) => { f.append('item', id); f.append('material', [smnId, bsiId, ''][i]); f.append('qty', qty[i]); f.append('ket', i === 2 ? 'Tidak dijual' : ''); });
  f.append('keterangan', ket); f.append('aksi', aksi);
  return fetch(`${B}/bn/order/${oid}/putus`, { method: 'POST', headers: { Cookie: KT, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f, redirect: 'manual' }).then((x) => decodeURIComponent(x.headers.get('location') || ''));
};
cek('Gudang tidak boleh memutuskan order', (await fetch(`${B}/bn/order/${oid}/putus`, { method: 'POST', headers: { Cookie: GD }, body: new URLSearchParams({ aksi: 'terima' }), redirect: 'manual' })).status === 403);
cek('Melebihi diminta ditolak', (await putus(['130', '10', '0'], 'x')).includes('melebihi'));
cek('Sebagian tanpa keterangan ditolak', (await putus(['100', '10', '0'], '')).includes('Keterangan untuk pemesan wajib'));
cek('Terima sebagian dengan keterangan', (await putus(['100', '10', '0'], 'Semen tinggal 100 sak; cat tidak tersedia.')).includes('diterima sebagian'));
await tunggu(1500);
let n = masuk.filter((x) => x.body.ref === 'REQ-TJM-001');
cek('Pemberitahuan "sebagian" sampai ke TAJAMA, bertanda tangan sah', n.some((x) => x.body.status === 'sebagian' && x.sah && x.path === '/api/bangun-nusa/status' && x.body.keterangan.includes('Semen tinggal')), JSON.stringify(masuk.map((x) => x.body.jenis)));

// ---- siapkan, berangkat, sampai ----
const siap = (cookie, qty) => {
  const f = new URLSearchParams();
  [itemIds[0], itemIds[1]].forEach((id, i) => { f.append('item', id); f.append('qty', qty[i]); });
  f.append('pengantar', ''); f.append('kendaraan', 'DD 1234 XX');
  return fetch(`${B}/bn/order/${oid}/siapkan`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f, redirect: 'manual' }).then((x) => decodeURIComponent(x.headers.get('location') || ''));
};
cek('Kirim melebihi yang disanggupi ditolak', (await siap(GD, ['100', '11'])).includes('melebihi'));
let loc = await siap(GD, ['60', '10']);
cek('Gudang menyiapkan pengiriman pertama', loc.includes('Surat jalan'), loc);
r = await req('/bn/katalog', { cookie: KT });
cek('Stok semen berkurang jadi 40', /Semen Tonasa 50 kg[\s\S]{0,700}?>40</.test(r.text), (r.text.match(/Semen Tonasa[\s\S]{0,700}/) || [''])[0].replace(/<[^>]+>/g, ' '));
r = await req(`/bn/order/${oid}`, { cookie: AN });
const d1 = Number((r.text.match(/\/kirim\/(\d+)"/) || [])[1]);
cek('Surat jalan bisa dicetak', (await req(`/bn/order/${oid}/surat-jalan/${d1}`, { cookie: AN })).text.includes('SURAT JALAN'));
r = await req(`/bn/order/${oid}/kirim/${d1}`, { method: 'POST', cookie: AN, form: { pengantar: '', kendaraan: '' } });
cek('Berangkat tanpa pengantar ditolak', r.loc.includes('err='));
r = await req(`/bn/order/${oid}/kirim/${d1}`, { method: 'POST', cookie: AN, form: { pengantar: 'Pak Budi', kendaraan: 'DD 1234 XX', perkiraan_tiba: '2026-11-21' } });
cek('Pengiriman berangkat', r.loc.includes('ok='), r.loc);
r = await req(`/bn/order/${oid}/sampai/${d1}`, { method: 'POST', cookie: AN, form: { catatan: 'Diterima mandor' } });
cek('Ditandai sampai', r.loc.includes('ok='), r.loc);
await tunggu(1500);
n = masuk.filter((x) => x.body.ref === 'REQ-TJM-001').map((x) => x.body.jenis);
cek('Pemberitahuan disiapkan → dikirim → sampai', ['disiapkan', 'dikirim', 'sampai'].every((j) => n.includes(j)), n.join(','));

// ---- penerimaan dari unit ----
const sj1 = masuk.find((x) => x.body.jenis === 'sampai').body.pengiriman[0].surat_jalan;
a = await api('/api/unit/order/terima', { ref: 'REQ-TJM-001', surat_jalan: sj1, penerima: 'Andi', catatan: '2 sak pecah', items: [{ item_id: Number(itemIds[0]), qty_diterima: 58 }] });
cek('Unit menekan Diterima (2 sak rusak)', a.j.ok && a.j.pengiriman[0].status === 'diterima' && a.j.items[0].qty_diterima === 58 && a.j.items[1].qty_diterima === 10, JSON.stringify(a.j));
cek('Order belum selesai karena sisa 40 sak', a.j.status === 'sebagian');
a = await api('/api/unit/order/batal', { ref: 'REQ-TJM-001' });
cek('Order yang sudah dikirim tidak bisa dibatalkan', a.status === 409);
loc = await siap(GD, ['40', '']);
cek('Pengiriman kedua disiapkan', loc.includes('Surat jalan'), loc);
r = await req(`/bn/order/${oid}`, { cookie: AN });
const d2 = Number([...r.text.matchAll(/\/kirim\/(\d+)"/g)].map((x) => x[1]).pop());
await req(`/bn/order/${oid}/kirim/${d2}`, { method: 'POST', cookie: AN, form: { pengantar: 'Pak Budi' } });
const st = await api('/api/unit/order/status', { ref: 'REQ-TJM-001' });
const sj2 = st.j.pengiriman[1].surat_jalan;
a = await api('/api/unit/order/terima', { ref: 'REQ-TJM-001', surat_jalan: sj2, penerima: 'Andi' });
cek('Penerimaan langsung dari status dikirim, semua barang', a.j.ok && a.j.items[0].qty_diterima === 98);
cek('Order ditutup otomatis: ada selisih', a.j.status === 'ada_selisih', a.j.status);
a = await api('/api/unit/order/terima', { ref: 'REQ-TJM-001', surat_jalan: sj2 });
cek('Konfirmasi ulang aman (tidak dobel)', a.j.ulang === true && a.j.items[0].qty_diterima === 98);
r = await req('/bn/tagihan', { cookie: KT });
cek('Tagihan per order terbit = 98×65.000 + 10×95.000', r.text.includes('Rp 7.320.000'), (r.text.match(/Rp [\d.]+/g) || []).join(' '));
r = await req(`/bn/order/${oid}/tutup`, { method: 'POST', cookie: KT, form: { keterangan: 'Selisih 2 sak diganti minggu depan' } });
cek('Selisih ditutup manual → selesai', r.loc.includes('ok='), r.loc);
r = await req('/bn/tagihan', { cookie: KT });
cek('Tagihan tidak dobel setelah penutupan', (r.text.match(/Rp 7\.320\.000/g) || []).length === 1);

// ---- batal & tolak ----
await api('/api/unit/order', { ref: 'REQ-TJM-002', proyek: 'Gudang', items: [{ kode: 'PSR-01', qty: 3 }] });
a = await api('/api/unit/order/batal', { ref: 'REQ-TJM-002', alasan: 'Salah input' });
cek('Pemesan membatalkan order yang belum diproses', a.j.ok && a.j.status === 'dibatalkan');
await api('/api/unit/order', { ref: 'REQ-TJM-003', proyek: 'Villa', items: [{ kode: 'PSR-01', qty: 3 }] });
r = await req('/bn/order?f=masuk', { cookie: KT });
const oid3 = Number((r.text.match(/\/bn\/order\/(\d+)"/) || [])[1]);
r = await req(`/bn/order/${oid3}/putus`, { method: 'POST', cookie: KT, form: { aksi: 'tolak', keterangan: '' } });
cek('Tolak tanpa alasan ditolak', r.loc.includes('err='));
r = await req(`/bn/order/${oid3}/putus`, { method: 'POST', cookie: KT, form: { aksi: 'tolak', keterangan: 'Pasir kosong sampai Desember' } });
cek('Order ditolak dengan alasan', r.loc.includes('ok='));
await tunggu(1500);
cek('Pemberitahuan ditolak sampai ke TAJAMA', masuk.some((x) => x.body.ref === 'REQ-TJM-003' && x.body.status === 'ditolak' && x.body.keterangan.includes('Pasir kosong')));
cek('Semua pemberitahuan bertanda tangan sah', masuk.length >= 6 && masuk.every((x) => x.sah), masuk.length);

// ---- SSO & verifikasi untuk MAW Group ----
const t = await buatTiket(SSO, { unit: 'BN', username: 'Gudang1', nama: 'Gudang Satu' });
r = await req(`/sso?t=${encodeURIComponent(t)}`);
cek('Masuk dari MAW Group OS (username tidak peka huruf besar)', r.status === 303 && r.loc === '/bn' && !!r.cookie, r.loc);
r = await req(`/sso?t=${encodeURIComponent(t)}`);
cek('Tiket SSO tidak bisa dipakai dua kali', r.text.includes('sudah dipakai'));
r = await req(`/sso?t=${encodeURIComponent(await buatTiket(SSO, { unit: 'NK', username: 'gudang1', nama: '' }))}`);
cek('Tiket untuk unit lain ditolak', r.text.includes('unit lain'));
r = await req(`/sso?t=${encodeURIComponent(await buatTiket(SSO, { unit: 'BN', username: 'orang.lain', nama: '' }))}`);
cek('Username belum terdaftar ditolak dengan pesan jelas', r.text.includes('belum terdaftar'));
const vl = async (username, password) => {
  const body = JSON.stringify({ username, password }), ts = String(Math.floor(Date.now() / 1000));
  return fetch(B + '/api/sipatuo/verify-login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sipatuo-ts': ts, 'x-sipatuo-sig': await hmacHex(SSO, `${ts}.${body}`) }, body }).then(async (x) => ({ s: x.status, j: await x.json() }));
};
let v = await vl('gudang1', 'gudang12345');
cek('MAW Group: password Bangun Nusa benar', v.s === 200 && v.j.ok && v.j.jabatan === 'Gudang');
v = await vl('gudang1', 'salah12345');
cek('MAW Group: password salah ditolak', v.s === 401);

// ---- barang di luar katalog (katalog opsional) ----
{
  const o2 = await api('/api/unit/order', { ref: 'REQ-TJM-LUAR', proyek: 'Uji luar katalog', items: [{ nama: 'Hebel Maccon', satuan: 'kubik', qty: 2, harga: 850000, spesifikasi: 'Maccon 10 cm' }] });
  r = await req('/bn/order', { cookie: KT });
  const oid2 = Number((r.text.match(/\/bn\/order\/(\d+)"/) || [])[1]);
  cek('Order luar katalog masuk', o2.status === 201, JSON.stringify(o2.j));
  r = await req(`/bn/order/${oid2}`, { cookie: KT });
  const it2 = (r.text.match(/name="item" value="(\d+)"/) || [])[1];
  const f = new URLSearchParams({ item: it2, material: '', qty: '2', harga: '850000', ket: '', keterangan: '', aksi: 'terima' });
  let loc = decodeURIComponent((await fetch(`${B}/bn/order/${oid2}/putus`, { method: 'POST', headers: { Cookie: KT, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f, redirect: 'manual' })).headers.get('location') || '');
  cek('Barang di luar katalog bisa diterima tanpa pilih katalog', loc.includes('Order diterima'), loc);
  const g = new URLSearchParams({ item: it2, qty: '2', pengantar: '', kendaraan: '' });
  loc = decodeURIComponent((await fetch(`${B}/bn/order/${oid2}/siapkan`, { method: 'POST', headers: { Cookie: KT, 'Content-Type': 'application/x-www-form-urlencoded' }, body: g, redirect: 'manual' })).headers.get('location') || '');
  cek('Barang di luar katalog bisa disiapkan & dibuat surat jalan', loc.includes('Surat jalan'), loc);
}

srv.close();
console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
