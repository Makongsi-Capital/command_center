// Halaman publik MAW Group: beranda, halaman unit, formulir kontak. Tidak menampilkan data internal.
import { esc, nl2p, html, redirect, layoutPublik, pesanFlash, ikon } from '../lib/html.js';
import { JENIS_FORMULIR } from '../lib/config.js';

const IK = { NK: 'hammer', TJM: 'box', BN: 'truck', DAARP: 'ruler', ATI: 'users', AZT: 'home', HRF: 'coffee' };
// Logo unit (dilayani /logo/<k>.webp). Unit tanpa logo memakai ikon.
const LOGO_UNIT = { NK: ['natara', '#0F0F0F'], BN: ['bn', '#fff'], ATI: ['ati', '#fff'], DAARP: ['ruaka', '#fff'], TJM: ['tajama', '#161618'] };
const tandaUnit = (kode, uk = 22, tinggi = 44) => { const l = LOGO_UNIT[kode]; return l ? `<span class="lg" style="height:${tinggi}px;background:${l[1]};margin-bottom:16px"><img src="/logo/${l[0]}.webp" alt=""></span>` : `<span class="fi">${ikon(IK[kode] || 'layers', uk)}</span>`; };
const asal = (u) => { try { return u ? new URL(u).origin : ''; } catch { return ''; } };

async function dataUmum(env) {
  const { results: units } = await env.DB.prepare("SELECT * FROM units WHERE tampil_publik = 1 AND kode != 'GRUP' ORDER BY urutan").all();
  const { results: konten } = await env.DB.prepare('SELECT kunci, nilai FROM public_content').all();
  const k = Object.fromEntries(konten.map((r) => [r.kunci, r.nilai]));
  return { units, k };
}

const CSS = `<style>
.pring{position:relative;width:340px;height:340px}.pring svg{position:absolute;inset:0}
.pring .core{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:120px;height:120px;border-radius:50%;background:#F7F8F3;border:1px solid var(--sage2);display:grid;place-items:center;text-align:center;font:800 22px/1 Manrope,sans-serif;color:var(--ink);box-shadow:0 18px 40px -22px rgba(23,50,60,.55)}
.pring .core small{display:block;font:600 9px "DM Sans";letter-spacing:.3em;color:var(--muted);margin-top:6px}
.pring .lbl{position:absolute;transform:translate(-50%,-50%);background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 12px;font:700 10.5px "DM Sans";letter-spacing:.08em;color:#3D5158;white-space:nowrap;box-shadow:0 6px 16px -10px rgba(23,50,60,.45)}
.ucard .lg,.flow .lg{display:flex;width:max-content}
.ucard .row a{font-size:13px;font-weight:600;text-decoration:none}.ucard .eyebrow{margin-bottom:6px}
.flow{display:grid;gap:14px}.flow>div{background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px;position:relative}
.flow>div:not(:last-child)::after{content:"";position:absolute;right:-12px;top:50%;width:10px;height:1px;background:#B9C4BE}
.flow .fi{margin-bottom:14px}.flow b{display:block;font:700 15px Manrope,sans-serif;margin-bottom:4px}.flow span{font-size:13px;color:#5B6E73}
.flow small{display:block;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:8px;font-weight:600}
.vals{display:grid;grid-template-columns:1fr 1fr;gap:14px}.vals div{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px}.vals b{display:block;font:700 15px Manrope,sans-serif;margin:10px 0 4px}.vals p{font-size:13px;color:#5B6E73;margin:0}
.uhero .chip{background:rgba(255,255,255,.7)}
@media(max-width:900px){.flow{grid-template-columns:1fr 1fr!important}.flow>div::after{display:none}.pring{width:260px;height:260px}.vals{grid-template-columns:1fr}}
</style>`;

function ring(units, size = 340) {
  const n = units.length || 1, c = size / 2, R = c - 36;
  const garis = units.map((_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return `<line x1="${c}" y1="${c}" x2="${c + Math.cos(a) * (c - 4)}" y2="${c + Math.sin(a) * (c - 4)}" stroke="#C9D3C3"/>`; }).join('');
  const lbl = units.map((u, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return `<span class="lbl" style="left:${((c + Math.cos(a) * R) / size) * 100}%;top:${((c + Math.sin(a) * R) / size) * 100}%">${esc(u.nama.split(' ')[0].toUpperCase())}</span>`; }).join('');
  return `<div class="pring"><svg viewBox="0 0 ${size} ${size}" width="100%" height="100%"><circle cx="${c}" cy="${c}" r="${c - 4}" fill="none" stroke="#CBD5C5"/><circle cx="${c}" cy="${c}" r="${c * 0.62}" fill="none" stroke="#D3DBCD" stroke-dasharray="3 6"/>${garis}</svg>
    <div class="core"><img src="/logo/maw.webp" alt="MAW Group" style="width:82px;height:auto"></div>${lbl}</div>`;
}

const baris = (t, kolom = 2, maks = 12) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, maks)
  .map((l) => { const p = l.split('|').map((x) => x.trim()); return Array.from({ length: kolom }, (_, i) => p[i] || ''); });

export async function beranda(env) {
  const { units, k } = await dataUmum(env);
  const angka = baris(k.angka, 2, 4).filter(([a]) => a), unggul = baris(k.keunggulan, 2, 8);
  const IKF = ['shield', 'clock', 'swap', 'star', 'check', 'layers', 'users', 'chart'];
  const kartu = units.map((u) => `<div class="card ucard">${tandaUnit(u.kode)}<span class="eyebrow">${esc(u.jenis)}</span>
      <h3>${esc(u.nama)}</h3>${u.ringkasan ? `<p>${esc(u.ringkasan)}</p>` : ''}<div class="row" style="margin-top:16px">
      <a href="/${esc(u.slug)}">Selengkapnya ${ikon('arrow', 14)}</a></div></div>`).join('');
  const alur = units.map((u, i) => `<div><small>${String(i + 1).padStart(2, '0')} · ${esc(u.jenis)}</small>${tandaUnit(u.kode, 20, 38)}<b>${esc(u.nama)}</b>${u.ringkasan ? `<span>${esc(u.ringkasan)}</span>` : ''}</div>`).join('');
  const isi = `${CSS}
  <section class="hero2"><div class="wrap"><div class="panel"><div><span class="eyebrow dot">MAW Group${k.kontak_umum ? ' · ' + esc(k.kontak_umum.split(/[\n,]/)[0]) : ''}</span>
    <h1>Bergerak bersama.<br><span>Bertumbuh dalam satu arah.</span></h1>
    ${k.beranda_subjudul ? `<p class="lead">${esc(k.beranda_subjudul)}</p>` : ''}
    <div class="cta">${units.length ? `<a class="btn" href="#unit">Lihat unit bisnis ${ikon('arrow', 16)}</a>` : ''}<a class="btn sec" href="/kontak">Hubungi kami</a></div>
    <div class="stats">${units.length ? `<div><b>${units.length}</b><span>Unit bisnis</span></div>` : ''}${angka.map(([a, l]) => `<div><b>${esc(a)}</b><span>${esc(l)}</span></div>`).join('')}</div></div>
    <div class="visual">${units.length ? ring(units) : ''}</div></div></div></section>
  ${units.length ? `<section class="sec2" id="unit"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Unit bisnis</span><h2>Satu grup, keahlian yang saling melengkapi.</h2></div>
    <div class="feat">${kartu}</div></div></section>
  <section class="sec2 alt" id="ekosistem"><div class="wrap"><div class="sec-head"><span class="eyebrow dot">Ekosistem</span><h2>Bekerja dalam satu alur.</h2></div>
    <div class="flow" style="grid-template-columns:repeat(${Math.min(units.length, 5)},1fr)">${alur}</div></div></section>` : ''}
  ${k.tentang || unggul.length || k.visi ? `<section class="sec2" id="tentang"><div class="wrap ${unggul.length ? 'two' : ''}" style="gap:40px;align-items:start"><div class="sec-head" style="margin:0"><span class="eyebrow dot">Tentang</span><h2>MAW Group</h2>${nl2p(k.tentang || '')}${k.visi ? `<h3 style="margin-top:22px">Visi &amp; misi</h3>${nl2p(k.visi)}` : ''}</div>
    ${unggul.length ? `<div class="vals">${unggul.map(([t, d], i) => `<div><span class="fi">${ikon(IKF[i % 8], 20)}</span><b>${esc(t)}</b>${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div>` : ''}</div></section>` : ''}
  <section style="padding:0 0 84px"><div class="wrap"><div class="band"><div><span class="eyebrow dot">Mulai proyek</span><h2>Punya rencana membangun?</h2><p>Ceritakan kebutuhan Anda. Kami hubungkan dengan unit yang tepat.</p></div>
    <div class="row" style="justify-content:flex-end"><a class="btn" href="/kontak" style="background:#C9DE8A;border-color:#C9DE8A;color:#17323C">Hubungi kami ${ikon('arrow', 16)}</a></div></div></div></section>`;
  return html(layoutPublik({ judul: k.beranda_judul && k.beranda_judul !== 'MAW Group OS' ? k.beranda_judul : 'MAW Group — Bergerak bersama, bertumbuh dalam satu arah', isi, kontak: k.kontak_umum, deskripsi: k.beranda_subjudul }));
}

export async function halamanUnit(env, slug, url) {
  const { units, k } = await dataUmum(env);
  const u = units.find((x) => x.slug === slug);
  if (!u) return null;
  const layanan = u.layanan.split('\n').map((s) => s.trim()).filter(Boolean);
  const isi = `${CSS}
  <section class="hero2 uhero"><div class="wrap"><div class="panel" style="grid-template-columns:1.3fr .7fr"><div><span class="eyebrow dot">${esc(u.jenis)}</span>
    <h1>${esc(u.nama)}</h1><p class="lead">${esc(u.ringkasan)}</p>
    <div class="cta"><a class="btn" href="#kirim">Kirim permintaan ${ikon('arrow', 16)}</a></div>
    ${layanan.length ? `<div style="margin-top:26px">${layanan.slice(0, 8).map((s) => `<span class="chip">${ikon('check', 14)} ${esc(s)}</span>`).join('')}</div>` : ''}</div>
    <div class="visual" style="min-height:220px">${LOGO_UNIT[u.kode] ? `<span class="lg" style="height:110px;padding:18px 26px;border-radius:26px;background:${LOGO_UNIT[u.kode][1]};border:1px solid var(--sage2)"><img src="/logo/${LOGO_UNIT[u.kode][0]}.webp" alt="${esc(u.nama)}"></span>` : `<span class="fi" style="width:120px;height:120px;border-radius:32px;background:#fff;border:1px solid var(--sage2)">${ikon(IK[u.kode] || 'layers', 54)}</span>`}</div></div></div></section>
  <section class="sec2" id="kirim"><div class="wrap contact"><div><span class="eyebrow dot">Tentang ${esc(u.nama)}</span><div style="margin-top:14px;font-size:15px;color:#4E6268">${nl2p(u.deskripsi || u.ringkasan)}</div>
    ${u.kontak ? `<div class="cinfo" style="margin-top:20px"><div><span class="fi">${ikon('phone', 18)}</span><span>${esc(u.kontak)}</span></div></div>` : ''}
    <p style="margin-top:22px"><a href="/#unit">${ikon('back', 14)} Semua unit bisnis</a></p></div>
    <div class="card" style="padding:28px;border-radius:20px"><h3>Kirim permintaan ke ${esc(u.nama)}</h3><p class="small muted">Kami akan menghubungi Anda melalui nomor yang dicantumkan.</p>${pesanFlash(url)}${formulir(u.kode, units)}</div></div></section>`;
  return html(layoutPublik({ judul: `${u.nama} · MAW Group`, isi, kontak: k.kontak_umum, deskripsi: `${u.nama} — ${u.ringkasan}` }));
}

function formulir(unitKode, units) {
  const opsiJenis = (kode) => (JENIS_FORMULIR[kode] || []).map((j) => `<option>${esc(j)}</option>`).join('');
  const pilihUnit = unitKode
    ? `<input type="hidden" name="unit" value="${esc(unitKode)}">`
    : `<div class="f"><label for="unit">Unit tujuan</label><select id="unit" name="unit">
         <option value="GRUP">Umum / belum tahu</option>${units.map((u) => `<option value="${esc(u.kode)}">${esc(u.nama)}</option>`).join('')}</select></div>`;
  const jenis = unitKode
    ? `<div class="f"><label for="jenis">Keperluan</label><select id="jenis" name="jenis">${opsiJenis(unitKode)}</select></div>`
    : `<input type="hidden" name="jenis" value="">`;
  return `<form method="post" action="/kontak">
    ${pilihUnit}${jenis}
    <div class="two"><div class="f"><label for="nama">Nama</label><input id="nama" name="nama" required maxlength="120"></div>
    <div class="f"><label for="perusahaan">Perusahaan / instansi (opsional)</label><input id="perusahaan" name="perusahaan" maxlength="160"></div></div>
    <div class="two"><div class="f"><label for="no_hp">No. HP / WA</label><input id="no_hp" name="no_hp" required maxlength="30" inputmode="tel"></div>
    <div class="f"><label for="email">Email (opsional)</label><input id="email" name="email" type="email" maxlength="160"></div></div>
    <div class="f"><label for="isi">Pesan</label><textarea id="isi" name="isi" required maxlength="4000" placeholder="Ceritakan kebutuhan, lokasi, dan perkiraan waktu proyek."></textarea></div>
    <div class="hp"><label>Jangan diisi<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <button class="btn">${ikon('send', 16)} Kirim pesan</button></form>`;
}

export async function halamanKontak(env, url) {
  const { units, k } = await dataUmum(env);
  const isi = `${CSS}<section class="sec2" style="padding-top:56px"><div class="wrap contact"><div class="sec-head" style="margin:0"><span class="eyebrow dot">Kontak</span><h2>Mari bicarakan proyek Anda.</h2>
    <p>Pilih unit tujuan bila sudah tahu, atau pilih “Umum” dan kami yang menghubungkan Anda dengan unit yang tepat.</p>
    <div class="cinfo" style="margin-top:22px">${k.kontak_umum ? `<div><span class="fi">${ikon('phone', 18)}</span><span>${esc(k.kontak_umum)}</span></div>` : ''}<div><span class="fi">${ikon('pin', 18)}</span><span>Makassar, Sulawesi Selatan</span></div>
    <div><span class="fi">${ikon('clock', 18)}</span><span>Pesan dibalas pada hari kerja.</span></div></div></div>
    <div class="card" style="padding:28px;border-radius:20px">${pesanFlash(url)}${formulir(null, units)}</div></div></section>`;
  return html(layoutPublik({ judul: 'Kontak · MAW Group', isi, kontak: k.kontak_umum }));
}

export async function kirimKontak(env, request) {
  const f = await request.formData();
  const ambil = (n, max) => String(f.get(n) || '').trim().slice(0, max);
  const unit = ambil('unit', 10) || 'GRUP';
  const u = await env.DB.prepare('SELECT kode, slug, tampil_publik FROM units WHERE kode = ?').bind(unit).first();
  const balik = u && u.kode !== 'GRUP' && u.tampil_publik ? `/${u.slug}#kirim` : '/kontak';
  const ke = (jenis, pesan) => redirect(`${balik.replace('#kirim', '')}?${jenis}=${encodeURIComponent(pesan)}${balik.includes('#') ? '#kirim' : ''}`);
  if (ambil('website', 200)) return ke('ok', 'Terima kasih, pesan Anda sudah terkirim.'); // honeypot
  const nama = ambil('nama', 120), noHp = ambil('no_hp', 30), isi = ambil('isi', 4000);
  if (!u || !nama || !noHp || !isi) return ke('err', 'Nama, No. HP, dan pesan wajib diisi.');
  if (!/^[+\d][\d\s-]{6,}$/.test(noHp)) return ke('err', 'Nomor HP/WA tidak valid.');
  const daftar = JENIS_FORMULIR[u.kode] || ['Kontak umum'];
  const jenis = daftar.includes(ambil('jenis', 120)) ? ambil('jenis', 120) : daftar[0];
  await env.DB.prepare('INSERT INTO inquiries (jenis, unit_kode, nama, perusahaan, no_hp, email, isi) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(jenis, u.kode, nama, ambil('perusahaan', 160), noHp, ambil('email', 160), isi).run();
  return ke('ok', 'Terima kasih, pesan Anda sudah terkirim. Tim kami akan menghubungi Anda.');
}
