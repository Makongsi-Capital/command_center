// Order material dari website unit (KENDALI / Natara, TAJAMA Workspace, website ATI).
// Order masuk lewat API bertanda tangan → Bangun Nusa terima / terima sebagian / tolak →
// siapkan barang (stok berkurang) → dikirim → sampai → unit menekan "Diterima" di websitenya → selesai.
// Setiap perubahan dicatat di order_events dan dikirim ke website unit lewat outbox.
import { esc, html, redirect } from '../lib/html.js';
import { cekHapusTransaksi } from '../lib/tagihan-unit.js';
import { K as KEU } from '../lib/tagihan-konfig.js';
import { catat } from '../lib/auth.js';
import { bolehBN } from '../lib/akses.js';
import { rupiah, angka, parseQty, waktu, tanggalWita, tambahHari, nomorBaru, stokKurang } from '../lib/util.js';
import { gerakStok, semuaMaterial, halamanBN, halamanCetak } from './toko.js';
import { jsonRes, prosesOutbox } from '../lib/unit-api.js';

const ke = (path, jenis, pesan) => redirect(`${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}`);
const teks = (f, n, max = 300) => String(f.get(n) ?? '').trim().slice(0, max);
const bulat4 = (x) => Math.round(x * 10000) / 10000;

export const LABEL_ORDER = {
  masuk: 'Order masuk', nego: 'Negosiasi harga', diterima: 'Diterima Bangun Nusa', sebagian: 'Diterima sebagian', ditolak: 'Ditolak',
  dibatalkan: 'Dibatalkan pemesan', selesai: 'Selesai', ada_selisih: 'Ada selisih',
};
export const LABEL_KIRIM = { disiapkan: 'Disiapkan', dikirim: 'Dalam pengiriman', sampai: 'Sampai di tujuan', diterima: 'Diterima pemesan' };
const pill = (s, label = LABEL_ORDER) => `<span class="pill ${esc(s)}">${esc(label[s] || s)}</span>`;

async function namaUnit(env) {
  const { results } = await env.DB.prepare('SELECT kode, nama FROM units').all();
  return Object.fromEntries(results.map((u) => [u.kode, u.nama]));
}

async function muat(env, id) {
  const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!o) return null;
  const { results: items } = await env.DB.prepare(
    'SELECT i.*, m.kode AS kode_material, m.stok AS stok_sekarang FROM order_items i LEFT JOIN materials m ON m.id = i.material_id WHERE i.order_id = ? ORDER BY i.id').bind(id).all();
  const { results: kirim } = await env.DB.prepare('SELECT * FROM deliveries WHERE order_id = ? ORDER BY id').bind(id).all();
  const { results: dItems } = kirim.length
    ? await env.DB.prepare(`SELECT di.* FROM delivery_items di JOIN deliveries d ON d.id = di.delivery_id WHERE d.order_id = ?`).bind(id).all()
    : { results: [] };
  for (const d of kirim) d.items = dItems.filter((x) => x.delivery_id === d.id);
  const { results: events } = await env.DB.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id').bind(id).all();
  return { o, items, kirim, events };
}

// Bentuk status yang dikirim ke website unit (dan dijawab oleh API status).
function bentukStatus(data, jenis = '', pesan = '') {
  const { o, items, kirim } = data;
  const nilai = items.reduce((s, i) => s + Math.round((i.qty_diterima || 0) * i.harga_satuan), 0);
  return {
    v: 1, jenis, pesan, ref: o.ref_unit, nomor: o.nomor, status: o.status, label: LABEL_ORDER[o.status] || o.status,
    keterangan: o.keterangan, nilai_diterima: nilai, nego_ke: o.nego_ke || 0, diubah: o.diubah || o.dibuat,
    items: items.map((i) => ({
      item_id: i.id, kode: i.kode_material || '', nama: i.nama, satuan: i.satuan, harga_satuan: i.harga_satuan,
      harga_diminta: i.harga_diminta || 0, harga_tawar: i.harga_tawar || 0, spesifikasi: i.spesifikasi || '',
      qty_diminta: i.qty_diminta, qty_disanggupi: i.qty_disanggupi, qty_dikirim: i.qty_dikirim, qty_diterima: i.qty_diterima, keterangan: i.keterangan,
    })),
    pengiriman: kirim.map((d) => ({
      surat_jalan: d.nomor, status: d.status, label: LABEL_KIRIM[d.status] || d.status, pengantar: d.pengantar, kendaraan: d.kendaraan,
      perkiraan_tiba: d.perkiraan_tiba, dikirim_waktu: d.dikirim_waktu, sampai_waktu: d.sampai_waktu, diterima_waktu: d.diterima_waktu,
      items: d.items.map((x) => ({ item_id: x.item_id, qty: x.qty, qty_diterima: x.qty_diterima })),
    })),
  };
}

// Catat riwayat + antre pemberitahuan ke unit, lalu kirim di latar belakang.
async function kabari(env, ctx, id, jenis, pesan, oleh) {
  try {
    await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(id, jenis, pesan, oleh || '').run();
    const data = await muat(env, id);
    await env.DB.prepare('INSERT INTO outbox (unit_kode, body) VALUES (?, ?)').bind(data.o.unit_kode, JSON.stringify(bentukStatus(data, jenis, pesan))).run();
    if (ctx?.waitUntil) ctx.waitUntil(prosesOutbox(env));
  } catch (e) {
    console.error('kabari gagal', JSON.stringify({ id, jenis, pesan: e?.message }));
  }
}

// ======================= API untuk website unit =======================

export async function apiKatalog(env) {
  const { results } = await env.DB.prepare(
    'SELECT kode, nama, kategori, satuan, harga_jual, stok FROM materials WHERE aktif = 1 ORDER BY kategori, nama').all();
  return jsonRes({ ok: true, materials: results });
}

// Barang dari unit → baris order (dicocokkan ke katalog bila kode/nama sama).
async function normalBaris(env, list) {
  const items = Array.isArray(list) ? list.slice(0, 100) : [];
  if (!items.length) return { galat: 'Minimal satu barang.' };
  const mats = await semuaMaterial(env);
  const byKode = new Map(mats.map((m) => [m.kode.toLowerCase(), m]));
  const byNama = new Map(mats.map((m) => [m.nama.toLowerCase(), m]));
  const baris = [];
  for (const [n, it] of items.entries()) {
    const qty = Number(it.qty);
    if (!(qty > 0)) return { galat: `Barang ke-${n + 1}: jumlah harus lebih dari 0.` };
    const m = byKode.get(String(it.kode || '').toLowerCase()) || byNama.get(String(it.nama || '').trim().toLowerCase()) || null;
    const nama = m ? m.nama : String(it.nama || '').trim().slice(0, 150);
    if (!nama) return { galat: `Barang ke-${n + 1}: nama atau kode wajib.` };
    const harga = Math.max(0, Math.round(Number(it.harga) || 0));
    baris.push({ m, nama, satuan: m ? m.satuan : String(it.satuan || '').trim().slice(0, 30) || '-', qty: bulat4(qty), harga, spek: String(it.spesifikasi || '').trim().slice(0, 300) });
  }
  return { baris };
}

// body: { ref, proyek, alamat_kirim, tgl_dibutuhkan, pemesan:{nama,kontak}, catatan, cara_bayar?, items:[{kode?, nama, satuan, qty, harga?, spesifikasi?}] }
// harga = harga satuan yang diminta unit (boleh 0 = ikut harga katalog).
export async function apiOrderBaru(env, unit, body) {
  const ref = String(body.ref || '').trim().slice(0, 80);
  if (!ref) return jsonRes({ ok: false, message: 'ref (nomor request di website unit) wajib.' }, 400);
  const lama = await env.DB.prepare('SELECT id FROM orders WHERE unit_kode = ? AND ref_unit = ?').bind(unit.kode, ref).first();
  if (lama) return jsonRes({ ok: true, ulang: true, ...bentukStatus(await muat(env, lama.id)) });
  const nb = await normalBaris(env, body.items);
  if (nb.galat) return jsonRes({ ok: false, message: nb.galat }, 400);
  const baris = nb.baris;
  const cara = ['per_order', 'rekap_bulanan'].includes(body.cara_bayar) ? body.cara_bayar : unit.cara_bayar;
  const nomor = await nomorBaru(env, 'ORD-BN');
  const pem = body.pemesan || {};
  const stmts = [env.DB.prepare(`INSERT INTO orders (nomor, unit_kode, ref_unit, proyek, alamat_kirim, tgl_dibutuhkan, pemesan_nama, pemesan_kontak, catatan, cara_bayar)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(nomor, unit.kode, ref, String(body.proyek || '').slice(0, 200), String(body.alamat_kirim || '').slice(0, 400),
    String(body.tgl_dibutuhkan || '').slice(0, 10), String(pem.nama || '').slice(0, 120), String(pem.kontak || '').slice(0, 60), String(body.catatan || '').slice(0, 1000), cara)];
  const oid = '(SELECT id FROM orders WHERE nomor = ?)';
  for (const b of baris) {
    stmts.push(env.DB.prepare(`INSERT INTO order_items (order_id, material_id, nama, satuan, qty_diminta, harga_satuan, harga_diminta, spesifikasi) VALUES (${oid}, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(nomor, b.m?.id ?? null, b.nama, b.satuan, b.qty, b.harga || (b.m?.harga_jual ?? 0), b.harga, b.spek));
  }
  stmts.push(env.DB.prepare(`INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (${oid}, 'masuk', ?, ?)`)
    .bind(nomor, `Order masuk dari ${unit.nama}${pem.nama ? ` (${String(pem.nama).slice(0, 120)})` : ''}.`, unit.kode));
  try { await env.DB.batch(stmts); } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) {
      const o = await env.DB.prepare('SELECT id FROM orders WHERE unit_kode = ? AND ref_unit = ?').bind(unit.kode, ref).first();
      if (o) return jsonRes({ ok: true, ulang: true, ...bentukStatus(await muat(env, o.id)) });
    }
    throw e;
  }
  const o = await env.DB.prepare('SELECT id FROM orders WHERE nomor = ?').bind(nomor).first();
  return jsonRes({ ok: true, ...bentukStatus(await muat(env, o.id), 'masuk') }, 201);
}

async function orderUnit(env, unit, body) {
  const ref = String(body.ref || '').trim();
  return ref ? env.DB.prepare('SELECT id FROM orders WHERE unit_kode = ? AND ref_unit = ?').bind(unit.kode, ref).first() : null;
}

export async function apiStatus(env, unit, body) {
  const o = await orderUnit(env, unit, body);
  if (!o) return jsonRes({ ok: false, message: 'Order tidak ditemukan.' }, 404);
  return jsonRes({ ok: true, ...bentukStatus(await muat(env, o.id)) });
}

export async function apiBatal(env, ctx, unit, body) {
  const x = await orderUnit(env, unit, body);
  if (!x) return jsonRes({ ok: false, message: 'Order tidak ditemukan.' }, 404);
  const d = await muat(env, x.id);
  if (!['masuk', 'nego', 'diterima', 'sebagian'].includes(d.o.status) || d.kirim.length) {
    return jsonRes({ ok: false, message: 'Order tidak bisa dibatalkan karena sudah diproses pengiriman. Hubungi Bangun Nusa.' }, 409);
  }
  const alasan = String(body.alasan || '').trim().slice(0, 300);
  await env.DB.prepare("UPDATE orders SET status = 'dibatalkan', keterangan = ?, diubah = datetime('now') WHERE id = ?").bind(alasan, x.id).run();
  await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(x.id, 'dibatalkan', `Dibatalkan pemesan${alasan ? `: ${alasan}` : '.'}`, unit.kode).run();
  return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), 'dibatalkan') });
}

// Unit pemesan mengubah order (kapan saja). Kolom kepala selalu bisa diubah. Daftar barang bisa diganti selama belum ada
// pengiriman; setelah barang diganti, order kembali ke "Order masuk" untuk diputuskan ulang Bangun Nusa.
export async function apiUbah(env, ctx, unit, body) {
  const x = await orderUnit(env, unit, body);
  if (!x) return jsonRes({ ok: false, message: 'Order tidak ditemukan.' }, 404);
  const d = await muat(env, x.id);
  const stmts = [], set = [], arg = [];
  const kol = { proyek: 200, alamat_kirim: 400, tgl_dibutuhkan: 10, catatan: 1000 };
  for (const [k, n] of Object.entries(kol)) if (body[k] !== undefined) { set.push(`${k} = ?`); arg.push(String(body[k] ?? '').slice(0, n)); }
  if (body.pemesan) { set.push('pemesan_nama = ?', 'pemesan_kontak = ?'); arg.push(String(body.pemesan.nama || '').slice(0, 120), String(body.pemesan.kontak || '').slice(0, 60)); }
  if (['per_order', 'rekap_bulanan'].includes(body.cara_bayar)) { set.push('cara_bayar = ?'); arg.push(body.cara_bayar); }
  let gantiBarang = false;
  if (body.items !== undefined) {
    if (d.kirim.length) return jsonRes({ ok: false, message: 'Daftar barang tidak bisa diganti karena Bangun Nusa sudah menyiapkan/mengirim barang. Ubah keterangan saja, atau hapus order lalu buat baru.' }, 409);
    const nb = await normalBaris(env, body.items);
    if (nb.galat) return jsonRes({ ok: false, message: nb.galat }, 400);
    gantiBarang = true;
    stmts.push(env.DB.prepare('DELETE FROM order_items WHERE order_id = ?').bind(x.id));
    for (const b of nb.baris) stmts.push(env.DB.prepare('INSERT INTO order_items (order_id, material_id, nama, satuan, qty_diminta, harga_satuan, harga_diminta, spesifikasi) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(x.id, b.m?.id ?? null, b.nama, b.satuan, b.qty, b.harga || (b.m?.harga_jual ?? 0), b.harga, b.spek));
    set.push("status = 'masuk'", "keterangan = ''", 'nego_ke = 0');
  }
  if (set.length) stmts.unshift(env.DB.prepare(`UPDATE orders SET ${set.join(', ')}, diubah = datetime('now') WHERE id = ?`).bind(...arg, x.id));
  stmts.push(env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)')
    .bind(x.id, 'diubah', gantiBarang ? `Order diubah pemesan (daftar barang diganti) — perlu diputuskan ulang.` : 'Keterangan order diubah pemesan.', String(body.oleh || unit.kode).slice(0, 120)));
  await env.DB.batch(stmts);
  return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), 'diubah') });
}

// Unit pemesan menghapus order (kapan saja). Stok dari pengiriman dikembalikan, tagihan internal disesuaikan,
// lalu order beserta riwayatnya dihapus dari Bangun Nusa.
export async function apiHapus(env, ctx, unit, body) {
  const x = await orderUnit(env, unit, body);
  if (!x) return jsonRes({ ok: true, dihapus: true, ref: String(body.ref || '') }); // sudah tidak ada (idempoten)
  const d = await muat(env, x.id);
  const stmts = [];
  const matId = Object.fromEntries(d.items.map((i) => [i.id, i.material_id]));
  for (const k of d.kirim) for (const di of k.items) {
    if (matId[di.item_id]) stmts.push(...gerakStok(env, matId[di.item_id], 'penyesuaian', di.qty, 'order_dihapus', x.id, `Kembali dari ${k.nomor} · order ${d.o.nomor} dihapus ${unit.nama || unit.kode}`, null));
  }
  const inv = await env.DB.prepare('SELECT o.invoice_id, o.nilai, v.nomor FROM internal_invoice_orders o JOIN internal_invoices v ON v.id = o.invoice_id WHERE o.order_id = ?').bind(x.id).first();
  if (inv) {
    // Tagihan ke unit untuk tagihan internal ini: tolak hapus bila sudah dibayar; bila belum, tagihannya dibatalkan.
    const cek = await cekHapusTransaksi(env, KEU, unit.kode, inv.nomor, 'ref_lokal');
    if (cek.blok) return jsonRes({ ok: false, message: cek.pesan }, 409);
  }
  if (inv) {
    stmts.push(env.DB.prepare('DELETE FROM internal_invoice_orders WHERE order_id = ?').bind(x.id));
    stmts.push(env.DB.prepare('UPDATE internal_invoices SET total = total - ? WHERE id = ?').bind(inv.nilai, inv.invoice_id));
    stmts.push(env.DB.prepare('DELETE FROM internal_invoices WHERE id = ? AND NOT EXISTS (SELECT 1 FROM internal_invoice_orders WHERE invoice_id = ?)').bind(inv.invoice_id, inv.invoice_id));
  }
  stmts.push(env.DB.prepare('DELETE FROM delivery_items WHERE delivery_id IN (SELECT id FROM deliveries WHERE order_id = ?)').bind(x.id));
  stmts.push(env.DB.prepare('DELETE FROM deliveries WHERE order_id = ?').bind(x.id));
  stmts.push(env.DB.prepare('DELETE FROM order_events WHERE order_id = ?').bind(x.id));
  stmts.push(env.DB.prepare('DELETE FROM order_items WHERE order_id = ?').bind(x.id));
  stmts.push(env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(x.id));
  stmts.push(env.DB.prepare('DELETE FROM outbox WHERE terkirim IS NULL AND unit_kode = ? AND body LIKE ?').bind(unit.kode, `%"ref":${JSON.stringify(d.o.ref_unit)}%`));
  await env.DB.batch(stmts);
  await catat(env, null, 'order_dihapus_unit', `${d.o.nomor} (${d.o.ref_unit}) dihapus ${unit.kode}${d.kirim.length ? `; stok ${d.kirim.length} pengiriman dikembalikan` : ''}${inv ? '; tagihan internal disesuaikan' : ''}`);
  return jsonRes({ ok: true, dihapus: true, ref: d.o.ref_unit });
}

// Jawaban unit atas penawaran harga Bangun Nusa.
// body: { ref, aksi: 'setuju' | 'tawar' | 'batal', catatan?, items?:[{item_id, harga}] }  (items wajib untuk 'tawar')
export async function apiNego(env, ctx, unit, body) {
  const x = await orderUnit(env, unit, body);
  if (!x) return jsonRes({ ok: false, message: 'Order tidak ditemukan.' }, 404);
  const d = await muat(env, x.id);
  if (d.o.status !== 'nego') return jsonRes({ ok: false, message: 'Order tidak sedang menunggu jawaban harga.' }, 409);
  const aksi = String(body.aksi || ''); const catatan = String(body.catatan || '').trim().slice(0, 500);
  const oleh = String(body.oleh || unit.kode).slice(0, 120);
  if (aksi === 'setuju') {
    const kurang = d.items.some((i) => i.qty_disanggupi < i.qty_diminta);
    const status = kurang ? 'sebagian' : 'diterima';
    const stmts = d.items.map((i) => env.DB.prepare('UPDATE order_items SET harga_satuan = ? WHERE id = ?').bind(i.harga_tawar || i.harga_satuan, i.id));
    stmts.push(env.DB.prepare("UPDATE orders SET status = ?, diubah = datetime('now') WHERE id = ? AND status = 'nego'").bind(status, x.id));
    await env.DB.batch(stmts);
    await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(x.id, 'nego_setuju', `Pemesan menyetujui harga Bangun Nusa${catatan ? `: ${catatan}` : '.'}`, oleh).run();
    return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), status) });
  }
  if (aksi === 'tawar') {
    const isian = new Map((Array.isArray(body.items) ? body.items : []).map((i) => [Number(i.item_id), Math.round(Number(i.harga))]));
    if (!isian.size) return jsonRes({ ok: false, message: 'Isi harga tawaran per barang.' }, 400);
    const stmts = [];
    for (const i of d.items) {
      if (!isian.has(i.id)) continue;
      const h = isian.get(i.id);
      if (!(h > 0)) return jsonRes({ ok: false, message: `Harga tawaran ${i.nama} tidak valid.` }, 400);
      stmts.push(env.DB.prepare('UPDATE order_items SET harga_diminta = ? WHERE id = ?').bind(h, i.id));
    }
    stmts.push(env.DB.prepare("UPDATE orders SET status = 'masuk', nego_ke = nego_ke + 1, diubah = datetime('now') WHERE id = ? AND status = 'nego'").bind(x.id));
    await env.DB.batch(stmts);
    await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(x.id, 'nego_tawar', `Pemesan menawar balik harga${catatan ? `: ${catatan}` : '.'}`, oleh).run();
    return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), 'masuk') });
  }
  if (aksi === 'batal') {
    await env.DB.prepare("UPDATE orders SET status = 'dibatalkan', keterangan = ?, diubah = datetime('now') WHERE id = ? AND status = 'nego'").bind(catatan || 'Harga tidak disepakati.', x.id).run();
    await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(x.id, 'dibatalkan', `Dibatalkan pemesan karena harga tidak disepakati${catatan ? `: ${catatan}` : '.'}`, oleh).run();
    return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), 'dibatalkan') });
  }
  return jsonRes({ ok: false, message: 'Aksi tidak dikenal.' }, 400);
}

// body: { ref, surat_jalan, penerima, catatan, items?:[{item_id, qty_diterima}] } — tanpa items = semua diterima sesuai kiriman
export async function apiTerima(env, ctx, unit, body) {
  const x = await orderUnit(env, unit, body);
  if (!x) return jsonRes({ ok: false, message: 'Order tidak ditemukan.' }, 404);
  const data = await muat(env, x.id);
  const d = data.kirim.find((k) => k.nomor === String(body.surat_jalan || ''));
  if (!d) return jsonRes({ ok: false, message: 'Surat jalan tidak ditemukan untuk order ini.' }, 404);
  if (d.status === 'diterima') return jsonRes({ ok: true, ulang: true, ...bentukStatus(data) });
  if (!['dikirim', 'sampai'].includes(d.status)) return jsonRes({ ok: false, message: 'Barang belum dikirim.' }, 409);
  const isian = new Map((Array.isArray(body.items) ? body.items : []).map((i) => [Number(i.item_id), Number(i.qty_diterima)]));
  const stmts = [];
  let kurang = false;
  for (const di of d.items) {
    let q = isian.has(di.item_id) ? isian.get(di.item_id) : di.qty;
    if (!(q >= 0)) return jsonRes({ ok: false, message: 'Jumlah diterima tidak valid.' }, 400);
    q = bulat4(Math.min(q, di.qty));
    if (q < di.qty) kurang = true;
    stmts.push(env.DB.prepare('UPDATE delivery_items SET qty_diterima = ? WHERE id = ?').bind(q, di.id));
    stmts.push(env.DB.prepare('UPDATE order_items SET qty_diterima = ROUND(qty_diterima + ?, 4) WHERE id = ?').bind(q, di.item_id));
  }
  const penerima = String(body.penerima || '').slice(0, 120), catatan = String(body.catatan || '').slice(0, 500);
  stmts.push(env.DB.prepare("UPDATE deliveries SET status = 'diterima', diterima_waktu = datetime('now'), diterima_nama = ?, catatan_terima = ? WHERE id = ? AND status IN ('dikirim','sampai')")
    .bind(penerima, catatan, d.id));
  stmts.push(env.DB.prepare("UPDATE orders SET diubah = datetime('now') WHERE id = ?").bind(x.id));
  await env.DB.batch(stmts);
  await env.DB.prepare('INSERT INTO order_events (order_id, jenis, pesan, oleh) VALUES (?, ?, ?, ?)').bind(x.id, 'diterima_pemesan',
    `${d.nomor} diterima${penerima ? ` oleh ${penerima}` : ''}${kurang ? ' — ada barang kurang/rusak' : ''}${catatan ? `: ${catatan}` : '.'}`, unit.kode).run();
  await cekSelesai(env, ctx, x.id, null);
  return jsonRes({ ok: true, ...bentukStatus(await muat(env, x.id), 'diterima_pemesan') });
}

// Order selesai bila semua yang disanggupi sudah dikirim dan semua pengiriman sudah diterima pemesan.
async function cekSelesai(env, ctx, id, user) {
  const data = await muat(env, id);
  const { o, items, kirim } = data;
  if (!['diterima', 'sebagian'].includes(o.status)) return;
  if (!kirim.length || kirim.some((k) => k.status !== 'diterima')) return;
  if (items.some((i) => i.qty_dikirim < i.qty_disanggupi)) return;
  const selisih = items.some((i) => i.qty_diterima < i.qty_dikirim);
  await tutup(env, ctx, data, selisih ? 'ada_selisih' : 'selesai', selisih ? 'Semua barang sudah diterima, tetapi jumlah diterima kurang dari yang dikirim.' : 'Semua barang sudah diterima pemesan.', user);
}

async function tutup(env, ctx, data, status, pesan, user) {
  const { o } = data;
  await env.DB.prepare("UPDATE orders SET status = ?, selesai_waktu = datetime('now'), diubah = datetime('now') WHERE id = ?").bind(status, o.id).run();
  let info = '';
  const u = await env.DB.prepare('SELECT * FROM units WHERE kode = ?').bind(o.unit_kode).first();
  if (o.cara_bayar === 'per_order' && ['selesai', 'ada_selisih'].includes(status)) {
    const v = await buatTagihan(env, o.unit_kode, 'per_order', '', [o.id], u?.jatuh_tempo_hari ?? 14, user?.id ?? null);
    if (v) info = ` Tagihan ${v.nomor} sebesar ${rupiah(v.total)} diterbitkan.`;
  }
  await kabari(env, ctx, o.id, status, pesan + info, user?.nama || 'Sistem');
  return info;
}

// ======================= Halaman internal =======================

const FILTER = [['aktif', 'Perlu ditangani'], ['masuk', 'Order masuk'], ['nego', 'Negosiasi harga'], ['proses', 'Sedang dilayani'], ['selesai', 'Selesai'], ['semua', 'Semua']];

export async function daftar(env, user, url) {
  const f = FILTER.some(([k]) => k === url.searchParams.get('f')) ? url.searchParams.get('f') : 'aktif';
  const where = {
    aktif: "o.status IN ('masuk','nego','diterima','sebagian','ada_selisih')", masuk: "o.status = 'masuk'", nego: "o.status = 'nego'",
    proses: "o.status IN ('diterima','sebagian')", selesai: "o.status IN ('selesai','ditolak','dibatalkan')", semua: '1=1',
  }[f];
  const { results } = await env.DB.prepare(`SELECT o.*,
      (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS jml,
      (SELECT SUM(ROUND(i.qty_disanggupi * i.harga_satuan)) FROM order_items i WHERE i.order_id = o.id) AS nilai,
      (SELECT GROUP_CONCAT(d.status) FROM deliveries d WHERE d.order_id = o.id) AS kirim
    FROM orders o WHERE ${where} ORDER BY CASE o.status WHEN 'masuk' THEN 0 ELSE 1 END, o.id DESC LIMIT 300`).all();
  const nama = await namaUnit(env);
  const tab = FILTER.map(([k, l]) => `<a class="btn sm ${k === f ? '' : 'sec'}" href="/bn/order?f=${k}">${l}</a>`).join('');
  const isi = `<div class="row" style="gap:6px;margin-bottom:12px">${tab}</div>
    <table><tr><th>Nomor</th><th>Dari</th><th>Proyek</th><th>Masuk</th><th>Dibutuhkan</th><th>Status</th><th>Pengiriman</th><th style="text-align:right">Nilai</th></tr>${results.map((o) =>
    `<tr><td class="small"><a href="/bn/order/${o.id}">${esc(o.nomor)}</a><div class="muted">${esc(o.ref_unit)}</div></td><td>${esc(nama[o.unit_kode] || o.unit_kode)}</td><td>${esc(o.proyek)}<div class="small muted">${o.jml} barang</div></td>
     <td class="small">${waktu(o.dibuat)}</td><td class="small">${esc(o.tgl_dibutuhkan || '—')}</td><td>${pill(o.status)}</td>
     <td class="small">${o.kirim ? esc(String(o.kirim).split(',').map((s) => LABEL_KIRIM[s] || s).join(', ')) : '—'}</td><td style="text-align:right">${o.nilai ? rupiah(o.nilai) : '—'}</td></tr>`).join('')
    || '<tr><td colspan="8" class="muted">Tidak ada order.</td></tr>'}</table>`;
  return halamanBN(user, '/bn/order', 'Order unit', isi, url);
}

export async function detail(env, user, id, url) {
  const data = await muat(env, id);
  if (!data) return null;
  const { o, items, kirim, events } = data;
  const nama = await namaUnit(env);
  const mats = await semuaMaterial(env);
  const sisa = (i) => bulat4(i.qty_disanggupi - i.qty_dikirim);

  const tabelBarang = `<table><tr><th>Barang</th><th style="text-align:right">Diminta</th><th style="text-align:right">Disanggupi</th><th style="text-align:right">Dikirim</th><th style="text-align:right">Diterima</th><th style="text-align:right">Harga diminta</th><th style="text-align:right">Harga</th><th>Keterangan</th></tr>${items.map((i) =>
    `<tr><td>${esc(i.nama)}${i.spesifikasi ? `<div class="small">Spek: ${esc(i.spesifikasi)}</div>` : ''}${i.material_id ? `<div class="small muted">${esc(i.kode_material)} · stok ${angka(i.stok_sekarang)} ${esc(i.satuan)}</div>` : '<div class="small muted">Di luar katalog · stok tidak dicatat</div>'}</td>
     <td style="text-align:right">${angka(i.qty_diminta)} ${esc(i.satuan)}</td><td style="text-align:right">${o.status === 'masuk' ? '—' : angka(i.qty_disanggupi)}</td>
     <td style="text-align:right">${angka(i.qty_dikirim)}</td><td style="text-align:right">${angka(i.qty_diterima)}</td><td style="text-align:right">${i.harga_diminta ? rupiah(i.harga_diminta) : '<span class="small muted">ikut katalog</span>'}</td><td style="text-align:right">${o.status === 'nego' && i.harga_tawar ? `${rupiah(i.harga_tawar)}<div class="small muted">ditawarkan</div>` : rupiah(i.harga_satuan)}</td><td class="small">${esc(i.keterangan)}</td></tr>`).join('')}</table>`;

  let aksi = '';
  // 1) Putuskan order masuk
  if (o.status === 'masuk' && bolehBN(user, 'putus')) {
    const opsi = (pilih) => `<option value="">— tanpa katalog (opsional) —</option>${mats.map((m) => `<option value="${m.id}" ${m.id === pilih ? 'selected' : ''}>${esc(m.nama)} (${esc(m.satuan)}, stok ${angka(m.stok)})</option>`).join('')}`;
    aksi += `<div class="card" style="margin-top:16px"><h3>Putuskan order</h3>
      <p class="small muted">Material katalog boleh dikosongkan — barang di luar katalog tetap bisa diterima dan dikirim, hanya stoknya tidak dicatat. Isi jumlah yang disanggupi dan harga satuan per barang. Bila ada yang kurang dari diminta, order menjadi <b>diterima sebagian</b> dan keterangan wajib diisi.
      Bila harga Bangun Nusa berbeda dari harga yang diminta pemesan, order dikirim balik sebagai <b>penawaran harga</b> (negosiasi) dan pemesan memutuskan setuju, menawar, atau batal.${o.nego_ke ? ` <b>Ini tawaran balik ke-${o.nego_ke} dari pemesan.</b>` : ''}</p>
      <form method="post" action="/bn/order/${o.id}/putus"><table><tr><th>Barang</th><th>Material katalog</th><th style="width:110px">Diminta</th><th style="width:120px">Disanggupi</th><th style="width:130px">Harga diminta</th><th style="width:140px">Harga Bangun Nusa</th><th>Keterangan barang</th></tr>${items.map((i) => {
      const mk = mats.find((m) => m.id === i.material_id);
      const usul = i.harga_diminta || mk?.harga_jual || i.harga_satuan || 0;
      return `<tr><td>${esc(i.nama)}${i.spesifikasi ? `<div class="small">Spek: ${esc(i.spesifikasi)}</div>` : ''}<input type="hidden" name="item" value="${i.id}"></td><td><select name="material">${opsi(i.material_id)}</select></td><td>${angka(i.qty_diminta)} ${esc(i.satuan)}</td>
       <td><input name="qty" inputmode="decimal" value="${angka(i.material_id ? Math.min(i.qty_diminta, i.stok_sekarang) : i.qty_diminta)}"></td>
       <td>${i.harga_diminta ? rupiah(i.harga_diminta) : '<span class="small muted">ikut katalog</span>'}${mk ? `<div class="small muted">katalog ${rupiah(mk.harga_jual)}</div>` : ''}</td>
       <td><input name="harga" inputmode="numeric" value="${usul}"></td><td><input name="ket" maxlength="200"></td></tr>`; }).join('')}</table>
      <div class="f" style="margin-top:12px"><label>Keterangan untuk pemesan</label><textarea name="keterangan" maxlength="1000" placeholder="Wajib bila diterima sebagian atau ditolak"></textarea></div>
      <div class="row"><button class="btn" name="aksi" value="terima">Terima order / kirim penawaran harga</button><button class="btn danger" name="aksi" value="tolak">Tolak order</button></div></form></div>`;
  }
  if (o.status === 'nego') aksi += `<div class="alert ok" style="margin-top:16px">Penawaran harga sudah dikirim. Menunggu pemesan menyetujui, menawar balik, atau membatalkan.</div>`;
  // 2) Siapkan pengiriman
  const bisaKirim = ['diterima', 'sebagian'].includes(o.status) && items.some((i) => sisa(i) > 0);
  if (bisaKirim && bolehBN(user, 'siapkan')) {
    aksi += `<div class="card" style="margin-top:16px"><h3>Siapkan pengiriman</h3>
      <p class="small muted">Stok barang katalog berkurang saat barang disiapkan (barang di luar katalog tidak memotong stok). Surat jalan bisa dicetak setelah disimpan.</p>
      <form method="post" action="/bn/order/${o.id}/siapkan"><table><tr><th>Barang</th><th>Sisa disanggupi</th><th style="width:160px">Kirim sekarang</th></tr>${items.filter((i) => sisa(i) > 0).map((i) =>
      `<tr><td>${esc(i.nama)}<input type="hidden" name="item" value="${i.id}"></td><td>${angka(sisa(i))} ${esc(i.satuan)} <span class="small muted">${i.material_id ? `(stok ${angka(i.stok_sekarang ?? 0)})` : '(di luar katalog)'}</span></td>
       <td><input name="qty" inputmode="decimal" value="${angka(i.material_id ? Math.min(sisa(i), i.stok_sekarang ?? 0) : sisa(i))}"></td></tr>`).join('')}</table>
      <div class="two" style="margin-top:12px"><div class="f"><label>Pengantar / sopir</label><input name="pengantar" maxlength="120"></div><div class="f"><label>Kendaraan / nopol</label><input name="kendaraan" maxlength="60"></div></div>
      <div class="two"><div class="f"><label>Perkiraan tiba</label><input name="perkiraan_tiba" type="date"></div><div class="f"><label>Catatan</label><input name="catatan" maxlength="300"></div></div>
      <button class="btn">Siapkan &amp; buat surat jalan</button></form></div>`;
  }
  // 3) Tutup order secara manual (sisa tidak dikirim / selisih sudah diselesaikan)
  const adaJalan = kirim.some((k) => k.status !== 'diterima');
  if (['diterima', 'sebagian', 'ada_selisih'].includes(o.status) && !adaJalan && bolehBN(user, 'putus')) {
    aksi += `<div class="card" style="margin-top:16px"><h3>Tutup order</h3><p class="small muted">${o.status === 'ada_selisih' ? 'Tutup setelah selisih diselesaikan dengan pemesan.' : 'Dipakai bila sisa barang tidak akan dikirim.'} Keterangan dikirim ke pemesan.</p>
      <form method="post" action="/bn/order/${o.id}/tutup" class="row"><input name="keterangan" required maxlength="300" placeholder="Keterangan penutupan" style="flex:1"><button class="btn sec">Tutup order</button></form></div>`;
  }

  const kartuKirim = kirim.map((d) => {
    const baris = d.items.map((x) => { const i = items.find((y) => y.id === x.item_id); return `${esc(i?.nama || '')} ${angka(x.qty)} ${esc(i?.satuan || '')}${x.qty_diterima !== null && x.qty_diterima !== undefined ? ` (diterima ${angka(x.qty_diterima)})` : ''}`; }).join('<br>');
    let tombol = '';
    if (d.status === 'disiapkan' && bolehBN(user, 'antar')) {
      tombol = `<form method="post" action="/bn/order/${o.id}/kirim/${d.id}"><div class="two"><div class="f"><label>Pengantar / sopir</label><input name="pengantar" value="${esc(d.pengantar)}" required maxlength="120"></div>
        <div class="f"><label>Kendaraan / nopol</label><input name="kendaraan" value="${esc(d.kendaraan)}" maxlength="60"></div></div>
        <div class="f"><label>Perkiraan tiba</label><input name="perkiraan_tiba" type="date" value="${esc(d.perkiraan_tiba)}"></div><button class="btn sm">Tandai berangkat</button></form>`;
    } else if (d.status === 'dikirim' && bolehBN(user, 'antar')) {
      tombol = `<form method="post" action="/bn/order/${o.id}/sampai/${d.id}" class="row"><input name="catatan" maxlength="300" placeholder="Catatan serah barang (diterima oleh siapa, kondisi)" style="flex:1"><button class="btn sm">Tandai sampai di tujuan</button></form>`;
    } else if (d.status === 'sampai') {
      tombol = '<p class="small muted">Menunggu pemesan menekan <b>Diterima</b> di websitenya.</p>';
    }
    return `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(d.nomor)}</h3>${pill(d.status, LABEL_KIRIM)}</div>
      <p class="small">${baris}</p><p class="small muted">Disiapkan ${waktu(d.disiapkan_waktu)}${d.pengantar ? ` · ${esc(d.pengantar)}` : ''}${d.kendaraan ? ` · ${esc(d.kendaraan)}` : ''}${d.perkiraan_tiba ? ` · perkiraan tiba ${esc(d.perkiraan_tiba)}` : ''}
      ${d.dikirim_waktu ? `<br>Berangkat ${waktu(d.dikirim_waktu)}` : ''}${d.sampai_waktu ? `<br>Sampai ${waktu(d.sampai_waktu)}${d.catatan_sampai ? ` — ${esc(d.catatan_sampai)}` : ''}` : ''}
      ${d.diterima_waktu ? `<br>Diterima pemesan ${waktu(d.diterima_waktu)}${d.diterima_nama ? ` oleh ${esc(d.diterima_nama)}` : ''}${d.catatan_terima ? ` — ${esc(d.catatan_terima)}` : ''}` : ''}</p>
      <div class="row"><a class="btn sm sec" href="/bn/order/${o.id}/surat-jalan/${d.id}" target="_blank">Cetak surat jalan</a></div>${tombol}</div>`;
  }).join('');

  const riwayat = `<table>${events.map((e) => `<tr><td class="small" style="width:150px">${waktu(e.waktu)}</td><td class="small">${esc(e.pesan)}</td><td class="small muted">${esc(e.oleh)}</td></tr>`).join('')}</table>`;
  const isi = `<p><a href="/bn/order">← Daftar order</a></p>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(o.nomor)}</h3>${pill(o.status)}</div>
    <div class="two small" style="margin-top:8px"><div>Dari: <b>${esc(nama[o.unit_kode] || o.unit_kode)}</b> · ref. ${esc(o.ref_unit)}<br>Proyek: ${esc(o.proyek || '—')}<br>Pemesan: ${esc(o.pemesan_nama || '—')}${o.pemesan_kontak ? ` · ${esc(o.pemesan_kontak)}` : ''}</div>
    <div>Alamat kirim: ${esc(o.alamat_kirim || '—')}<br>Dibutuhkan: ${esc(o.tgl_dibutuhkan || '—')}<br>Cara bayar: ${o.cara_bayar === 'rekap_bulanan' ? 'Rekap bulanan' : 'Per order'}</div></div>
    ${o.catatan ? `<p class="small">Catatan pemesan: ${esc(o.catatan)}</p>` : ''}${o.keterangan ? `<div class="alert ${o.status === 'ditolak' ? 'err' : 'ok'}" style="margin-top:8px">Keterangan Bangun Nusa: ${esc(o.keterangan)}</div>` : ''}</div>
    <h3 style="margin-top:20px">Barang</h3>${tabelBarang}${aksi}
    ${kirim.length ? `<h3 style="margin-top:20px">Pengiriman</h3>${kartuKirim}` : ''}
    <h3 style="margin-top:20px">Riwayat</h3>${riwayat}`;
  return halamanBN(user, '/bn/order', `Order ${o.nomor}`, isi, url);
}

export async function putus(env, ctx, user, id, request) {
  if (!bolehBN(user, 'putus')) return null;
  const data = await muat(env, id);
  if (!data) return null;
  const back = `/bn/order/${id}`;
  if (data.o.status !== 'masuk') return ke(back, 'err', 'Order sudah diputuskan.');
  const f = await request.formData();
  const aksi = f.get('aksi');
  const keterangan = teks(f, 'keterangan', 1000);
  if (aksi === 'tolak') {
    if (!keterangan) return ke(back, 'err', 'Alasan penolakan wajib diisi.');
    await env.DB.prepare("UPDATE orders SET status = 'ditolak', keterangan = ?, diputus_oleh = ?, diputus_waktu = datetime('now'), diubah = datetime('now') WHERE id = ? AND status = 'masuk'")
      .bind(keterangan, user.id, id).run();
    await catat(env, user.id, 'order_tolak', data.o.nomor);
    await kabari(env, ctx, id, 'ditolak', `Order ditolak Bangun Nusa: ${keterangan}`, user.nama);
    return ke(back, 'ok', 'Order ditolak. Pemesan diberi tahu.');
  }
  const ids = f.getAll('item').map(Number), qtys = f.getAll('qty'), matsIn = f.getAll('material'), kets = f.getAll('ket'), hargaIn = f.getAll('harga');
  const mats = new Map((await semuaMaterial(env, false)).map((m) => [m.id, m]));
  const stmts = [];
  let kurang = false, total = 0, beda = false;
  for (const [n, itemId] of ids.entries()) {
    const it = data.items.find((i) => i.id === itemId);
    if (!it) return ke(back, 'err', 'Data barang tidak cocok.');
    const q = parseQty(qtys[n]);
    if (!(q >= 0)) return ke(back, 'err', `Jumlah disanggupi untuk ${it.nama} tidak valid.`);
    if (q > it.qty_diminta) return ke(back, 'err', `${it.nama}: disanggupi tidak boleh melebihi yang diminta.`);
    const mid = Number(matsIn[n]) || null;
    const m = mid ? mats.get(mid) : null;
    if (q < it.qty_diminta) kurang = true;
    total += q;
    const hIsi = String(hargaIn[n] ?? '').replace(/[^0-9]/g, '');
    const h = hIsi ? Number(hIsi) : (it.harga_diminta || (m ? m.harga_jual : it.harga_satuan));
    if (q > 0 && !(h > 0)) return ke(back, 'err', `${it.nama}: harga satuan wajib diisi.`);
    if (q > 0 && it.harga_diminta && h !== it.harga_diminta) beda = true;
    stmts.push(env.DB.prepare('UPDATE order_items SET material_id = ?, harga_satuan = ?, harga_tawar = ?, qty_disanggupi = ?, keterangan = ? WHERE id = ?')
      .bind(m ? m.id : it.material_id, h, h, bulat4(q), String(kets[n] || '').trim().slice(0, 200), it.id));
  }
  if (total <= 0) return ke(back, 'err', 'Tidak ada barang yang disanggupi. Gunakan Tolak order bila memang tidak bisa dilayani.');
  if (kurang && !keterangan) return ke(back, 'err', 'Ada barang yang disanggupi kurang dari diminta. Keterangan untuk pemesan wajib diisi.');
  if (beda) {
    stmts.push(env.DB.prepare("UPDATE orders SET status = 'nego', keterangan = ?, diputus_oleh = ?, diputus_waktu = datetime('now'), diubah = datetime('now') WHERE id = ? AND status = 'masuk'")
      .bind(keterangan, user.id, id));
    await env.DB.batch(stmts);
    await catat(env, user.id, 'order_nego', data.o.nomor);
    await kabari(env, ctx, id, 'nego', `Bangun Nusa mengajukan penawaran harga${keterangan ? `: ${keterangan}` : '.'}`, user.nama);
    return ke(back, 'ok', 'Harga berbeda dari yang diminta: penawaran harga dikirim ke pemesan. Order menunggu jawaban pemesan.');
  }
  const status = kurang ? 'sebagian' : 'diterima';
  stmts.push(env.DB.prepare("UPDATE orders SET status = ?, keterangan = ?, diputus_oleh = ?, diputus_waktu = datetime('now'), diubah = datetime('now') WHERE id = ? AND status = 'masuk'")
    .bind(status, keterangan, user.id, id));
  await env.DB.batch(stmts);
  await catat(env, user.id, 'order_terima', `${data.o.nomor} ${status}`);
  await kabari(env, ctx, id, status, kurang ? `Order diterima sebagian: ${keterangan}` : `Order diterima Bangun Nusa${keterangan ? `: ${keterangan}` : ' dan sedang disiapkan.'}`, user.nama);
  return ke(back, 'ok', kurang ? 'Order diterima sebagian. Pemesan diberi tahu beserta keterangannya.' : 'Order diterima. Pemesan diberi tahu.');
}

export async function siapkan(env, ctx, user, id, request) {
  if (!bolehBN(user, 'siapkan')) return null;
  const data = await muat(env, id);
  if (!data) return null;
  const back = `/bn/order/${id}`;
  if (!['diterima', 'sebagian'].includes(data.o.status)) return ke(back, 'err', 'Order ini tidak dalam tahap pengiriman.');
  const f = await request.formData();
  const ids = f.getAll('item').map(Number), qtys = f.getAll('qty');
  const kirim = [];
  for (const [n, itemId] of ids.entries()) {
    const it = data.items.find((i) => i.id === itemId);
    if (!it) return ke(back, 'err', 'Data barang tidak cocok.');
    const q = parseQty(qtys[n]);
    if (!q) continue;
    if (!(q > 0)) return ke(back, 'err', `Jumlah kirim ${it.nama} tidak valid.`);
    if (q > bulat4(it.qty_disanggupi - it.qty_dikirim)) return ke(back, 'err', `${it.nama}: melebihi sisa yang disanggupi.`);
    kirim.push({ it, q: bulat4(q) });
  }
  if (!kirim.length) return ke(back, 'err', 'Isi jumlah barang yang dikirim.');
  const nomor = await nomorBaru(env, 'SJ-BN');
  const did = '(SELECT id FROM deliveries WHERE nomor = ?)';
  const stmts = [env.DB.prepare('INSERT INTO deliveries (nomor, order_id, pengantar, kendaraan, perkiraan_tiba, catatan, disiapkan_oleh) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(nomor, id, teks(f, 'pengantar', 120), teks(f, 'kendaraan', 60), /^\d{4}-\d{2}-\d{2}$/.test(f.get('perkiraan_tiba') || '') ? f.get('perkiraan_tiba') : '', teks(f, 'catatan', 300), user.id)];
  for (const { it, q } of kirim) {
    stmts.push(env.DB.prepare(`INSERT INTO delivery_items (delivery_id, item_id, qty) VALUES (${did}, ?, ?)`).bind(nomor, it.id, q));
    stmts.push(env.DB.prepare('UPDATE order_items SET qty_dikirim = ROUND(qty_dikirim + ?, 4) WHERE id = ?').bind(q, it.id));
    if (it.material_id) stmts.push(...gerakStok(env, it.material_id, 'keluar', -q, 'pengiriman', id, `${nomor} · ${data.o.nomor}`, user.id));
  }
  stmts.push(env.DB.prepare("UPDATE orders SET diubah = datetime('now') WHERE id = ?").bind(id));
  try { await env.DB.batch(stmts); } catch (e) {
    if (stokKurang(e)) return ke(back, 'err', 'Stok tidak cukup untuk jumlah yang dikirim. Kurangi jumlahnya atau catat pembelian dulu.');
    throw e;
  }
  await catat(env, user.id, 'kirim_siapkan', nomor);
  await kabari(env, ctx, id, 'disiapkan', `Barang sedang disiapkan (surat jalan ${nomor}).`, user.nama);
  return ke(back, 'ok', `Surat jalan ${nomor} dibuat.`);
}

async function ambilKirim(env, id, did) {
  return env.DB.prepare('SELECT * FROM deliveries WHERE id = ? AND order_id = ?').bind(did, id).first();
}

export async function berangkat(env, ctx, user, id, did, request) {
  if (!bolehBN(user, 'antar')) return null;
  const d = await ambilKirim(env, id, did);
  if (!d) return null;
  const back = `/bn/order/${id}`;
  if (d.status !== 'disiapkan') return ke(back, 'err', 'Pengiriman ini sudah berangkat.');
  const f = await request.formData();
  const pengantar = teks(f, 'pengantar', 120), kendaraan = teks(f, 'kendaraan', 60);
  const tiba = /^\d{4}-\d{2}-\d{2}$/.test(f.get('perkiraan_tiba') || '') ? f.get('perkiraan_tiba') : d.perkiraan_tiba;
  if (!pengantar) return ke(back, 'err', 'Nama pengantar wajib diisi.');
  await env.DB.prepare("UPDATE deliveries SET status = 'dikirim', pengantar = ?, kendaraan = ?, perkiraan_tiba = ?, dikirim_waktu = datetime('now') WHERE id = ? AND status = 'disiapkan'")
    .bind(pengantar, kendaraan, tiba, did).run();
  await catat(env, user.id, 'kirim_berangkat', d.nomor);
  await kabari(env, ctx, id, 'dikirim', `Barang dalam pengiriman (${d.nomor}) oleh ${pengantar}${kendaraan ? `, ${kendaraan}` : ''}${tiba ? `, perkiraan tiba ${tiba}` : ''}.`, user.nama);
  return ke(back, 'ok', 'Pengiriman ditandai berangkat. Pemesan diberi tahu.');
}

export async function sampai(env, ctx, user, id, did, request) {
  if (!bolehBN(user, 'antar')) return null;
  const d = await ambilKirim(env, id, did);
  if (!d) return null;
  const back = `/bn/order/${id}`;
  if (d.status !== 'dikirim') return ke(back, 'err', 'Pengiriman ini belum berangkat atau sudah sampai.');
  const catatan = teks(await request.formData(), 'catatan', 300);
  await env.DB.prepare("UPDATE deliveries SET status = 'sampai', sampai_waktu = datetime('now'), catatan_sampai = ? WHERE id = ? AND status = 'dikirim'").bind(catatan, did).run();
  await catat(env, user.id, 'kirim_sampai', d.nomor);
  await kabari(env, ctx, id, 'sampai', `Barang sudah sampai di tujuan (${d.nomor}). Mohon tekan Diterima setelah barang dicek.${catatan ? ` Catatan: ${catatan}` : ''}`, user.nama);
  return ke(back, 'ok', 'Ditandai sampai. Pemesan diminta mengonfirmasi penerimaan.');
}

export async function tutupManual(env, ctx, user, id, request) {
  if (!bolehBN(user, 'putus')) return null;
  const data = await muat(env, id);
  if (!data) return null;
  const back = `/bn/order/${id}`;
  if (!['diterima', 'sebagian', 'ada_selisih'].includes(data.o.status) || data.kirim.some((k) => k.status !== 'diterima')) return ke(back, 'err', 'Order belum bisa ditutup.');
  const ket = teks(await request.formData(), 'keterangan', 300);
  if (!ket) return ke(back, 'err', 'Keterangan wajib diisi.');
  await env.DB.prepare("UPDATE orders SET keterangan = CASE WHEN keterangan = '' THEN ? ELSE keterangan || ' | ' || ? END WHERE id = ?").bind(ket, ket, id).run();
  const status = data.kirim.length ? 'selesai' : 'dibatalkan';
  const info = await tutup(env, ctx, data, status, `Order ditutup Bangun Nusa: ${ket}`, user);
  await catat(env, user.id, 'order_tutup', data.o.nomor);
  return ke(back, 'ok', `Order ditutup.${info}`);
}

export async function suratJalan(env, user, id, did) {
  const data = await muat(env, id);
  const d = data?.kirim.find((k) => k.id === did);
  if (!d) return null;
  const { o, items } = data;
  const nama = await namaUnit(env);
  const pembuat = await env.DB.prepare('SELECT nama FROM users WHERE id = ?').bind(d.disiapkan_oleh).first();
  return halamanCetak(`Surat Jalan ${d.nomor}`, `<div class="kop"><div><h1>Bangun Nusa</h1><div>Toko material bangunan · Grup MAW Group</div></div>
    <div style="text-align:right"><b>SURAT JALAN</b><br>${esc(d.nomor)}<br>${waktu(d.dikirim_waktu || d.disiapkan_waktu)}</div></div>
    <div>Kepada: <b>${esc(nama[o.unit_kode] || o.unit_kode)}</b> — ${esc(o.proyek)}<br>Alamat: ${esc(o.alamat_kirim || '—')}<br>Penerima: ${esc(o.pemesan_nama || '—')}${o.pemesan_kontak ? ` · ${esc(o.pemesan_kontak)}` : ''}
    <br>Order: ${esc(o.nomor)} (ref. ${esc(o.ref_unit)})${d.pengantar ? `<br>Pengantar: ${esc(d.pengantar)}${d.kendaraan ? ` · ${esc(d.kendaraan)}` : ''}` : ''}</div>
    <table><tr><th>No</th><th>Material</th><th class="r">Jumlah</th><th>Satuan</th><th>Diterima</th></tr>${d.items.map((x, n) => {
      const i = items.find((y) => y.id === x.item_id);
      return `<tr><td>${n + 1}</td><td>${esc(i?.nama || '')}</td><td class="r">${angka(x.qty)}</td><td>${esc(i?.satuan || '')}</td><td></td></tr>`;
    }).join('')}</table>${d.catatan ? `<p>Catatan: ${esc(d.catatan)}</p>` : ''}
    <div class="ttd"><div>Pengirim<div class="garis">${esc(pembuat?.nama || '')}</div></div><div>Penerima<div class="garis">&nbsp;</div></div></div>`);
}

export async function daftarPengiriman(env, user, url) {
  const { results } = await env.DB.prepare(`SELECT d.*, o.nomor AS order_nomor, o.unit_kode, o.proyek, o.alamat_kirim FROM deliveries d JOIN orders o ON o.id = d.order_id
    WHERE d.status != 'diterima' OR d.diterima_waktu > datetime('now', '-7 days') ORDER BY CASE d.status WHEN 'disiapkan' THEN 0 WHEN 'dikirim' THEN 1 WHEN 'sampai' THEN 2 ELSE 3 END, d.id DESC LIMIT 200`).all();
  const nama = await namaUnit(env);
  const isi = `<table><tr><th>Surat jalan</th><th>Tujuan</th><th>Alamat</th><th>Pengantar</th><th>Perkiraan tiba</th><th>Status</th></tr>${results.map((d) =>
    `<tr><td class="small"><a href="/bn/order/${d.order_id}">${esc(d.nomor)}</a><div class="muted">${esc(d.order_nomor)}</div></td><td>${esc(nama[d.unit_kode] || d.unit_kode)}<div class="small muted">${esc(d.proyek)}</div></td>
     <td class="small">${esc(d.alamat_kirim)}</td><td class="small">${esc(d.pengantar || '—')}${d.kendaraan ? `<br>${esc(d.kendaraan)}` : ''}</td><td class="small">${esc(d.perkiraan_tiba || '—')}</td><td>${pill(d.status, LABEL_KIRIM)}</td></tr>`).join('')
    || '<tr><td colspan="6" class="muted">Tidak ada pengiriman berjalan.</td></tr>'}</table>
    <p class="small muted">Pengiriman yang sudah diterima tampil 7 hari terakhir.</p>`;
  return halamanBN(user, '/bn/pengiriman', 'Pengiriman', isi, url);
}

// ======================= Tagihan internal =======================

export async function buatTagihan(env, unit, mode, periode, orderIds, hari, userId) {
  const belum = [];
  for (const id of orderIds) {
    if (!(await env.DB.prepare('SELECT 1 FROM internal_invoice_orders WHERE order_id = ?').bind(id).first())) belum.push(id);
  }
  if (!belum.length) return null;
  const nilai = [];
  for (const id of belum) {
    const v = await env.DB.prepare('SELECT COALESCE(SUM(ROUND(qty_diterima * harga_satuan)), 0) AS n FROM order_items WHERE order_id = ?').bind(id).first();
    nilai.push({ id, n: v.n });
  }
  const total = nilai.reduce((s, x) => s + x.n, 0);
  if (total <= 0) return null;
  const nomor = await nomorBaru(env, 'INV-BN');
  const vid = '(SELECT id FROM internal_invoices WHERE nomor = ?)';
  const stmts = [env.DB.prepare('INSERT INTO internal_invoices (nomor, ke_unit, mode, periode, total, jatuh_tempo, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(nomor, unit, mode, periode, total, tambahHari(tanggalWita(), hari), userId)];
  for (const x of nilai) stmts.push(env.DB.prepare(`INSERT OR IGNORE INTO internal_invoice_orders (invoice_id, order_id, nilai) VALUES (${vid}, ?, ?)`).bind(nomor, x.id, x.n));
  await env.DB.batch(stmts);
  await catat(env, userId, 'tagihan_baru', nomor);
  return { nomor, total };
}

