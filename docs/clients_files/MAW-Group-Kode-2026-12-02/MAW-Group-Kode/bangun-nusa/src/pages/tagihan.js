// Tagihan internal ke unit: per order (otomatis saat order selesai) atau rekap bulanan.
import { esc, redirect } from '../lib/html.js';
import { catat } from '../lib/auth.js';
import { bolehBN } from '../lib/akses.js';
import { rupiah, angka, waktu, tanggalWita, namaBulan } from '../lib/util.js';
import { halamanBN, halamanCetak } from './toko.js';
import { buatTagihan } from './order.js';
import { pastikanTabel } from '../lib/tagihan-unit.js';

const ke = (path, jenis, pesan) => redirect(`${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}`);

async function namaUnit(env) {
  const { results } = await env.DB.prepare('SELECT kode, nama FROM units').all();
  return Object.fromEntries(results.map((u) => [u.kode, u.nama]));
}

const SQL_SIAP_REKAP = `SELECT o.unit_kode, strftime('%Y-%m', o.selesai_waktu, '+8 hours') AS periode, COUNT(*) AS n FROM orders o
  WHERE o.status IN ('selesai','ada_selisih') AND o.cara_bayar = 'rekap_bulanan'
  AND NOT EXISTS (SELECT 1 FROM internal_invoice_orders x WHERE x.order_id = o.id)`;

export async function daftar(env, user, url) {
  const { results } = await env.DB.prepare(`SELECT v.*, (SELECT COUNT(*) FROM internal_invoice_orders x WHERE x.invoice_id = v.id) AS jml
    FROM internal_invoices v ORDER BY v.id DESC LIMIT 300`).all();
  const nama = await namaUnit(env);
  const tabel = `<table><tr><th>Nomor</th><th>Unit</th><th>Jenis</th><th>Terbit</th><th>Jatuh tempo</th><th style="text-align:right">Total</th><th>Status</th></tr>${results.map((v) =>
    `<tr><td class="small"><a href="/bn/tagihan/${v.id}">${esc(v.nomor)}</a></td><td>${esc(nama[v.ke_unit] || v.ke_unit)}</td><td class="small">${v.mode === 'per_order' ? 'Per order' : `Rekap ${esc(namaBulan(v.periode))}`} · ${v.jml} order</td>
     <td class="small">${waktu(v.dibuat, false)}</td><td class="small"${v.status === 'belum' && v.jatuh_tempo < tanggalWita() ? ' style="color:var(--danger)"' : ''}>${esc(v.jatuh_tempo)}</td>
     <td style="text-align:right">${rupiah(v.total)}</td><td>${v.status === 'lunas' ? '<span class="pill selesai">Lunas</span>' : '<span class="pill masuk">Belum lunas</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Belum ada tagihan.</td></tr>'}</table>`;
  let kelola = '';
  if (bolehBN(user, 'tagihan')) {
    const { results: units } = await env.DB.prepare('SELECT * FROM units ORDER BY kode').all();
    const { results: siap } = await env.DB.prepare(`${SQL_SIAP_REKAP} GROUP BY o.unit_kode, periode ORDER BY periode`).all();
    kelola = `<div class="two" style="margin-bottom:16px"><div class="card"><h3>Cara tagih per unit</h3><p class="small muted">Berlaku untuk order berikutnya. Unit juga bisa memilih per order saat mengirim order.</p>
      <form method="post" action="/bn/tagihan/pengaturan"><table>${units.map((u) =>
      `<tr><td>${esc(u.nama)}<input type="hidden" name="unit" value="${u.kode}"></td><td><select name="mode"><option value="per_order" ${u.cara_bayar === 'per_order' ? 'selected' : ''}>Per order</option>
       <option value="rekap_bulanan" ${u.cara_bayar === 'rekap_bulanan' ? 'selected' : ''}>Rekap bulanan</option></select></td><td><input name="hari" value="${u.jatuh_tempo_hari}" style="width:70px"> hari</td></tr>`).join('')}</table>
      <button class="btn sm">Simpan</button></form></div>
      <div class="card"><h3>Buat rekap bulanan</h3>${siap.length ? `<table>${siap.map((s) =>
      `<tr><td>${esc(nama[s.unit_kode] || s.unit_kode)}</td><td>${esc(namaBulan(s.periode))}</td><td>${s.n} order</td><td><form method="post" action="/bn/tagihan/rekap" style="margin:0">
       <input type="hidden" name="unit" value="${s.unit_kode}"><input type="hidden" name="periode" value="${s.periode}"><button class="btn sm">Terbitkan</button></form></td></tr>`).join('')}</table>`
      : '<p class="muted">Tidak ada order yang menunggu rekap.</p>'}</div></div>`;
  }
  return halamanBN(user, '/bn/tagihan', 'Tagihan internal', kelola + tabel, url);
}

export async function simpanPengaturan(env, user, request) {
  if (!bolehBN(user, 'tagihan')) return null;
  const f = await request.formData();
  const units = f.getAll('unit'), modes = f.getAll('mode'), haris = f.getAll('hari');
  const stmts = units.map((u, i) => env.DB.prepare('UPDATE units SET cara_bayar = ?, jatuh_tempo_hari = ? WHERE kode = ?')
    .bind(modes[i] === 'rekap_bulanan' ? 'rekap_bulanan' : 'per_order', Math.min(90, Math.max(0, parseInt(haris[i], 10) || 14)), String(u)));
  if (stmts.length) await env.DB.batch(stmts);
  await catat(env, user.id, 'ubah_cara_tagih');
  return ke('/bn/tagihan', 'ok', 'Cara tagih tersimpan.');
}

export async function rekap(env, user, request) {
  if (!bolehBN(user, 'tagihan')) return null;
  const f = await request.formData();
  const unit = String(f.get('unit') || ''), periode = String(f.get('periode') || '');
  if (!/^[A-Z]{2,5}$/.test(unit) || !/^\d{4}-\d{2}$/.test(periode)) return ke('/bn/tagihan', 'err', 'Data rekap tidak valid.');
  const { results } = await env.DB.prepare(`SELECT o.id FROM orders o WHERE o.status IN ('selesai','ada_selisih') AND o.cara_bayar = 'rekap_bulanan' AND o.unit_kode = ?
    AND strftime('%Y-%m', o.selesai_waktu, '+8 hours') = ? AND NOT EXISTS (SELECT 1 FROM internal_invoice_orders x WHERE x.order_id = o.id)`).bind(unit, periode).all();
  if (!results.length) return ke('/bn/tagihan', 'err', 'Tidak ada order untuk direkap.');
  const u = await env.DB.prepare('SELECT jatuh_tempo_hari FROM units WHERE kode = ?').bind(unit).first();
  const v = await buatTagihan(env, unit, 'rekap_bulanan', periode, results.map((r) => r.id), u?.jatuh_tempo_hari ?? 14, user.id);
  return v ? ke('/bn/tagihan', 'ok', `Tagihan ${v.nomor} (${rupiah(v.total)}) diterbitkan.`) : ke('/bn/tagihan', 'err', 'Nilai rekap nol; tidak ada tagihan dibuat.');
}

export async function lihat(env, user, id, url) {
  const v = await env.DB.prepare('SELECT v.*, u.nama AS pembayar FROM internal_invoices v LEFT JOIN users u ON u.id = v.dibayar_oleh WHERE v.id = ?').bind(id).first();
  if (!v) return null;
  const { results } = await env.DB.prepare(`SELECT x.nilai, o.id, o.nomor, o.ref_unit, o.proyek, o.selesai_waktu FROM internal_invoice_orders x JOIN orders o ON o.id = x.order_id WHERE x.invoice_id = ? ORDER BY o.id`).bind(id).all();
  const rinci = [];
  for (const o of results) {
    const { results: it } = await env.DB.prepare('SELECT nama, satuan, qty_diterima, harga_satuan FROM order_items WHERE order_id = ? AND qty_diterima > 0').bind(o.id).all();
    rinci.push({ o, it });
  }
  const nama = await namaUnit(env);
  // Pelunasan tagihan internal hanya lewat alur Tagihkan → unit membayar dengan bukti (otomatis lunas).
  const bayar = '';
  const flash = (url.searchParams.get('ok') ? `<p class="aksi" style="color:#14493f">${esc(url.searchParams.get('ok'))}</p>` : '') + (url.searchParams.get('err') ? `<p class="aksi" style="color:#9b2c1f">${esc(url.searchParams.get('err'))}</p>` : '');
  // Tagihan ke unit lewat Keuangan (unit membayar & melampirkan bukti; tagihan internal otomatis lunas).
  await pastikanTabel(env);
  const tu = (await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='keluar' AND ref_jenis='invoice' AND ref_lokal=? AND status!='Dibatalkan' ORDER BY id DESC").bind(v.nomor).all()).results;
  const tagihkan = bolehBN(user, 'tagihan') ? `<div class="aksi" style="margin:12px 0;padding:12px;border:1px solid #ddd;border-radius:10px">${tu.length
    ? `Ditagihkan ke unit: ${tu.map((t) => `<b>${esc(t.nomor)}</b> (${esc(t.status)}${t.bukti_id ? `, <a href="/bn/keuangan/bukti/${t.bukti_id}" target="_blank" rel="noopener">bukti</a>` : ''})`).join(', ')} · <a href="/bn/keuangan">Keuangan</a>`
    : v.status === 'belum' ? `<form method="post" action="/bn/keuangan/tagihan" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <input type="hidden" name="unit" value="${esc(v.ke_unit)}"><input type="hidden" name="ref_jenis" value="invoice"><input type="hidden" name="ref" value="${esc(results[0]?.ref_unit || v.nomor)}">
      <input type="hidden" name="ref_lokal" value="${esc(v.nomor)}"><input type="hidden" name="nominal" value="${v.total}"><input type="hidden" name="jatuh_tempo" value="${esc(v.jatuh_tempo)}">
      <input type="hidden" name="judul" value="${esc(`Material Bangun Nusa ${v.nomor}`)}"><input type="hidden" name="kembali" value="/bn/tagihan/${id}">
      <input type="hidden" name="keterangan" value="${esc(results.map((o) => `${o.nomor} (ref. ${o.ref_unit})`).join(', ').slice(0, 900))}">
      <button>Tagihkan ke ${esc(nama[v.ke_unit] || v.ke_unit)} (${rupiah(v.total)})</button><span style="font-size:12px;color:#666">Unit membayar & melampirkan bukti transfer di menu Keuangan-nya.</span></form>` : ''}</div>` : '';
  return halamanCetak(`Tagihan ${v.nomor}`, `${flash}${tagihkan}${bayar}<div class="kop"><div><h1>Bangun Nusa</h1><div>Toko material bangunan · Grup MAW Group</div></div>
    <div style="text-align:right"><b>TAGIHAN INTERNAL</b><br>${esc(v.nomor)}<br>Terbit ${waktu(v.dibuat, false)}<br>Jatuh tempo ${esc(v.jatuh_tempo)}</div></div>
    <div>Kepada: <b>${esc(nama[v.ke_unit] || v.ke_unit)}</b><br>${v.mode === 'per_order' ? 'Tagihan per order' : `Rekap bulan ${esc(namaBulan(v.periode))}`}</div>
    ${rinci.map(({ o, it }) => `<h3 style="margin:16px 0 0;font-size:15px">${esc(o.nomor)} (ref. ${esc(o.ref_unit)}) — ${esc(o.proyek)} <span style="font-weight:400">(selesai ${waktu(o.selesai_waktu, false)})</span></h3>
      <table><tr><th>Material</th><th class="r">Qty diterima</th><th class="r">Harga</th><th class="r">Jumlah</th></tr>${it.map((i) =>
      `<tr><td>${esc(i.nama)}</td><td class="r">${angka(i.qty_diterima)} ${esc(i.satuan)}</td><td class="r">${rupiah(i.harga_satuan)}</td><td class="r">${rupiah(Math.round(i.qty_diterima * i.harga_satuan))}</td></tr>`).join('')}
      <tr><th colspan="3" class="r">Subtotal</th><th class="r">${rupiah(o.nilai)}</th></tr></table>`).join('')}
    <h2 style="text-align:right">Total ${rupiah(v.total)}</h2>
    <p>Status: <b>${v.status === 'lunas' ? `LUNAS ${waktu(v.dibayar_waktu)} (dicatat ${esc(v.pembayar || '')})${v.catatan_bayar ? ` — ${esc(v.catatan_bayar)}` : ''}` : 'BELUM LUNAS'}</b></p>`);
}

export async function tandaiLunas(env, user, id, request) {
  return redirect(`/bn/tagihan/${id}?err=${encodeURIComponent('Pelunasan manual dinonaktifkan. Gunakan tombol "Tagihkan ke unit"; tagihan otomatis lunas saat unit membayar dengan bukti transfer.')}`);
  if (!bolehBN(user, 'tagihan')) return null;
  const v = await env.DB.prepare('SELECT * FROM internal_invoices WHERE id = ?').bind(id).first();
  if (!v || v.status !== 'belum') return null;
  const catatan = String((await request.formData()).get('catatan') || '').trim().slice(0, 200);
  await env.DB.prepare("UPDATE internal_invoices SET status='lunas', dibayar_waktu=datetime('now'), dibayar_oleh=?, catatan_bayar=? WHERE id=? AND status='belum'").bind(user.id, catatan, id).run();
  await catat(env, user.id, 'tagihan_lunas', v.nomor);
  return ke(`/bn/tagihan/${id}`, 'ok', 'Tagihan ditandai lunas.');
}
