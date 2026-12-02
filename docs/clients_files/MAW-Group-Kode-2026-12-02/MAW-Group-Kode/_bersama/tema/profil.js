// Profil perusahaan (company profile) untuk halaman publik unit — diisi & diubah di website unit sendiri.
// Disimpan di tabel `pengaturan` (kunci/nilai). Bagian yang kosong tidak ditampilkan di halaman publik.
// File ini identik di Bangun Nusa, ATI, dan DAARP (src/lib/profil.js).
import { esc, ikon } from './tema.js';

// [kunci, label, jenis, petunjuk, contoh]
export const FIELD = [
  ['profil_judul', 'Judul utama (hero)', 'teks2', 'Dua baris: baris pertama tebal, baris kedua berwarna lebih lembut.', 'Material tepat,\nproyek berjalan lancar.'],
  ['tentang', 'Tentang kami', 'area', 'Paragraf pembuka di bawah judul. Kosongkan baris untuk paragraf baru.', ''],
  ['profil_angka', 'Angka unggulan', 'daftar', 'Satu per baris: angka | keterangan (maks. 4).', '120+ | Proyek selesai\n15 | Tahun pengalaman'],
  ['profil_layanan', 'Layanan', 'daftar', 'Satu per baris: nama layanan | penjelasan singkat.', 'Desain arsitektur | Konsep hingga pengembangan desain.'],
  ['profil_keunggulan', 'Keunggulan / kenapa memilih kami', 'daftar', 'Satu per baris: judul | penjelasan.', 'Tepat waktu | Progres dipantau mingguan.'],
  ['profil_proses', 'Cara kerja / alur', 'daftar', 'Satu per baris, berurutan: langkah | penjelasan.', 'Konsultasi | Kami pelajari kebutuhan Anda.'],
  ['profil_portofolio', 'Portofolio / proyek', 'daftar', 'Satu per baris: nama proyek | lokasi & tahun | keterangan.', 'Rumah Tinggal Panakkukang | Makassar, 2026 | Desain & DED 2 lantai.'],
  ['profil_visi', 'Visi & misi', 'area', 'Opsional. Ditampilkan di bagian Tentang.', ''],
  ['alamat', 'Alamat', 'teks', '', ''],
  ['telepon', 'Telepon', 'teks', '', ''],
  ['whatsapp', 'WhatsApp', 'teks', 'Nomor dengan kode negara, contoh 6281234567890.', ''],
  ['email', 'Email', 'teks', '', ''],
  ['jam_buka', 'Jam operasional', 'teks', 'Contoh: Senin–Sabtu 08.00–17.00 WITA.', ''],
];
const MAKS = { teks: 200, teks2: 160, area: 3000, daftar: 4000 };
export const KUNCI_PROFIL = FIELD.map(([k]) => k);

export const baris = (s, kolom = 2, maks = 24) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, maks)
  .map((l) => { const p = l.split('|').map((x) => x.trim()); return Array.from({ length: kolom }, (_, i) => p[i] || ''); });

export async function bacaProfil(env) {
  const { results } = await env.DB.prepare('SELECT kunci, nilai FROM pengaturan').all();
  return Object.fromEntries(results.map((r) => [r.kunci, r.nilai]));
}

// Formulir editor (halaman internal).
export function formProfil(v, aksi, urlPublik = '/') {
  const isian = FIELD.map(([k, l, t, h, c]) => {
    const val = esc(v[k] || '');
    const inp = t === 'teks' ? `<input name="${k}" value="${val}" maxlength="${MAKS.teks}">`
      : `<textarea name="${k}" maxlength="${MAKS[t]}" style="min-height:${t === 'teks2' ? 70 : t === 'daftar' ? 120 : 110}px" placeholder="${esc(c)}">${val}</textarea>`;
    return `<div class="f"><label>${esc(l)}</label>${inp}${h ? `<div class="mini muted" style="margin-top:4px">${esc(h)}</div>` : ''}</div>`;
  });
  const grup = (judul, ket, list) => `<div class="card" style="margin-bottom:16px"><h3>${judul}</h3><p class="small muted">${ket}</p>${list.join('')}</div>`;
  return `<form method="post" action="${aksi}">
    <div class="alert ok" style="display:flex;gap:10px;align-items:center">${ikon('home', 16)}<span>Isi profil ini tampil di <a href="${urlPublik}" target="_blank" rel="noopener">halaman publik</a>. Bagian yang dikosongkan tidak ditampilkan.</span></div>
    ${grup('Pembuka', 'Bagian paling atas halaman publik.', isian.slice(0, 3))}
    ${grup('Isi profil', 'Gunakan tanda <b>|</b> untuk memisahkan judul dan penjelasan.', isian.slice(3, 8))}
    ${grup('Kontak', 'Ditampilkan di bagian kontak dan kaki halaman.', isian.slice(8))}
    <div class="row"><button class="btn">${ikon('check', 16)} Simpan profil</button><a class="btn sec" href="${urlPublik}" target="_blank" rel="noopener">Lihat halaman publik ${ikon('arrow', 14)}</a></div></form>`;
}

export async function simpanProfil(env, f) {
  const nilai = (k, t) => String(f.get(k) ?? '').replace(/\r/g, '').trim().slice(0, MAKS[t]);
  await env.DB.batch(FIELD.map(([k, , t]) => env.DB.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai').bind(k, nilai(k, t))));
}

const para = (s) => String(s || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const waNo = (v) => String(v.whatsapp || '').replace(/[^\d]/g, '');

// Bagian-bagian halaman publik. opsi: { nama, eyebrow, ikonUnit, ctaUtama:[href,label], statsBawaan:[[angka,label]], visualBawaan, sisip:{setelahHero, setelahLayanan} }
export function halamanProfil(v, o) {
  const [b1, b2] = String(v.profil_judul || '').split('\n').map((s) => s.trim());
  const judul = b1 ? `${esc(b1)}${b2 ? `<br><span>${esc(b2)}</span>` : ''}` : esc(o.nama);
  const angka = baris(v.profil_angka, 2, 4).filter(([a]) => a);
  const stats = angka.length ? angka : (o.statsBawaan || []);
  const layanan = baris(v.profil_layanan, 2), unggul = baris(v.profil_keunggulan, 2), proses = baris(v.profil_proses, 2, 8), porto = baris(v.profil_portofolio, 3, 12);
  const wa = waNo(v);
  const kontak = [[v.alamat, 'pin'], [v.telepon, 'phone'], [v.email, 'send'], [v.jam_buka, 'clock']].filter(([x]) => x);
  const IKON_FITUR = ['layers', 'shield', 'star', 'check', 'clock', 'users', 'box', 'chart'];
  const visual = unggul.length
    ? `<div style="display:grid;gap:10px;width:100%;max-width:360px">${unggul.slice(0, 4).map(([t, d], i) => `<div class="card" style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px"><span class="fi" style="margin:0;width:36px;height:36px">${ikon(IKON_FITUR[i % 8], 18)}</span><div><b style="font-size:13.5px">${esc(t)}</b>${d ? `<div class="mini muted">${esc(d)}</div>` : ''}</div></div>`).join('')}</div>`
    : (o.visualBawaan || (o.logo ? `<span class="lg" style="height:${o.logo.kata ? 120 : 110}px;padding:20px 28px;border-radius:28px;background:${o.logo.latar || '#fff'};border:1px solid var(--sage2)"><img src="/logo/${o.logo.k}.webp" alt="${esc(o.nama || '')}"></span>` : `<span class="fi" style="width:128px;height:128px;border-radius:34px;background:#fff;border:1px solid var(--sage2)">${ikon(o.ikonUnit || 'layers', 56)}</span>`));
  const cta = [];
  if (o.ctaUtama) cta.push(`<a class="btn" href="${o.ctaUtama[0]}">${esc(o.ctaUtama[1])} ${ikon('arrow', 16)}</a>`);
  if (wa) cta.push(`<a class="btn ${cta.length ? 'sec' : ''}" href="https://wa.me/${wa}" rel="noopener">${ikon('phone', 16)} WhatsApp</a>`);
  const bagian = [];
  bagian.push(`<section class="hero2"><div class="wrap"><div class="panel"><div><span class="eyebrow dot">${esc(o.eyebrow)}</span><h1>${judul}</h1>
    ${v.tentang ? `<div class="lead">${para(v.tentang)}</div>` : ''}<div class="cta">${cta.join('')}<a class="btn sec" href="#kontak">Kontak</a></div>
    ${stats.length ? `<div class="stats">${stats.map(([a, l]) => `<div><b>${esc(a)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}</div>
    <div class="visual">${visual}</div></div></div></section>`);
  if (o.sisip?.setelahHero) bagian.push(o.sisip.setelahHero);
  if (layanan.length) bagian.push(`<section class="sec2" id="layanan"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Layanan</span><h2>Apa yang kami kerjakan</h2></div>
    <div class="feat">${layanan.map(([t, d], i) => `<div class="card"><span class="fi">${ikon(IKON_FITUR[i % 8], 20)}</span><h3>${esc(t)}</h3>${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div></div></section>`);
  if (o.sisip?.setelahLayanan) bagian.push(o.sisip.setelahLayanan);
  if (unggul.length > 4) bagian.push(`<section class="sec2 alt"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Keunggulan</span><h2>Kenapa memilih kami</h2></div>
    <div class="feat">${unggul.map(([t, d], i) => `<div class="card"><span class="fi">${ikon(IKON_FITUR[i % 8], 20)}</span><h3>${esc(t)}</h3>${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div></div></section>`);
  if (proses.length) bagian.push(`<section class="sec2 alt" id="proses"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Cara kerja</span><h2>Langkah demi langkah</h2></div>
    <div class="steps">${proses.map(([t, d]) => `<div><h4>${esc(t)}</h4>${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div></div></section>`);
  if (porto.length) bagian.push(`<section class="sec2" id="portofolio"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Portofolio</span><h2>Proyek yang pernah kami tangani</h2></div>
    <div class="feat">${porto.map(([t, l, d]) => `<div class="card"><span class="eyebrow">${esc(l)}</span><h3 style="margin-top:6px">${esc(t)}</h3>${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div></div></section>`);
  if (v.profil_visi) bagian.push(`<section class="sec2 alt" id="tentang"><div class="wrap" style="max-width:820px"><div class="sec-head"><span class="eyebrow dot">Visi &amp; misi</span><h2>Arah kami</h2></div><div style="font-size:16px;color:#4E6268">${para(v.profil_visi)}</div></div></section>`);
  bagian.push(`<section class="sec2" id="kontak"><div class="wrap"><div class="band"><div><span class="eyebrow dot">Kontak</span><h2>Hubungi ${esc(o.nama)}</h2>
    ${kontak.length ? `<div class="cinfo" style="margin-top:16px">${kontak.map(([x, i]) => `<div><span class="fi" style="background:rgba(255,255,255,.08);color:#fff">${ikon(i, 18)}</span><span>${esc(x)}</span></div>`).join('')}</div>` : '<p>Informasi kontak segera tersedia.</p>'}</div>
    <div class="row" style="justify-content:flex-end">${wa ? `<a class="btn" href="https://wa.me/${wa}" rel="noopener" style="background:#C9DE8A;border-color:#C9DE8A;color:#17323C">Chat WhatsApp ${ikon('arrow', 16)}</a>` : ''}<a class="btn sec" href="/login">Masuk staf</a></div></div></div></section>`);
  const nav = [layanan.length && ['/#layanan', 'Layanan'], porto.length && ['/#portofolio', 'Portofolio'], proses.length && ['/#proses', 'Cara kerja'], ['/#kontak', 'Kontak']].filter(Boolean);
  const kontakFooter = [v.alamat, v.telepon && `Telp. ${v.telepon}`, v.email, v.jam_buka].filter(Boolean).map(esc);
  return { isi: bagian.join('\n'), nav, kontakFooter, deskripsi: String(v.tentang || '').split('\n')[0].slice(0, 200) };
}
