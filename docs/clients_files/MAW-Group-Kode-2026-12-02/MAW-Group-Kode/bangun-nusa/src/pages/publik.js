// Halaman publik Bangun Nusa: profil perusahaan (diisi di menu Profil perusahaan) + katalog material dari data toko.
import { esc, html, layoutPublik, CFG } from '../lib/html.js';
import { bacaProfil, halamanProfil } from '../lib/profil.js';
import { rupiah } from '../lib/util.js';

export async function beranda(env, url) {
  const v = await bacaProfil(env);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
  const kat = (url.searchParams.get('kategori') || '').trim().slice(0, 60);
  const { results: kats } = await env.DB.prepare('SELECT kategori, COUNT(*) AS n FROM materials WHERE aktif = 1 AND tampil_publik = 1 GROUP BY kategori ORDER BY kategori').all();
  const totalItem = kats.reduce((s, k) => s + k.n, 0);
  let katalog = '';
  if (totalItem) {
    const arg = [];
    let where = 'aktif = 1 AND tampil_publik = 1';
    if (q) { where += ' AND (nama LIKE ? OR kode LIKE ?)'; arg.push(`%${q}%`, `%${q}%`); }
    if (kat) { where += ' AND kategori = ?'; arg.push(kat); }
    const { results } = await env.DB.prepare(`SELECT kode, nama, kategori, satuan, harga_jual, stok FROM materials WHERE ${where} ORDER BY kategori, nama LIMIT 400`).bind(...arg).all();
    const aktifChip = ' style="border-color:var(--accent);color:var(--accent)"';
    katalog = `<section class="sec2" id="katalog"><div class="wrap"><div class="row" style="align-items:flex-end;margin-bottom:22px"><div class="sec-head" style="margin:0"><span class="eyebrow dot">Katalog</span><h2>Katalog &amp; harga</h2><p>Harga per satuan, diperbarui oleh tim toko.</p></div><span class="sp"></span>
      <form class="row" method="get" action="/#katalog"><input name="q" value="${esc(q)}" placeholder="Cari material…" style="width:220px">
      <select name="kategori" style="width:190px"><option value="">Semua kategori</option>${kats.map((k) => `<option ${k.kategori === kat ? 'selected' : ''}>${esc(k.kategori)}</option>`).join('')}</select><button class="btn sec">Cari</button></form></div>
      ${kats.length > 1 ? `<div style="margin-bottom:14px"><a class="chip" href="/#katalog"${!kat ? aktifChip : ''}>Semua</a>${kats.map((k) => `<a class="chip" href="/?kategori=${encodeURIComponent(k.kategori)}#katalog"${k.kategori === kat ? aktifChip : ''}>${esc(k.kategori)} <span class="muted">${k.n}</span></a>`).join('')}</div>` : ''}
      ${results.length ? `<div class="tablewrap"><table><tr><th>Material</th><th>Kategori</th><th>Satuan</th><th style="text-align:right">Harga</th><th>Ketersediaan</th></tr>${results.map((m) =>
        `<tr><td><b>${esc(m.nama)}</b><div class="mini muted">${esc(m.kode)}</div></td><td>${esc(m.kategori)}</td><td>${esc(m.satuan)}</td><td style="text-align:right;font-weight:600;white-space:nowrap">${rupiah(m.harga_jual)}</td>
         <td>${m.stok > 0 ? '<span class="pill aktif">Tersedia</span>' : '<span class="pill belum">Inden</span>'}</td></tr>`).join('')}</table></div>` : '<div class="card empty">Material tidak ditemukan. Coba kata kunci lain atau hubungi kami.</div>'}
      <p class="small muted">Harga dapat berubah sewaktu-waktu.</p></div></section>`;
  }
  const p = halamanProfil(v, { logo: CFG.logo, nama: 'Bangun Nusa', eyebrow: 'Bangun Nusa · Toko material bangunan', ikonUnit: 'truck', ctaUtama: totalItem ? ['#katalog', 'Lihat katalog & harga'] : null,
    statsBawaan: totalItem ? [[String(totalItem), 'Item material'], [String(kats.length), 'Kategori']] : [], sisip: { setelahHero: katalog } });
  const nav = totalItem ? [['/#katalog', 'Katalog'], ...p.nav] : p.nav;
  return html(layoutPublik({ judul: 'Bangun Nusa — Toko Material Bangunan', isi: p.isi, nav, kontak: p.kontakFooter, deskripsi: p.deskripsi, tentang: String(v.tentang || '').slice(0, 220) }));
}
