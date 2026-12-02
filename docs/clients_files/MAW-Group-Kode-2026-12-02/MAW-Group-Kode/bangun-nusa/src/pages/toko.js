// Modul toko Bangun Nusa: ringkasan, katalog, impor, stok & opname, pembelian supplier, kasir & nota.
import { esc, html, redirect, layoutInternal, pesanFlash } from '../lib/html.js';
import { catat } from '../lib/auth.js';
import { bolehBN } from '../lib/akses.js';
import { rupiah, angka, parseRupiah, parseQty, waktu, tanggalWita, nomorBaru, stokKurang } from '../lib/util.js';

const ke = (path, jenis, pesan) => redirect(`${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}`);
const teks = (f, n, max = 200) => String(f.get(n) ?? '').trim().slice(0, max);

export function subnavBN(user, aktif) {
  const item = [
    ['/bn', 'Ringkasan', 'lihat'], ['/bn/kasir', 'Kasir', 'kasir'], ['/bn/penjualan', 'Penjualan', 'lihat'],
    ['/bn/order', 'Order unit', 'lihat'], ['/bn/pengiriman', 'Pengiriman', 'lihat'], ['/bn/katalog', 'Katalog', 'lihat'], ['/bn/stok', 'Stok', 'lihat'],
    ['/bn/pembelian', 'Pembelian', 'lihat'], ['/bn/tagihan', 'Tagihan', 'lihat'],
  ].filter(([, , a]) => bolehBN(user, a));
  // Menu kini ada di sidebar; subnav dipertahankan kosong agar pemanggil lama tetap jalan.
  return item.length ? '' : '';
}

export const halamanBN = (user, aktif, judul, isi, url) =>
  html(layoutInternal({ judul, user, aktif, isi: `<h2>${esc(judul)}</h2>${subnavBN(user, aktif)}${url ? pesanFlash(url) : ''}${isi}` }));

// Pernyataan SQL untuk satu mutasi stok (dipakai di dalam batch agar atomik)
export function gerakStok(env, materialId, jenis, qty, refJenis, refId, catatan, oleh) {
  return [
    env.DB.prepare("UPDATE materials SET stok = ROUND(stok + ?, 4), diubah = datetime('now') WHERE id = ?").bind(qty, materialId),
    env.DB.prepare(`INSERT INTO stock_movements (material_id, jenis, qty, stok_setelah, ref_jenis, ref_id, catatan, oleh)
      VALUES (?, ?, ?, (SELECT stok FROM materials WHERE id = ?), ?, ?, ?, ?)`).bind(materialId, jenis, qty, materialId, refJenis, refId, catatan, oleh),
  ];
}

export async function semuaMaterial(env, hanyaAktif = true) {
  const { results } = await env.DB.prepare(`SELECT * FROM materials ${hanyaAktif ? 'WHERE aktif = 1' : ''} ORDER BY kategori, nama`).all();
  return results;
}

export function opsiMaterial(materials, terpilih = null, tampilStok = true) {
  const grup = {};
  for (const m of materials) (grup[m.kategori] ||= []).push(m);
  return `<option value="">— pilih material —</option>` + Object.entries(grup).map(([k, ms]) => `<optgroup label="${esc(k)}">${ms.map((m) =>
    `<option value="${m.id}" ${Number(terpilih) === m.id ? 'selected' : ''}>${esc(m.nama)} (${esc(m.satuan)})${tampilStok ? ` — stok ${angka(m.stok)} · ${rupiah(m.harga_jual)}` : ''}</option>`).join('')}</optgroup>`).join('');
}

// Ambil baris item dari form: material_id[], qty[], (harga[])
function barisForm(f, denganHarga = false) {
  const ids = f.getAll('material_id'), qty = f.getAll('qty'), harga = f.getAll('harga');
  const hasil = [], salah = [];
  ids.forEach((id, i) => {
    const q = String(qty[i] ?? '').trim();
    if (!id && !q) return;
    const n = parseQty(q);
    if (!id || !(n > 0)) { salah.push(`Baris ${i + 1}: pilih material dan isi jumlah lebih dari 0.`); return; }
    const row = { material_id: Number(id), qty: n };
    if (denganHarga) {
      const h = parseRupiah(harga[i]);
      if (!(h >= 0)) { salah.push(`Baris ${i + 1}: harga tidak valid.`); return; }
      row.harga = h;
    }
    hasil.push(row);
  });
  return { hasil, salah };
}

// ---------------- Ringkasan ----------------
export async function ringkasan(env, user, url) {
  const hari = tanggalWita();
  const jual = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM sales WHERE date(dibuat, '+8 hours') = ?").bind(hari).first();
  const { results: menipis } = await env.DB.prepare('SELECT * FROM materials WHERE aktif = 1 AND stok <= stok_minimum ORDER BY stok LIMIT 20').all();
  const { results: req } = await env.DB.prepare(
    "SELECT status, COUNT(*) AS n FROM orders WHERE status IN ('masuk','diterima','sebagian') GROUP BY status").all();
  const r = Object.fromEntries(req.map((x) => [x.status, x.n]));
  const kirim = await env.DB.prepare("SELECT COUNT(*) AS n FROM deliveries WHERE status IN ('disiapkan','dikirim','sampai')").first();
  const tagihan = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM internal_invoices WHERE status = 'belum'").first();
  const jml = await env.DB.prepare('SELECT COUNT(*) AS n FROM materials WHERE aktif = 1').first();
  const isi = `<div class="grid">
    <div class="card"><span class="tag">Hari ini</span><h3>${rupiah(jual.t)}</h3><p class="muted">${jual.n} transaksi kasir</p></div>
    <div class="card"><span class="tag">Order unit</span><h3>${r.masuk || 0} order baru</h3><p class="muted">${(r.diterima || 0) + (r.sebagian || 0)} sedang dilayani · ${kirim.n} pengiriman berjalan</p><a href="/bn/order">Buka order →</a></div>
    <div class="card"><span class="tag">Tagihan internal</span><h3>${rupiah(tagihan.t)}</h3><p class="muted">${tagihan.n} tagihan belum lunas</p></div>
    <div class="card"><span class="tag">Katalog</span><h3>${jml.n} material aktif</h3>${jml.n === 0 ? '<a href="/bn/impor">Impor daftar material →</a>' : '<a href="/bn/katalog">Lihat katalog →</a>'}</div>
  </div>
  <h3 style="margin-top:24px">Stok menipis (≤ stok minimum)</h3>
  <table><tr><th>Material</th><th>Stok</th><th>Minimum</th></tr>${menipis.map((m) =>
    `<tr><td>${esc(m.nama)}</td><td>${angka(m.stok)} ${esc(m.satuan)}</td><td>${angka(m.stok_minimum)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Tidak ada.</td></tr>'}</table>`;
  return halamanBN(user, '/bn', 'Ringkasan', isi, url);
}

// ---------------- Katalog ----------------
export async function katalog(env, user, url) {
  const q = (url.searchParams.get('q') || '').trim();
  const arg = [];
  let where = '';
  if (q) { where = 'WHERE nama LIKE ? OR kode LIKE ? OR kategori LIKE ?'; arg.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const { results } = await env.DB.prepare(`SELECT * FROM materials ${where} ORDER BY aktif DESC, kategori, nama LIMIT 500`).bind(...arg).all();
  const ubah = bolehBN(user, 'katalog');
  const baris = results.map((m) => `<tr${m.aktif ? '' : ' class="muted"'}><td class="small">${esc(m.kode)}</td><td>${ubah ? `<a href="/bn/katalog/${m.id}">${esc(m.nama)}</a>` : esc(m.nama)}${m.aktif ? '' : ' (nonaktif)'}</td>
    <td>${esc(m.kategori)}</td><td>${esc(m.satuan)}</td><td style="text-align:right">${rupiah(m.harga_jual)}</td>
    <td style="text-align:right${m.stok <= m.stok_minimum ? ';color:var(--danger)' : ''}">${angka(m.stok)}</td><td class="small">${m.tampil_publik ? 'Ya' : 'Tidak'}</td></tr>`).join('');
  const isi = `<div class="row" style="justify-content:space-between">
    <form class="row" method="get"><input name="q" value="${esc(q)}" placeholder="Cari nama, kode, kategori" style="width:260px"><button class="btn sm sec">Cari</button></form>
    ${ubah ? '<div class="row"><a class="btn sm" href="/bn/katalog/baru">+ Material</a><a class="btn sm sec" href="/bn/impor">Impor dari Excel</a></div>' : ''}</div>
    <table style="margin-top:12px"><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th>Satuan</th><th style="text-align:right">Harga</th><th style="text-align:right">Stok</th><th>Publik</th></tr>
    ${baris || '<tr><td colspan="7" class="muted">Belum ada material. Gunakan Impor dari Excel untuk memasukkan daftar sekaligus.</td></tr>'}</table>`;
  return halamanBN(user, '/bn/katalog', 'Katalog', isi, url);
}

export async function formMaterial(env, user, id, url) {
  const m = id ? await env.DB.prepare('SELECT * FROM materials WHERE id = ?').bind(id).first() : { kode: '', nama: '', kategori: '', satuan: '', harga_jual: 0, stok: 0, stok_minimum: 0, tampil_publik: 1, aktif: 1 };
  if (!m) return null;
  const isi = `<p><a href="/bn/katalog">← Katalog</a></p><div class="card" style="max-width:640px"><form method="post" action="/bn/katalog/${id || 'baru'}">
    <div class="two"><div class="f"><label>Kode</label><input name="kode" value="${esc(m.kode)}" required maxlength="40"></div>
    <div class="f"><label>Kategori</label><input name="kategori" value="${esc(m.kategori)}" placeholder="Semen, Besi, Kayu, ..." maxlength="60"></div></div>
    <div class="f"><label>Nama material</label><input name="nama" value="${esc(m.nama)}" required maxlength="160"></div>
    <div class="two"><div class="f"><label>Satuan</label><input name="satuan" value="${esc(m.satuan)}" required placeholder="sak, batang, m³, ..." maxlength="20"></div>
    <div class="f"><label>Harga jual (Rp)</label><input name="harga" value="${m.harga_jual}" inputmode="numeric" required></div></div>
    <div class="two"><div class="f"><label>Stok minimum (peringatan)</label><input name="stok_minimum" value="${angka(m.stok_minimum)}"></div>
    ${id ? `<div class="f"><label>Stok saat ini</label><input value="${angka(m.stok)} ${esc(m.satuan)}" disabled><span class="small muted">Ubah stok lewat menu Stok (opname) atau Pembelian.</span></div>`
      : '<div class="f"><label>Stok awal</label><input name="stok_awal" value="0"></div>'}</div>
    <div class="f"><label><input type="checkbox" name="tampil_publik" value="1" style="width:auto" ${m.tampil_publik ? 'checked' : ''}> Tampil di katalog website publik</label></div>
    ${id ? `<div class="f"><label><input type="checkbox" name="aktif" value="1" style="width:auto" ${m.aktif ? 'checked' : ''}> Aktif (bisa dijual &amp; di-request)</label></div>` : ''}
    <button class="btn">Simpan</button></form></div>`;
  return halamanBN(user, '/bn/katalog', id ? m.nama : 'Material baru', isi, url);
}

export async function simpanMaterial(env, user, id, request) {
  const f = await request.formData();
  const balik = `/bn/katalog/${id || 'baru'}`;
  const kode = teks(f, 'kode', 40), nama = teks(f, 'nama', 160), satuan = teks(f, 'satuan', 20);
  const kategori = teks(f, 'kategori', 60) || 'Lainnya';
  const harga = parseRupiah(f.get('harga'));
  const minimum = parseQty(f.get('stok_minimum') || '0');
  if (!kode || !nama || !satuan) return ke(balik, 'err', 'Kode, nama, dan satuan wajib diisi.');
  if (!(harga >= 0)) return ke(balik, 'err', 'Harga tidak valid.');
  if (!(minimum >= 0)) return ke(balik, 'err', 'Stok minimum tidak valid.');
  const ganda = await env.DB.prepare('SELECT id FROM materials WHERE kode = ? AND id != ?').bind(kode, id || 0).first();
  if (ganda) return ke(balik, 'err', `Kode ${kode} sudah dipakai material lain.`);
  const publik = f.get('tampil_publik') ? 1 : 0;
  if (id) {
    await env.DB.prepare("UPDATE materials SET kode=?, nama=?, kategori=?, satuan=?, harga_jual=?, stok_minimum=?, tampil_publik=?, aktif=?, diubah=datetime('now') WHERE id=?")
      .bind(kode, nama, kategori, satuan, harga, minimum, publik, f.get('aktif') ? 1 : 0, id).run();
    await catat(env, user.id, 'ubah_material', `${id}:${kode}`);
    return ke(`/bn/katalog/${id}`, 'ok', 'Tersimpan.');
  }
  const awal = parseQty(f.get('stok_awal') || '0');
  if (!(awal >= 0)) return ke(balik, 'err', 'Stok awal tidak valid.');
  const r = await env.DB.prepare('INSERT INTO materials (kode, nama, kategori, satuan, harga_jual, stok_minimum, tampil_publik) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(kode, nama, kategori, satuan, harga, minimum, publik).run();
  const mid = r.meta.last_row_id;
  if (awal > 0) await env.DB.batch(gerakStok(env, mid, 'awal', awal, 'input', null, 'Stok awal', user.id));
  await catat(env, user.id, 'tambah_material', kode);
  return ke(`/bn/katalog/${mid}`, 'ok', 'Material ditambahkan.');
}

// ---------------- Impor dari Excel / Google Sheets (tempel) ----------------
const KOLOM = ['kode', 'nama', 'kategori', 'satuan', 'harga', 'stok_awal'];

function uraiTempel(teksTempel) {
  const baris = String(teksTempel || '').replace(/\r/g, '').split('\n').filter((b) => b.trim());
  return baris.map((b, i) => {
    const sel = (b.includes('\t') ? b.split('\t') : b.split(';')).map((s) => s.trim());
    return { no: i + 1, sel };
  }).filter((r, i) => !(i === 0 && /^kode$/i.test(r.sel[0] || '')));
}

async function periksaImpor(env, teksTempel) {
  const baris = uraiTempel(teksTempel);
  const kodeAda = new Map((await env.DB.prepare('SELECT id, kode FROM materials').all()).results.map((m) => [m.kode.toLowerCase(), m.id]));
  const dilihat = new Set();
  return baris.map(({ no, sel }) => {
    const [kode, nama, kategori, satuan, harga, stok] = sel;
    const r = { no, kode: kode || '', nama: nama || '', kategori: kategori || 'Lainnya', satuan: satuan || '', harga: parseRupiah(harga), stok: stok ? parseQty(stok) : 0, galat: '' };
    if (!r.kode || !r.nama || !r.satuan) r.galat = 'Kode, nama, satuan wajib';
    else if (!(r.harga >= 0)) r.galat = 'Harga tidak valid';
    else if (!(r.stok >= 0)) r.galat = 'Stok awal tidak valid';
    else if (dilihat.has(r.kode.toLowerCase())) r.galat = 'Kode ganda di data tempel';
    dilihat.add(r.kode.toLowerCase());
    r.idLama = kodeAda.get(r.kode.toLowerCase()) || null;
    return r;
  });
}

export function formImpor(user, url, tempel = '') {
  const isi = `<p><a href="/bn/katalog">← Katalog</a></p><div class="card">
    <p>Salin baris dari Excel / Google Sheets lalu tempel di bawah. Urutan kolom:</p>
    <table style="margin-bottom:12px"><tr>${KOLOM.map((k) => `<th>${k}</th>`).join('')}</tr>
    <tr><td>SMN-TR50</td><td>Semen Tonasa 50 kg</td><td>Semen</td><td>sak</td><td>65000</td><td>120</td></tr></table>
    <p class="small muted">Baris judul boleh ikut ditempel. Kode yang sudah ada akan diperbarui nama, kategori, satuan, dan harganya; stok material lama tidak diubah (gunakan opname).</p>
    <form method="post" action="/bn/impor"><textarea name="data" style="min-height:220px;font-family:monospace" required>${esc(tempel)}</textarea>
    <button class="btn" name="aksi" value="pratinjau">Periksa dulu</button></form></div>`;
  return halamanBN(user, '/bn/katalog', 'Impor material', isi, url);
}

export async function prosesImpor(env, user, request, url) {
  const f = await request.formData();
  const data = String(f.get('data') || '').slice(0, 500000);
  const rows = await periksaImpor(env, data);
  if (!rows.length) return ke('/bn/impor', 'err', 'Tidak ada baris yang bisa dibaca.');
  const galat = rows.filter((r) => r.galat);
  if (f.get('aksi') !== 'simpan' || galat.length) {
    const tabel = rows.map((r) => `<tr${r.galat ? ' style="background:#f6e3df"' : ''}><td>${r.no}</td><td>${esc(r.kode)}</td><td>${esc(r.nama)}</td><td>${esc(r.kategori)}</td>
      <td>${esc(r.satuan)}</td><td style="text-align:right">${r.harga >= 0 ? rupiah(r.harga) : '?'}</td><td style="text-align:right">${r.stok >= 0 ? angka(r.stok) : '?'}</td>
      <td class="small">${r.galat ? esc(r.galat) : r.idLama ? 'Perbarui (stok tetap)' : 'Baru'}</td></tr>`).join('');
    const baru = rows.filter((r) => !r.galat && !r.idLama).length, perbarui = rows.filter((r) => !r.galat && r.idLama).length;
    const isi = `<p><a href="/bn/impor">← Ubah data</a></p>
      ${galat.length ? `<div class="alert err">${galat.length} baris bermasalah (ditandai merah). Perbaiki lalu periksa lagi.</div>` : `<div class="alert ok">${baru} material baru, ${perbarui} diperbarui. Periksa lalu simpan.</div>`}
      <table><tr><th>#</th><th>Kode</th><th>Nama</th><th>Kategori</th><th>Satuan</th><th style="text-align:right">Harga</th><th style="text-align:right">Stok awal</th><th>Status</th></tr>${tabel}</table>
      <form method="post" action="/bn/impor" style="margin-top:12px"><textarea name="data" hidden>${esc(data)}</textarea>
      ${galat.length ? '' : '<button class="btn" name="aksi" value="simpan">Simpan semua</button>'}</form>`;
    return halamanBN(user, '/bn/katalog', 'Impor material — pratinjau', isi, url);
  }
  // Simpan per 40 baris dalam batch (atomik per batch)
  let baru = 0, perbarui = 0;
  for (let i = 0; i < rows.length; i += 40) {
    const stmts = [];
    for (const r of rows.slice(i, i + 40)) {
      if (r.idLama) {
        stmts.push(env.DB.prepare("UPDATE materials SET nama=?, kategori=?, satuan=?, harga_jual=?, diubah=datetime('now') WHERE id=?").bind(r.nama, r.kategori, r.satuan, r.harga, r.idLama));
        perbarui++;
      } else {
        stmts.push(env.DB.prepare('INSERT INTO materials (kode, nama, kategori, satuan, harga_jual, stok) VALUES (?, ?, ?, ?, ?, ?)').bind(r.kode, r.nama, r.kategori, r.satuan, r.harga, r.stok));
        if (r.stok > 0) stmts.push(env.DB.prepare(`INSERT INTO stock_movements (material_id, jenis, qty, stok_setelah, ref_jenis, catatan, oleh)
          VALUES ((SELECT id FROM materials WHERE kode = ?), 'awal', ?, ?, 'impor', 'Stok awal (impor)', ?)`).bind(r.kode, r.stok, r.stok, user.id));
        baru++;
      }
    }
    await env.DB.batch(stmts);
  }
  await catat(env, user.id, 'impor_material', `${baru} baru, ${perbarui} diperbarui`);
  return ke('/bn/katalog', 'ok', `Impor selesai: ${baru} material baru, ${perbarui} diperbarui.`);
}

// ---------------- Stok & opname ----------------
export async function stok(env, user, url) {
  const mid = Number(url.searchParams.get('material')) || null;
  const materials = await semuaMaterial(env, false);
  const { results } = await env.DB.prepare(
    `SELECT s.*, m.nama, m.satuan, u.nama AS oleh_nama FROM stock_movements s JOIN materials m ON m.id = s.material_id
     LEFT JOIN users u ON u.id = s.oleh ${mid ? 'WHERE s.material_id = ?' : ''} ORDER BY s.id DESC LIMIT 300`).bind(...(mid ? [mid] : [])).all();
  const baris = results.map((s) => `<tr><td class="small">${waktu(s.waktu)}</td><td>${esc(s.nama)}</td><td>${esc(s.jenis)}</td>
    <td style="text-align:right;color:${s.qty < 0 ? 'var(--danger)' : 'var(--accent)'}">${s.qty > 0 ? '+' : ''}${angka(s.qty)}</td>
    <td style="text-align:right">${angka(s.stok_setelah)} ${esc(s.satuan)}</td><td class="small">${esc(s.ref_jenis)}${s.catatan ? ` — ${esc(s.catatan)}` : ''}</td><td class="small">${esc(s.oleh_nama || '')}</td></tr>`).join('');
  const opname = bolehBN(user, 'gudang') ? `<div class="card" style="margin-bottom:16px"><h3>Opname / penyesuaian stok</h3>
    <form method="post" action="/bn/stok/opname" class="two"><div class="f"><label>Material</label><select name="material_id" required>${opsiMaterial(materials)}</select></div>
    <div class="f"><label>Stok fisik hasil hitung</label><input name="stok_fisik" required></div>
    <div class="f"><label>Catatan</label><input name="catatan" placeholder="Opname akhir bulan, barang rusak, ..." maxlength="200"></div>
    <div class="f" style="align-self:end"><button class="btn">Simpan penyesuaian</button></div></form></div>` : '';
  const isi = `${opname}<form class="row" method="get" style="margin-bottom:8px"><select name="material" style="width:auto">${opsiMaterial(materials, mid, false).replace('— pilih material —', 'Semua material')}</select><button class="btn sm sec">Saring</button></form>
    <table><tr><th>Waktu</th><th>Material</th><th>Jenis</th><th style="text-align:right">Qty</th><th style="text-align:right">Stok setelah</th><th>Referensi</th><th>Oleh</th></tr>${baris || '<tr><td colspan="7" class="muted">Belum ada mutasi.</td></tr>'}</table>`;
  return halamanBN(user, '/bn/stok', 'Stok', isi, url);
}

export async function simpanOpname(env, user, request) {
  const f = await request.formData();
  const m = await env.DB.prepare('SELECT * FROM materials WHERE id = ?').bind(Number(f.get('material_id'))).first();
  const fisik = parseQty(f.get('stok_fisik'));
  if (!m || !(fisik >= 0)) return ke('/bn/stok', 'err', 'Pilih material dan isi stok fisik (0 atau lebih).');
  const selisih = Math.round((fisik - m.stok) * 10000) / 10000;
  if (selisih === 0) return ke('/bn/stok', 'ok', 'Stok sudah sesuai, tidak ada perubahan.');
  await env.DB.batch(gerakStok(env, m.id, 'penyesuaian', selisih, 'opname', null, teks(f, 'catatan') || 'Opname', user.id));
  await catat(env, user.id, 'opname', `${m.kode}:${selisih}`);
  return ke('/bn/stok', 'ok', `Stok ${m.nama} disesuaikan ${selisih > 0 ? '+' : ''}${angka(selisih)} menjadi ${angka(fisik)}.`);
}

// ---------------- Pembelian dari supplier ----------------
export async function pembelian(env, user, url) {
  const materials = await semuaMaterial(env);
  const { results } = await env.DB.prepare(
    `SELECT p.*, u.nama AS oleh_nama, (SELECT GROUP_CONCAT(m.nama || ' ' || pi.qty, ', ') FROM purchase_items pi JOIN materials m ON m.id = pi.material_id WHERE pi.purchase_id = p.id) AS item
     FROM purchases p LEFT JOIN users u ON u.id = p.oleh ORDER BY p.id DESC LIMIT 100`).all();
  const rows = Array.from({ length: 8 }, () => `<tr><td><select name="material_id">${opsiMaterial(materials, null, false)}</select></td>
    <td><input name="qty" inputmode="decimal"></td><td><input name="harga" inputmode="numeric" placeholder="Harga beli / satuan"></td></tr>`).join('');
  const form = bolehBN(user, 'gudang') ? `<div class="card" style="margin-bottom:16px"><h3>Catat pembelian (stok masuk)</h3><form method="post" action="/bn/pembelian">
    <div class="two"><div class="f"><label>Supplier</label><input name="supplier" required maxlength="160"></div><div class="f"><label>Tanggal</label><input name="tanggal" type="date" value="${tanggalWita()}" required></div></div>
    <table><tr><th>Material</th><th style="width:140px">Qty</th><th style="width:200px">Harga beli (Rp)</th></tr>${rows}</table>
    <div class="f" style="margin-top:10px"><label>Catatan</label><input name="catatan" maxlength="300"></div><button class="btn">Simpan pembelian</button></form></div>` : '';
  const isi = `${form}<table><tr><th>Nomor</th><th>Tanggal</th><th>Supplier</th><th>Item</th><th style="text-align:right">Total</th><th>Oleh</th></tr>${results.map((p) =>
    `<tr><td class="small">${esc(p.nomor)}</td><td>${esc(p.tanggal)}</td><td>${esc(p.supplier)}</td><td class="small">${esc(p.item || '')}</td><td style="text-align:right">${rupiah(p.total)}</td><td class="small">${esc(p.oleh_nama || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada pembelian.</td></tr>'}</table>`;
  return halamanBN(user, '/bn/pembelian', 'Pembelian', isi, url);
}

export async function simpanPembelian(env, user, request) {
  const f = await request.formData();
  const supplier = teks(f, 'supplier', 160), tanggal = teks(f, 'tanggal', 10);
  const { hasil, salah } = barisForm(f, true);
  if (!supplier || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return ke('/bn/pembelian', 'err', 'Supplier dan tanggal wajib diisi.');
  if (salah.length) return ke('/bn/pembelian', 'err', salah.join(' '));
  if (!hasil.length) return ke('/bn/pembelian', 'err', 'Isi minimal satu material.');
  const nomor = await nomorBaru(env, 'PO-BN');
  const total = hasil.reduce((s, r) => s + Math.round(r.qty * r.harga), 0);
  const stmts = [env.DB.prepare('INSERT INTO purchases (nomor, supplier, tanggal, total, catatan, oleh) VALUES (?, ?, ?, ?, ?, ?)').bind(nomor, supplier, tanggal, total, teks(f, 'catatan', 300), user.id)];
  for (const r of hasil) {
    stmts.push(env.DB.prepare(`INSERT INTO purchase_items (purchase_id, material_id, qty, harga_beli) VALUES ((SELECT id FROM purchases WHERE nomor = ?), ?, ?, ?)`).bind(nomor, r.material_id, r.qty, r.harga));
    stmts.push(...gerakStok(env, r.material_id, 'masuk', r.qty, 'pembelian', null, nomor, user.id));
  }
  await env.DB.batch(stmts);
  await catat(env, user.id, 'pembelian', nomor);
  return ke('/bn/pembelian', 'ok', `Pembelian ${nomor} tersimpan, stok bertambah.`);
}

// ---------------- Kasir (penjualan umum) ----------------
export async function kasir(env, user, url) {
  const materials = (await semuaMaterial(env)).filter((m) => m.stok > 0);
  const rows = Array.from({ length: 10 }, (_, i) => `<tr><td class="muted small">${i + 1}</td><td><select name="material_id">${opsiMaterial(materials)}</select></td>
    <td><input name="qty" inputmode="decimal"></td></tr>`).join('');
  const isi = `<div class="card"><form method="post" action="/bn/kasir">
    <div class="two"><div class="f"><label>Nama pembeli</label><input name="pembeli" value="Umum" maxlength="120"></div><div class="f"><label>No. HP (opsional)</label><input name="no_hp" maxlength="30"></div></div>
    <table><tr><th style="width:30px">#</th><th>Material</th><th style="width:140px">Qty</th></tr>${rows}</table>
    <div class="two" style="margin-top:12px"><div class="f"><label>Metode bayar</label><select name="metode"><option>Tunai</option><option>Transfer</option><option>QRIS</option></select></div>
    <div class="f"><label>Uang dibayar (Rp)</label><input name="bayar" inputmode="numeric" required placeholder="Isi sama dengan total untuk transfer/QRIS"></div></div>
    <button class="btn">Simpan &amp; cetak nota</button></form>
    <p class="small muted">Harga diambil dari katalog. Transaksi ditolak bila stok tidak cukup atau uang dibayar kurang dari total.</p></div>`;
  return halamanBN(user, '/bn/kasir', 'Kasir', isi, url);
}

export async function simpanKasir(env, user, request) {
  const f = await request.formData();
  const { hasil, salah } = barisForm(f);
  if (salah.length) return ke('/bn/kasir', 'err', salah.join(' '));
  if (!hasil.length) return ke('/bn/kasir', 'err', 'Isi minimal satu material.');
  // Gabungkan material yang sama
  const gabung = new Map();
  for (const r of hasil) gabung.set(r.material_id, Math.round(((gabung.get(r.material_id) || 0) + r.qty) * 10000) / 10000);
  const ids = [...gabung.keys()];
  const { results: ms } = await env.DB.prepare(`SELECT * FROM materials WHERE aktif = 1 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  const peta = new Map(ms.map((m) => [m.id, m]));
  const item = [];
  for (const [mid, qty] of gabung) {
    const m = peta.get(mid);
    if (!m) return ke('/bn/kasir', 'err', 'Ada material yang tidak aktif.');
    if (m.stok < qty) return ke('/bn/kasir', 'err', `Stok ${m.nama} tidak cukup (sisa ${angka(m.stok)} ${m.satuan}).`);
    item.push({ m, qty, subtotal: Math.round(qty * m.harga_jual) });
  }
  const total = item.reduce((s, x) => s + x.subtotal, 0);
  const bayar = parseRupiah(f.get('bayar'));
  if (!(bayar >= total)) return ke('/bn/kasir', 'err', `Uang dibayar kurang. Total ${rupiah(total)}.`);
  const metode = ['Tunai', 'Transfer', 'QRIS'].includes(f.get('metode')) ? f.get('metode') : 'Tunai';
  const nomor = await nomorBaru(env, 'PJ-BN');
  const stmts = [env.DB.prepare('INSERT INTO sales (nomor, pembeli, no_hp, total, bayar, kembali, metode, kasir) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(nomor, teks(f, 'pembeli', 120) || 'Umum', teks(f, 'no_hp', 30), total, bayar, bayar - total, metode, user.id)];
  for (const x of item) {
    stmts.push(env.DB.prepare(`INSERT INTO sales_items (sale_id, material_id, nama, satuan, qty, harga_satuan, subtotal) VALUES ((SELECT id FROM sales WHERE nomor = ?), ?, ?, ?, ?, ?, ?)`)
      .bind(nomor, x.m.id, x.m.nama, x.m.satuan, x.qty, x.m.harga_jual, x.subtotal));
    stmts.push(...gerakStok(env, x.m.id, 'keluar', -x.qty, 'penjualan', null, nomor, user.id));
  }
  try { await env.DB.batch(stmts); } catch (e) {
    if (stokKurang(e)) return ke('/bn/kasir', 'err', 'Stok berubah saat transaksi diproses dan tidak cukup. Coba lagi.');
    throw e;
  }
  const s = await env.DB.prepare('SELECT id FROM sales WHERE nomor = ?').bind(nomor).first();
  await catat(env, user.id, 'penjualan', nomor);
  return redirect(`/bn/penjualan/${s.id}/nota`);
}

export async function daftarPenjualan(env, user, url) {
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('tgl') || '') ? url.searchParams.get('tgl') : tanggalWita();
  const { results } = await env.DB.prepare(
    `SELECT s.*, u.nama AS kasir_nama FROM sales s LEFT JOIN users u ON u.id = s.kasir WHERE date(s.dibuat, '+8 hours') = ? ORDER BY s.id DESC`).bind(tgl).all();
  const total = results.reduce((a, s) => a + s.total, 0);
  const isi = `<form class="row" method="get" style="margin-bottom:8px"><input type="date" name="tgl" value="${tgl}" style="width:auto"><button class="btn sm sec">Tampilkan</button>
    <span class="muted">${results.length} transaksi · ${rupiah(total)}</span></form>
    <table><tr><th>Nomor</th><th>Waktu</th><th>Pembeli</th><th>Metode</th><th style="text-align:right">Total</th><th>Kasir</th><th></th></tr>${results.map((s) =>
    `<tr><td class="small">${esc(s.nomor)}</td><td class="small">${waktu(s.dibuat)}</td><td>${esc(s.pembeli)}</td><td>${esc(s.metode)}</td><td style="text-align:right">${rupiah(s.total)}</td>
     <td class="small">${esc(s.kasir_nama || '')}</td><td><a href="/bn/penjualan/${s.id}/nota">Nota</a></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Tidak ada penjualan.</td></tr>'}</table>`;
  return halamanBN(user, '/bn/penjualan', 'Penjualan', isi, url);
}

export const halamanCetak = (judul, isi) => html(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${esc(judul)}</title>
<style>body{font-family:system-ui,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px;font-size:14px}h1{font-size:20px;margin:0}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border-bottom:1px solid #ccc;padding:6px;text-align:left}td.r,th.r{text-align:right}
.kop{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px}.ttd{display:flex;justify-content:space-between;margin-top:48px}
.ttd div{width:40%;text-align:center}.ttd .garis{border-top:1px solid #111;margin-top:64px;padding-top:4px}
.aksi{margin:16px 0}@media print{.aksi{display:none}body{margin:0}}</style></head><body>
<div class="aksi"><button onclick="window.print()">Cetak</button> <a href="javascript:history.back()">Kembali</a></div>${isi}</body></html>`, 200,
  { 'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'" });

export async function nota(env, user, id) {
  const s = await env.DB.prepare('SELECT s.*, u.nama AS kasir_nama FROM sales s LEFT JOIN users u ON u.id = s.kasir WHERE s.id = ?').bind(id).first();
  if (!s) return null;
  const { results } = await env.DB.prepare('SELECT * FROM sales_items WHERE sale_id = ?').bind(id).all();
  return halamanCetak(`Nota ${s.nomor}`, `<div class="kop"><div><h1>Bangun Nusa</h1><div>Toko material bangunan · Unit usaha MAW Group</div></div>
    <div style="text-align:right"><b>NOTA PENJUALAN</b><br>${esc(s.nomor)}<br>${waktu(s.dibuat)}</div></div>
    <div>Pembeli: <b>${esc(s.pembeli)}</b>${s.no_hp ? ` · ${esc(s.no_hp)}` : ''}</div>
    <table><tr><th>Material</th><th class="r">Qty</th><th class="r">Harga</th><th class="r">Subtotal</th></tr>${results.map((i) =>
    `<tr><td>${esc(i.nama)}</td><td class="r">${angka(i.qty)} ${esc(i.satuan)}</td><td class="r">${rupiah(i.harga_satuan)}</td><td class="r">${rupiah(i.subtotal)}</td></tr>`).join('')}
    <tr><th colspan="3" class="r">Total</th><th class="r">${rupiah(s.total)}</th></tr>
    <tr><td colspan="3" class="r">Dibayar (${esc(s.metode)})</td><td class="r">${rupiah(s.bayar)}</td></tr>
    <tr><td colspan="3" class="r">Kembali</td><td class="r">${rupiah(s.kembali)}</td></tr></table>
    <div>Kasir: ${esc(s.kasir_nama || '')}</div><p>Terima kasih telah berbelanja di Bangun Nusa.</p>`);
}
