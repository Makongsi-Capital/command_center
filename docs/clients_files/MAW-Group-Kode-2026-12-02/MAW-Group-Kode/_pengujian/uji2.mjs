// Uji Fase 2 (Bangun Nusa) — jalankan pada database lokal yang masih kosong.
const B = 'http://127.0.0.1:8787';
let lulus = 0, gagal = 0;
const cek = (nama, kondisi, info = '') => { if (kondisi) { lulus++; console.log('✔', nama); } else { gagal++; console.log('✘', nama, String(info).slice(0, 300)); } };

async function req(path, { method = 'GET', form, cookie } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  let body;
  if (form) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) (Array.isArray(v) ? v : [v]).forEach((x) => p.append(k, x));
    body = p; headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }
  const r = await fetch(B + path, { method, headers, body, redirect: 'manual' });
  const text = await r.text();
  const sc = r.headers.get('set-cookie');
  return { status: r.status, loc: decodeURIComponent(r.headers.get('location') || ''), text, cookie: sc ? sc.split(';')[0] : null };
}
const login = async (u, p) => (await req('/login', { method: 'POST', form: { username: u, password: p } })).cookie;
const pesan = (r) => r.loc;

// Setup
let r = await req('/setup', { method: 'POST', form: { nama: 'Super', username: 'super', password: 'super12345', kode: 'KUNCI-UJI-LOKAL-GANTI' } });
const SA = r.cookie;
const buat = async (username, unit_role) => {
  const x = await req('/admin/users/baru', { method: 'POST', cookie: SA, form: { nama: username.toUpperCase(), username, password: 'sandi12345', unit_role } });
  return x.loc.match(/users\/(\d+)/)?.[1];
};
await buat('toko', 'BN|Kepala Toko'); await buat('kasir', 'BN|Kasir'); await buat('gudang', 'BN|Gudang'); await buat('fbn', 'BN|Finance');
await buat('site', 'NK|Site Manager'); await buat('hop', 'NK|Head of Operational'); await buat('fnk', 'NK|Finance');
await buat('tjm', 'TJM|Admin'); await buat('hbu', 'TJM|Head BU');
const C = {};
for (const u of ['toko', 'kasir', 'gudang', 'fbn', 'hop', 'fnk', 'tjm', 'hbu', 'site']) C[u] = await login(u, 'sandi12345');
cek('Semua user login', Object.values(C).every(Boolean));

// Akses modul
cek('Site Manager NK tidak bisa buka /bn', (await req('/bn', { cookie: C.site })).status === 403);
cek('Kasir BN bisa buka /bn', (await req('/bn', { cookie: C.kasir })).status === 200);
cek('Kasir tidak bisa impor', (await req('/bn/impor', { cookie: C.kasir })).status === 403);

// Impor
const tsvSalah = 'kode\tnama\tkategori\tsatuan\tharga\tstok_awal\nSMN-50\tSemen Tonasa 50 kg\tSemen\tsak\t65.000\t120\nPSR-H\tPasir halus\tPasir\tm³\t250000\t10\nBSI-10\tBesi beton 10 mm\tBesi\tbatang\tabc\t200';
r = await req('/bn/impor', { method: 'POST', cookie: C.toko, form: { data: tsvSalah, aksi: 'pratinjau' } });
cek('Pratinjau menandai baris salah', r.text.includes('Harga tidak valid') && !r.text.includes('Simpan semua'));
r = await req('/bn/impor', { method: 'POST', cookie: C.toko, form: { data: tsvSalah, aksi: 'simpan' } });
cek('Simpan ditolak bila ada baris salah', r.text.includes('baris bermasalah'));
const tsv = tsvSalah.replace('abc', '98500') + '\nKYU-57\tKayu 5/7 meranti\tKayu\tbatang\t45000\t0';
r = await req('/bn/impor', { method: 'POST', cookie: C.toko, form: { data: tsv, aksi: 'pratinjau' } });
cek('Pratinjau valid', r.text.includes('4 material baru') && r.text.includes('Simpan semua'));
r = await req('/bn/impor', { method: 'POST', cookie: C.toko, form: { data: tsv, aksi: 'simpan' } });
cek('Impor tersimpan', r.loc.includes('4 material baru'), r.loc);
r = await req('/bn/impor', { method: 'POST', cookie: C.toko, form: { data: 'SMN-50\tSemen Tonasa 50kg\tSemen\tsak\t66000\t999', aksi: 'simpan' } });
cek('Impor ulang memperbarui harga, stok tetap', r.loc.includes('1 diperbarui'), r.loc);

r = await req('/bn/katalog', { cookie: C.toko });
const id = {};
for (const [, mid, nama] of r.text.matchAll(/href="\/bn\/katalog\/(\d+)">([^<]+)</g)) id[nama] = mid;
const SEMEN = id['Semen Tonasa 50kg'], PASIR = id['Pasir halus'], BESI = id['Besi beton 10 mm'], KAYU = id['Kayu 5/7 meranti'];
cek('Katalog berisi 4 material', SEMEN && PASIR && BESI && KAYU, JSON.stringify(id));
cek('Stok semen tetap 120 & harga 66.000', /Rp 66\.000<\/td>\s*<td style="text-align:right">120</.test(r.text));

r = await req('/bangun-nusa');
cek('Katalog publik tampil dengan harga', r.text.includes('Katalog material') && r.text.includes('Rp 66.000') && r.text.includes('Habis'));

// Kasir
r = await req('/bn/kasir', { method: 'POST', cookie: C.kasir, form: { pembeli: 'Pak Budi', material_id: [SEMEN, ''], qty: ['10', ''], metode: 'Tunai', bayar: '600000' } });
cek('Bayar kurang ditolak', r.loc.includes('Uang dibayar kurang') && r.loc.includes('660.000'), r.loc);
r = await req('/bn/kasir', { method: 'POST', cookie: C.kasir, form: { pembeli: 'Pak Budi', material_id: [SEMEN, SEMEN], qty: ['999', '1'], metode: 'Tunai', bayar: '99999999' } });
cek('Jual melebihi stok ditolak', r.loc.includes('Stok Semen Tonasa 50kg tidak cukup'), r.loc);
r = await req('/bn/kasir', { method: 'POST', cookie: C.kasir, form: { pembeli: 'Pak Budi', material_id: [SEMEN, PASIR, SEMEN], qty: ['8', '1,5', '2'], metode: 'Tunai', bayar: '1.100.000' } });
cek('Penjualan tersimpan → nota', /\/bn\/penjualan\/\d+\/nota/.test(r.loc), r.loc);
r = await req(r.loc, { cookie: C.kasir });
cek('Nota benar (semen digabung 10, total 1.035.000, kembali 65.000)', r.text.includes('001/PJ-BN/') && r.text.includes('Rp 660.000') && r.text.includes('Rp 1.035.000') && r.text.includes('Rp 65.000'), r.text.slice(0, 2000));

// Request NK
r = await req('/request/baru', { method: 'POST', cookie: C.site, form: { unit: 'NK', proyek: 'Kayana Royal Park', alamat_kirim: 'Palopo', tgl_dibutuhkan: '', catatan: '',
  material_id: [SEMEN, '', ''], nama_bebas: ['', 'Pasir halus cor', ''], satuan_bebas: ['', 'm3', ''], qty: ['50', '2', ''] } });
const R1 = r.loc.match(/request\/(\d+)/)?.[1];
cek('Site Manager membuat request', R1 && r.loc.includes('REQ-BN'), r.loc);
cek('Request unit TJM tidak bisa dibuat oleh SM NK', (await req('/request/baru', { method: 'POST', cookie: C.site, form: { unit: 'TJM', proyek: 'x', material_id: [SEMEN], qty: ['1'] } })).loc.includes('Unit tidak valid'));
cek('SM tidak bisa ACC', (await req(`/request/${R1}/setujui`, { method: 'POST', cookie: C.site })).status === 403);
cek('User TJM tidak bisa melihat request NK', (await req(`/request/${R1}`, { cookie: C.tjm })).status === 404);
cek('BN belum bisa proses sebelum ACC', (await req(`/request/${R1}/proses`, { method: 'POST', cookie: C.toko, form: {} })).status === 403);
r = await req(`/request/${R1}/setujui`, { method: 'POST', cookie: C.hop });
cek('Head of Operational ACC', r.loc.includes('disetujui'), r.loc);

r = await req(`/request/${R1}`, { cookie: C.toko });
const items = [...r.text.matchAll(/name="item_id" value="(\d+)"/g)].map((x) => x[1]);
cek('BN melihat form proses', items.length === 2 && r.text.includes('Proses oleh Bangun Nusa'));
r = await req(`/request/${R1}/proses`, { method: 'POST', cookie: C.toko, form: { item_id: items, material_id: [SEMEN, PASIR], harga: ['', '240.000'] } });
cek('BN memproses (pasir dipetakan, harga khusus)', r.loc.includes('diproses'), r.loc);

r = await req(`/request/${R1}/kirim`, { method: 'POST', cookie: C.gudang, form: { item_id: items, qty: ['60', '0'] } });
cek('Kirim melebihi permintaan ditolak', r.loc.includes('melebihi sisa'), r.loc);
r = await req(`/request/${R1}/kirim`, { method: 'POST', cookie: C.gudang, form: { item_id: items, qty: ['30', '2'], pengantar: 'Pak Andi' } });
cek('Pengiriman 1 (SJ)', r.loc.includes('SJ-BN'), r.loc);
r = await req('/bn/katalog', { cookie: C.toko });
cek('Stok semen 80, pasir 6,5', /Semen Tonasa 50kg[\s\S]*?>80</.test(r.text) && /Pasir halus[\s\S]*?>6,5</.test(r.text));

r = await req(`/request/${R1}`, { cookie: C.site });
const did1 = r.text.match(/\/terima\/(\d+)"/)?.[1];
const di1 = [...r.text.matchAll(/name="di_id" value="(\d+)"/g)].map((x) => x[1]);
cek('SM melihat form terima', did1 && di1.length === 2);
const sjLink = r.text.match(/href="(\/request\/\d+\/sj\/\d+)"/)?.[1];
cek('Surat jalan bisa dicetak', (await req(sjLink, { cookie: C.site })).text.includes('SURAT JALAN'));
cek('User TJM tidak bisa konfirmasi terima NK', (await req(`/request/${R1}/terima/${did1}`, { method: 'POST', cookie: C.tjm, form: { di_id: di1, qty: ['30', '2'] } })).status === 403);
r = await req(`/request/${R1}/terima/${did1}`, { method: 'POST', cookie: C.site, form: { di_id: di1, qty: ['28', '2'], catatan: '2 sak pecah' } });
cek('Terima sebagian (28 dari 30)', r.loc.includes('Penerimaan tercatat'), r.loc);

r = await req(`/request/${R1}/kirim`, { method: 'POST', cookie: C.gudang, form: { item_id: items, qty: ['20', '0'] } });
cek('Pengiriman 2', r.loc.includes('SJ-BN'), r.loc);
r = await req(`/request/${R1}`, { cookie: C.site });
const did2 = r.text.match(/\/terima\/(\d+)"/)?.[1];
const di2 = [...r.text.matchAll(/name="di_id" value="(\d+)"/g)].map((x) => x[1]);
r = await req(`/request/${R1}/terima/${did2}`, { method: 'POST', cookie: C.site, form: { di_id: di2, qty: ['20'] } });
// nilai = 48 sak × 66.000 + 2 m3 × 240.000 = 3.168.000 + 480.000 = 3.648.000
cek('Selesai → tagihan per request otomatis Rp 3.648.000', r.loc.includes('INV-BN') && r.loc.includes('3.648.000'), r.loc);

r = await req('/tagihan', { cookie: C.fnk });
const V1 = r.text.match(/href="\/tagihan\/(\d+)"/)?.[1];
cek('Finance NK melihat tagihan unitnya', V1 && r.text.includes('Belum lunas'));
cek('User TJM tidak melihat tagihan NK', !(await req('/tagihan', { cookie: C.tjm })).text.includes('3.648.000'));
r = await req(`/tagihan/${V1}`, { cookie: C.fnk });
cek('Cetak tagihan rinci per qty diterima', r.text.includes('TAGIHAN INTERNAL') && r.text.includes('Rp 3.168.000') && r.text.includes('Tandai lunas'));
cek('Site Manager tidak bisa tandai lunas', (await req(`/tagihan/${V1}/lunas`, { method: 'POST', cookie: C.site, form: {} })).status === 403);
r = await req(`/tagihan/${V1}/lunas`, { method: 'POST', cookie: C.fnk, form: { catatan: 'Transfer BRI 18/11' } });
cek('Finance NK tandai lunas', r.loc.includes('lunas'), r.loc);
r = await req(`/request/${R1}`, { cookie: C.site });
cek('Status request jadi Lunas', r.text.includes('pill lunas'));

// Rekap bulanan untuk TJM + tutup pengiriman
r = await req('/bn/tagihan/pengaturan', { method: 'POST', cookie: C.fbn, form: { unit: ['NK', 'TJM', 'ATI'], mode: ['per_request', 'rekap_bulanan', 'per_request'], hari: ['14', '30', '14'] } });
cek('Finance BN ubah cara tagih TJM', r.loc.includes('tersimpan'), r.loc);
cek('Kasir tidak bisa ubah cara tagih', (await req('/bn/tagihan/pengaturan', { method: 'POST', cookie: C.kasir, form: {} })).status === 403);
r = await req('/request/baru', { method: 'POST', cookie: C.tjm, form: { unit: 'TJM', proyek: 'Gudang PT X', material_id: [BESI, KAYU], nama_bebas: ['', ''], satuan_bebas: ['', ''], qty: ['100', '20'] } });
const R2 = r.loc.match(/request\/(\d+)/)?.[1];
await req(`/request/${R2}/setujui`, { method: 'POST', cookie: C.hbu });
r = await req(`/request/${R2}`, { cookie: C.toko });
const it2 = [...r.text.matchAll(/name="item_id" value="(\d+)"/g)].map((x) => x[1]);
await req(`/request/${R2}/proses`, { method: 'POST', cookie: C.toko, form: { item_id: it2, material_id: [BESI, KAYU], harga: ['', ''] } });
r = await req(`/request/${R2}/kirim`, { method: 'POST', cookie: C.gudang, form: { item_id: it2, qty: ['100', '5'] } });
cek('Kirim kayu melebihi stok (0) ditolak tanpa mengubah stok', r.loc.includes('Stok tidak cukup'), r.loc);
r = await req('/bn/katalog', { cookie: C.toko });
cek('Stok besi tetap 200 setelah gagal', /Besi beton 10 mm[\s\S]*?>200</.test(r.text));
r = await req(`/request/${R2}/kirim`, { method: 'POST', cookie: C.gudang, form: { item_id: it2, qty: ['100', '0'] } });
cek('Kirim besi saja', r.loc.includes('SJ-BN'), r.loc);
r = await req(`/request/${R2}/tutup-kirim`, { method: 'POST', cookie: C.gudang });
cek('Tutup pengiriman (kayu tidak tersedia)', r.loc.includes('ditutup'), r.loc);
r = await req(`/request/${R2}`, { cookie: C.tjm });
const did3 = r.text.match(/\/terima\/(\d+)"/)?.[1];
const di3 = [...r.text.matchAll(/name="di_id" value="(\d+)"/g)].map((x) => x[1]);
r = await req(`/request/${R2}/terima/${did3}`, { method: 'POST', cookie: C.tjm, form: { di_id: di3, qty: ['100'] } });
cek('TJM terima → masuk rekap bulanan (belum ditagih)', r.loc.includes('rekap bulanan'), r.loc);
r = await req('/bn/tagihan', { cookie: C.fbn });
cek('Rekap bulanan tersedia untuk TJM', r.text.includes('Buat rekap bulanan') && r.text.includes('TAJAMA') && r.text.includes('Terbitkan'));
const periode = r.text.match(/name="periode" value="([\d-]+)"/)?.[1];
r = await req('/bn/tagihan/rekap', { method: 'POST', cookie: C.fbn, form: { unit: 'TJM', periode } });
cek('Rekap TJM diterbitkan Rp 9.850.000', r.loc.includes('INV-BN') && r.loc.includes('9.850.000'), r.loc);

// Opname & pembelian
r = await req('/bn/stok/opname', { method: 'POST', cookie: C.kasir, form: { material_id: SEMEN, stok_fisik: '50' } });
cek('Kasir tidak bisa opname', r.status === 403);
r = await req('/bn/stok/opname', { method: 'POST', cookie: C.gudang, form: { material_id: SEMEN, stok_fisik: '58', catatan: 'Opname' } });
cek('Opname semen 60 → 58', r.loc.includes('-2') && r.loc.includes('menjadi 58'), r.loc);
r = await req('/bn/pembelian', { method: 'POST', cookie: C.gudang, form: { supplier: 'PT Tonasa', tanggal: '2026-11-18', material_id: [KAYU, ''], qty: ['30', ''], harga: ['40.000', ''] } });
cek('Pembelian kayu 30', r.loc.includes('PO-BN'), r.loc);
r = await req(`/bn/stok?material=${KAYU}`, { cookie: C.gudang });
cek('Mutasi kayu tercatat (+30, stok 30)', r.text.includes('+30') && r.text.includes('pembelian'));
r = await req('/bn', { cookie: C.toko });
cek('Ringkasan BN tampil', r.text.includes('Hari ini') && r.text.includes('Rp 1.035.000'));
r = await req('/portal', { cookie: C.site });
cek('Portal SM menampilkan tombol Request material', r.text.includes('/request?unit=NK'));
r = await req('/bn/request?status=semua', { cookie: C.toko });
cek('Daftar request BN', r.text.includes('Kayana Royal Park') && r.text.includes('Gudang PT X'));

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
