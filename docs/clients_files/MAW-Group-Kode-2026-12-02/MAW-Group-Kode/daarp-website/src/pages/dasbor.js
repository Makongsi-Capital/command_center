// Halaman depan publik & dashboard internal DAARP.
import { esc, html, pill, layoutPublik, CFG } from '../lib/html.js';
import { bacaProfil, halamanProfil } from '../lib/profil.js';
import { halaman } from './akun.js';
import { label } from '../lib/akses.js';
import { semua, satu, progres } from '../lib/data.js';
import { tanggalWita, waktu } from '../lib/util.js';

export async function beranda(env) {
  const v = await bacaProfil(env);
  const n = await satu(env, "SELECT COUNT(*) AS n FROM proyek WHERE status = 'Selesai'");
  const p = halamanProfil(v, { logo: CFG.logo, nama: 'Ruaka Studio', eyebrow: 'Ruaka Studio · Studio arsitektur', ikonUnit: 'ruler', ctaUtama: ['#kontak', 'Konsultasi desain'],
    statsBawaan: n.n ? [[String(n.n), 'Proyek desain selesai']] : [] });
  return html(layoutPublik({ judul: 'Ruaka Studio', isi: p.isi, nav: p.nav, kontak: p.kontakFooter, deskripsi: p.deskripsi, tentang: String(v.tentang || '').slice(0, 220) }));
}

export async function dashboard(env, user, url) {
  const hari = tanggalWita();
  const [aktif, telat, masuk, revisi, tunggu, review, terbaru] = await Promise.all([
    semua(env, "SELECT p.*, u.nama AS pic FROM proyek p LEFT JOIN users u ON u.id = p.pic_id WHERE p.status = 'Aktif' ORDER BY (p.target IS NULL), p.target LIMIT 12"),
    satu(env, "SELECT COUNT(*) AS n FROM proyek WHERE status = 'Aktif' AND target IS NOT NULL AND target < ?", hari),
    semua(env, "SELECT * FROM permintaan WHERE status = 'Masuk' ORDER BY id"),
    semua(env, "SELECT * FROM permintaan WHERE status = 'Revisi diminta' ORDER BY diubah"),
    satu(env, "SELECT COUNT(*) AS n FROM serah_terima WHERE status = 'Dikirim'"),
    satu(env, "SELECT COUNT(*) AS n FROM gambar g JOIN proyek p ON p.id = g.proyek_id WHERE g.status = 'Review' AND p.status = 'Aktif'"),
    semua(env, "SELECT s.*, p.kode FROM serah_terima s JOIN proyek p ON p.id = s.proyek_id ORDER BY s.id DESC LIMIT 6"),
  ]);
  const pg = await Promise.all(aktif.map((p) => progres(env, p.id)));
  const tugas = [];
  if (masuk.length) tugas.push(`<a href="/daarp/permintaan">${masuk.length} permintaan gambar baru</a> menunggu diterima`);
  if (revisi.length) tugas.push(`<a href="/daarp/permintaan?status=Revisi%20diminta">${revisi.length} permintaan revisi</a> dari unit`);
  if (review.n) tugas.push(`${review.n} gambar menunggu review / persetujuan`);
  if (telat.n) tugas.push(`<span style="color:var(--danger)">${telat.n} proyek melewati target</span>`);
  const isi = `${tugas.length ? `<div class="card" style="margin-bottom:14px;border-left:4px solid var(--accent-2)"><b>Perlu tindakan</b><ul style="margin:6px 0 0">${tugas.map((x) => `<li>${x}</li>`).join('')}</ul></div>` : ''}
  <div class="kpis"><div class="kpi"><span>Proyek aktif</span><b>${aktif.length}</b><span>${telat.n} lewat target</span></div><div class="kpi"><span>Permintaan baru</span><b>${masuk.length}</b><span>dari Natara & TAJAMA</span></div>
  <div class="kpi"><span>Menunggu tanggapan unit</span><b>${tunggu.n}</b><span>serah terima terkirim</span></div><div class="kpi"><span>Gambar direview</span><b>${review.n}</b><span>belum disetujui</span></div></div>
  <div class="two"><div class="card"><h3>Proyek aktif</h3><table>${aktif.map((p, i) => `<tr><td><a href="/daarp/proyek/${p.id}">${esc(p.nama)}</a><div class="small muted">${esc(p.kode)} · ${esc(label[p.sumber] || p.sumber)} · ${esc(p.pic || '-')}</div></td>
    <td class="small">${esc(pg[i].tahap)}<div class="bar" style="margin-top:4px"><i style="width:${pg[i].persen}%"></i></div></td><td class="small"${p.target && p.target < hari ? ' style="color:var(--danger)"' : ''}>${esc(p.target || '-')}</td></tr>`).join('') || '<tr><td class="muted small">Tidak ada.</td></tr>'}</table></div>
  <div class="card"><h3>Serah terima terbaru</h3><table>${terbaru.map((s) => `<tr><td><a href="/daarp/serah-terima/${s.id}">${esc(s.nomor)}</a><div class="small muted">${esc(s.kode)} · ${esc(label[s.unit_kode] || 'Klien lain')} · ${waktu(s.dikirim || s.dibuat, false)}</div></td><td>${pill(s.status)}</td></tr>`).join('') || '<tr><td class="muted small">Belum ada.</td></tr>'}</table></div></div>`;
  return halaman(user, 'Dashboard Ruaka Studio', isi, url, '/daarp');
}
