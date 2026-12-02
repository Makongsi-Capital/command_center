// Portal internal: login, setup admin pertama, beranda portal, pesan masuk, akun.
import { esc, html, redirect, layoutInternal, layoutMasuk, pesanFlash, ikon } from '../lib/html.js';
import { hashPassword, cekPassword, syaratPassword, buatSesi, cookieHapus, hapusSesi, unitDiakses, terlaluBanyakGagal, catat, sudahAktif, hashBelumAktif } from '../lib/auth.js';
import { cekLoginUnit } from '../lib/login-unit.js';
import { ROLES, INDUK } from '../lib/config.js';
import { STATUS_PESAN } from '../lib/config.js';
const LOGO_UNIT = { NK: ['natara', '#0F0F0F'], BN: ['bn', '#fff'], ATI: ['ati', '#fff'], DAARP: ['ruaka', '#fff'], TJM: ['tajama', '#161618'] };
import { buatTiket, kunciUnit, unitWebsite } from '../lib/sso.js';

const halamanPolos = (judul, isi) => html(layoutMasuk(judul, isi));

async function adaUser(env) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  return r.n > 0;
}

export async function formLogin(env, url) {
  if (!(await adaUser(env))) return redirect('/setup');
  const err = url.searchParams.get('err');
  return halamanPolos('Masuk', `<span class="eyebrow dot">Akun internal</span><h1>Masuk ke MAW Group OS</h1><p>Gunakan username &amp; password yang sama dengan website unit Anda (KENDALI, TAJAMA, Bangun Nusa, ATI, Ruaka Studio).</p>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/login"><label for="u">Username</label><input id="u" name="username" required autocomplete="username" autofocus>
    <label for="p">Password</label><input id="p" name="password" type="password" required autocomplete="current-password">
    <button class="btn">Masuk</button></form><p class="note">Khusus karyawan dan direksi MAW Group. <a href="/">Kembali ke beranda</a></p>`);
}

export async function prosesLogin(env, request) {
  const f = await request.formData();
  const username = String(f.get('username') || '').trim().slice(0, 60);
  const password = String(f.get('password') || '');
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const gagal = (pesan) => redirect(`/login?err=${encodeURIComponent(pesan)}`);
  const masukkan = async (id) => {
    try { return redirect('/portal', { 'Set-Cookie': await buatSesi(env, id) }); }
    catch (e) {
      console.error('buat sesi gagal', e?.message);
      const batas = /limit|exceeded/i.test(String(e?.message));
      return gagal(batas ? 'Password benar, tetapi sistem sedang mencapai batas harian penyimpanan Cloudflare. Coba lagi setelah pukul 08.00 WITA.' : 'Sesi tidak dapat dibuat. Coba lagi beberapa saat lagi.');
    }
  };
  if (!username || !password) return gagal('Isi username dan password.');
  if (await terlaluBanyakGagal(env, username)) return gagal('Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.');
  const u = await env.DB.prepare("SELECT id, password_hash, status FROM users WHERE username = ?").bind(username).first();
  if (u && u.status !== 'aktif') { await catat(env, null, 'login_gagal', username.toLowerCase(), ip); return gagal('Username atau password salah.'); }
  // 1) Password MAW Group OS sendiri (mis. Super Admin)
  if (u && sudahAktif(u.password_hash) && (await cekPassword(password, u.password_hash))) {
    await catat(env, u.id, 'login', '', ip);
    return masukkan(u.id);
  }
  // 2) Password website unit (mis. KENDALI). Akun yang sudah ada: cek ke unit tempat ia punya akses.
  //    Username baru: cek ke unit yang tersambung, lalu akun MAW Group OS dibuat otomatis dengan akses ke unit itu.
  // Unit yang menumpang di website unit lain (HERFEE di TAJAMA) tidak dicek terpisah — aksesnya ikut jawaban unit pemilik (unitLain).
  const { results: semuaRaw } = await env.DB.prepare("SELECT kode, app_url FROM units WHERE kode != 'GRUP' AND app_url != '' ORDER BY urutan").all();
  const semua = semuaRaw.filter((x) => !INDUK[x.kode]);
  // Akun yang sudah ada: unit miliknya dicek lebih dulu, lalu unit tersambung lainnya — orang yang sama bisa punya
  // akun di beberapa unit (mis. Site Manager di KENDALI & Kepala ATI di website ATI) dengan password berbeda.
  let unitCek = semua, punya = new Set();
  if (u) {
    const { results: r } = await env.DB.prepare("SELECT DISTINCT unit_kode FROM user_roles WHERE user_id = ?").bind(u.id).all();
    punya = new Set(r.map((x) => x.unit_kode));
    unitCek = [...semua.filter((x) => punya.has(x.kode)), ...semua.filter((x) => !punya.has(x.kode))];
  }
  let adaJawabanSalah = false, adaGangguan = false;
  for (const unit of unitCek) {
    const h = await cekLoginUnit(env, unit, username, password);
    if (h.status === 429) return gagal('Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.');
    if (!h.ok) { if (h.status === 401) adaJawabanSalah = true; else adaGangguan = true; continue; }
    let id = u?.id;
    if (!id) {
      const role = ROLES[unit.kode]?.includes(h.jabatan) ? h.jabatan : 'Karyawan';
      const uname = String(h.username || username).trim();
      try {
        await env.DB.prepare('INSERT OR IGNORE INTO users (username, password_hash, nama) VALUES (?, ?, ?)').bind(uname, hashBelumAktif(), String(h.nama || uname).slice(0, 120)).run();
      } catch (e) {
        console.error('akun otomatis gagal', e?.message);
        return gagal('Password benar, tetapi akun MAW Group OS belum bisa dibuat karena sistem sedang mencapai batas harian Cloudflare. Coba lagi setelah pukul 08.00 WITA.');
      }
      const baru = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(uname).first();
      id = baru?.id;
      if (!id) { console.error('akun otomatis gagal', uname); return gagal('Akun tidak dapat dibuat. Hubungi Super Admin.'); }
      try { await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, unit.kode, role).run(); }
      catch (e) { console.error('role otomatis gagal', e?.message); }
      await catat(env, id, 'akun_otomatis', `${unit.kode}:${uname}`, ip);
    }
    if (u && !punya.has(unit.kode) && !punya.has('GRUP')) {
      const role = ROLES[unit.kode]?.includes(h.jabatan) ? h.jabatan : 'Karyawan';
      try { await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, unit.kode, role).run(); }
      catch (e) { console.error('role otomatis gagal', e?.message); }
      await catat(env, id, 'akses_otomatis', `${unit.kode}:${role}`, ip);
    }
    // Akses tambahan dari website unit (mis. Tim HERFEE di TAJAMA → unit HRF). Hanya unit yang memang menumpang di website ini.
    if (!punya.has('GRUP')) for (const x of h.unitLain || []) {
      if (INDUK[x.kode]?.unit !== unit.kode || punya.has(x.kode)) continue;
      const role = ROLES[x.kode]?.includes(x.jabatan) ? x.jabatan : 'Karyawan';
      try { await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, x.kode, role).run(); await catat(env, id, 'akses_otomatis', `${x.kode}:${role}`, ip); }
      catch (e) { console.error('role otomatis gagal', e?.message); }
    }
    await catat(env, id, 'login', `via ${unit.kode}`, ip);
    return masukkan(id);
  }
  await catat(env, null, 'login_gagal', username.toLowerCase(), ip);
  // Bila tidak ada unit yang menjawab "salah" tapi ada yang galat/tidak terhubung, jangan salahkan password.
  if (!adaJawabanSalah && adaGangguan) return gagal('Website unit sedang bermasalah sehingga password belum bisa diperiksa. Coba lagi beberapa saat lagi.');
  return gagal('Username atau password salah.');
}

export async function logout(env, request) {
  await hapusSesi(env, request);
  return redirect('/login', { 'Set-Cookie': cookieHapus() });
}

// Setup hanya aktif bila belum ada user sama sekali
export async function formSetup(env, url) {
  if (await adaUser(env)) return null;
  const err = url.searchParams.get('err');
  return halamanPolos('Setup', `<span class="eyebrow dot">Setup awal</span><h1>Buat Super Admin</h1><p>Halaman ini otomatis tertutup setelah akun pertama dibuat.</p>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/setup"><label for="n">Nama</label><input id="n" name="nama" required>
    <label for="u">Username</label><input id="u" name="username" required pattern="[A-Za-z0-9._-]{3,40}">
    <label for="p">Password (min. 8 karakter)</label><input id="p" name="password" type="password" required minlength="8">
    <label for="k">Kode setup</label><input id="k" name="kode" required>
    <button class="btn">Buat Super Admin</button></form>`);
}

export async function prosesSetup(env, request) {
  if (await adaUser(env)) return null;
  const f = await request.formData();
  const nama = String(f.get('nama') || '').trim().slice(0, 120);
  const username = String(f.get('username') || '').trim();
  const password = String(f.get('password') || '');
  const gagal = (p) => redirect(`/setup?err=${encodeURIComponent(p)}`);
  if (!env.SETUP_KODE || String(f.get('kode') || '') !== env.SETUP_KODE) return gagal('Kode setup salah. Kode diatur sebagai secret SETUP_KODE di Cloudflare.');
  if (!nama || !/^[A-Za-z0-9._-]{3,40}$/.test(username)) return gagal('Nama wajib diisi; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  const salah = syaratPassword(password);
  if (salah) return gagal(salah);
  const r = await env.DB.prepare('INSERT INTO users (username, password_hash, nama) VALUES (?, ?, ?)').bind(username, await hashPassword(password), nama).run();
  const id = r.meta.last_row_id;
  await env.DB.prepare("INSERT INTO user_roles (user_id, unit_kode, role) VALUES (?, 'GRUP', 'Super Admin')").bind(id).run();
  await catat(env, id, 'setup_super_admin', username);
  return redirect('/portal', { 'Set-Cookie': await buatSesi(env, id) });
}

export async function berandaPortal(env, user, url) {
  const akses = unitDiakses(user);
  const { results: units } = await env.DB.prepare("SELECT * FROM units WHERE kode != 'GRUP' ORDER BY urutan").all();
  const boleh = units.filter((u) => akses === 'SEMUA' || akses.includes(u.kode));
  // Semua akun selalu melihat halaman portal MAW Group OS dulu, lalu memilih website unitnya sendiri.
  const { results: hit } = await env.DB.prepare("SELECT unit_kode, COUNT(*) AS n FROM inquiries WHERE status = 'baru' GROUP BY unit_kode").all();
  const baru = Object.fromEntries(hit.map((h) => [h.unit_kode, h.n]));
  const rolesDi = (kode) => user.roles.filter((r) => r.unit_kode === kode).map((r) => r.role).join(', ');
  const IK = { NK: 'hammer', TJM: 'box', BN: 'truck', DAARP: 'ruler', ATI: 'users', AZT: 'home', HRF: 'coffee' };
  const kartu = boleh.map((u) => `<div class="card unitc"><div class="row" style="gap:12px;align-items:flex-start">${LOGO_UNIT[u.kode] ? `<span class="lg" style="height:40px;background:${LOGO_UNIT[u.kode][1]}"><img src="/logo/${LOGO_UNIT[u.kode][0]}.webp" alt=""></span>` : `<span class="fi">${ikon(IK[u.kode] || 'layers', 20)}</span>`}
      <div style="flex:1;min-width:0"><span class="eyebrow">${esc(u.jenis)}</span><h3 style="margin:4px 0 2px">${esc(u.nama)}</h3><p class="small muted" style="margin:0">${esc(rolesDi(u.kode) || (user.superAdmin ? 'Super Admin' : 'Direksi'))}</p></div></div>
      <div class="row" style="margin-top:16px">${u.app_url ? `<a class="btn sm" href="/masuk/${esc(u.kode)}">Buka website ${ikon('arrow', 14)}</a>` : '<span class="small muted">Website unit belum tersambung</span>'}
      <a class="btn sm sec" href="/portal/pesan?unit=${esc(u.kode)}">${ikon('inbox', 14)} Pesan${baru[u.kode] ? ` <b>${baru[u.kode]}</b>` : ''}</a></div></div>`).join('');
  const kosong = '<div class="card empty">Akun Anda belum punya role di unit mana pun. Hubungi Super Admin.</div>';
  const grupBaru = baru.GRUP && akses === 'SEMUA' ? `<div class="alert ok"><a href="/portal/pesan?unit=GRUP">${baru.GRUP} pesan umum baru</a></div>` : '';
  const jam = new Date(Date.now() + 8 * 3600e3).getUTCHours();
  const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  return html(layoutInternal({ judul: 'Beranda', user, aktif: 'cc', isi: `<style>.unitc .fi{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--accent-soft);color:var(--accent);flex:none}.unitc{transition:box-shadow .2s}.unitc:hover{box-shadow:0 12px 28px -20px rgba(23,50,60,.4)}</style>
    <span class="eyebrow">Workspace · ${esc(new Date(Date.now() + 8 * 3600e3).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))}</span>
    <h1 style="margin:6px 0 4px">${salam}, ${esc(String(user.nama).split(' ')[0])}</h1><p class="muted" style="margin:0 0 22px">Pilih website unit tempat Anda bekerja. Satu akun untuk semua unit.</p>
    ${grupBaru}<div class="grid">${boleh.length ? kartu : kosong}</div>` }));
}

export async function pesanMasuk(env, user, url) {
  const akses = unitDiakses(user);
  const unit = url.searchParams.get('unit') || '';
  const status = url.searchParams.get('status') || '';
  const syarat = [], arg = [];
  if (akses !== 'SEMUA') {
    if (!akses.length) return html(layoutInternal({ judul: 'Pesan masuk', user, aktif: 'pesan', isi: '<div class="card">Belum ada unit yang bisa Anda akses.</div>' }));
    syarat.push(`i.unit_kode IN (${akses.map(() => '?').join(',')})`); arg.push(...akses);
  }
  if (unit) { syarat.push('i.unit_kode = ?'); arg.push(unit); }
  if (STATUS_PESAN.includes(status)) { syarat.push('i.status = ?'); arg.push(status); }
  const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';
  const { results } = await env.DB.prepare(
    `SELECT i.*, u.nama AS unit_nama, h.nama AS penangan FROM inquiries i JOIN units u ON u.kode = i.unit_kode
     LEFT JOIN users h ON h.id = i.ditangani_oleh ${where} ORDER BY i.dibuat DESC LIMIT 200`).bind(...arg).all();
  const opsi = STATUS_PESAN.map((s) => `<option ${s === status ? 'selected' : ''}>${s}</option>`).join('');
  const baris = results.map((r) => `<tr><td class="small">${esc(r.dibuat)}<br><span class="pill ${esc(r.status)}">${esc(r.status)}</span></td>
    <td><b>${esc(r.nama)}</b>${r.perusahaan ? `<br><span class="small">${esc(r.perusahaan)}</span>` : ''}<br><span class="small">${esc(r.no_hp)} ${esc(r.email)}</span></td>
    <td><span class="small muted">${esc(r.unit_nama)} · ${esc(r.jenis)}</span><br>${esc(r.isi).replace(/\n/g, '<br>')}
      ${r.catatan ? `<p class="small muted">Catatan: ${esc(r.catatan)}${r.penangan ? ` — ${esc(r.penangan)}` : ''}</p>` : ''}</td>
    <td><form method="post" action="/portal/pesan/${r.id}"><select name="status">${STATUS_PESAN.map((s) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <input name="catatan" placeholder="Catatan" value="${esc(r.catatan)}" style="margin-top:6px"><button class="btn sm" style="margin-top:6px">Simpan</button></form></td></tr>`).join('');
  const isi = `<h2>Pesan masuk</h2><form class="row" method="get" style="margin-bottom:12px">
      <input type="hidden" name="unit" value="${esc(unit)}"><select name="status" style="width:auto"><option value="">Semua status</option>${opsi}</select>
      <button class="btn sm sec">Saring</button>${unit ? `<a class="small" href="/portal/pesan">Semua unit</a>` : ''}</form>
    <table><tr><th>Masuk</th><th>Pengirim</th><th>Isi</th><th style="width:200px">Tindak lanjut</th></tr>${baris || '<tr><td colspan="4" class="muted">Belum ada pesan.</td></tr>'}</table>`;
  return html(layoutInternal({ judul: 'Pesan masuk', user, isi, aktif: 'pesan' }));
}

export async function ubahPesan(env, user, id, request) {
  const r = await env.DB.prepare('SELECT unit_kode FROM inquiries WHERE id = ?').bind(id).first();
  const akses = unitDiakses(user);
  if (!r || (akses !== 'SEMUA' && !akses.includes(r.unit_kode))) return null;
  const f = await request.formData();
  const status = STATUS_PESAN.includes(f.get('status')) ? f.get('status') : 'baru';
  const catatan = String(f.get('catatan') || '').slice(0, 1000);
  await env.DB.prepare("UPDATE inquiries SET status = ?, catatan = ?, ditangani_oleh = ?, diubah = datetime('now') WHERE id = ?").bind(status, catatan, user.id, id).run();
  await catat(env, user.id, 'ubah_pesan', `${id}:${status}`);
  let balik = '/portal/pesan';
  try {
    const ref = new URL(request.headers.get('Referer') || '');
    if (ref.origin === new URL(request.url).origin && ref.pathname === '/portal/pesan') balik = ref.pathname + ref.search;
  } catch { /* abaikan */ }
  return redirect(balik);
}

export function halamanAkun(user, url) {
  const isi = `<h2>Akun saya</h2>${pesanFlash(url)}<div class="two"><div class="card"><p><b>${esc(user.nama)}</b><br>
    <span class="muted">${esc(user.username)}</span></p><ul class="clean">${user.roles.map((r) => `<li>${esc(r.role)} — ${esc(r.unit_kode)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Ganti password</h3><form method="post" action="/portal/akun">
    <div class="f"><label>Password lama</label><input type="password" name="lama" required></div>
    <div class="f"><label>Password baru (min. 8 karakter)</label><input type="password" name="baru" required minlength="8"></div>
    <button class="btn">Simpan</button></form></div></div>`;
  return html(layoutInternal({ judul: 'Akun saya', user, isi }));
}

export async function gantiPassword(env, user, request) {
  const f = await request.formData();
  const u = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
  if (!(await cekPassword(String(f.get('lama') || ''), u.password_hash))) return redirect(`/portal/akun?err=${encodeURIComponent('Password lama salah.')}`);
  const baru = String(f.get('baru') || '');
  const salah = syaratPassword(baru);
  if (salah) return redirect(`/portal/akun?err=${encodeURIComponent(salah)}`);
  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(baru), user.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(user.id, user.sid).run();
  await catat(env, user.id, 'ganti_password');
  return redirect(`/portal/akun?ok=${encodeURIComponent('Password berhasil diganti. Sesi di perangkat lain sudah dikeluarkan.')}`);
}

// Arahkan user ke website unit dengan tiket masuk (SSO). Bila SSO unit belum aktif, tampilkan tautan login biasa.
export async function masukUnit(env, user, kode) {
  const u = await env.DB.prepare("SELECT * FROM units WHERE kode = ? AND kode != 'GRUP'").bind(kode).first();
  if (!u) return null;
  const akses = unitDiakses(user);
  if (akses !== 'SEMUA' && !akses.includes(kode))
    return html(layoutInternal({ judul: 'Tidak ada akses', user, isi: `<div class="card">Akun Anda belum diberi akses ke ${esc(u.nama)}. Hubungi Super Admin.</div>` }), 403);
  if (!u.app_url) return html(layoutInternal({ judul: u.nama, user, isi: `<div class="card">Website ${esc(u.nama)} belum tersambung ke MAW Group OS.</div>` }));
  const secret = kunciUnit(env, kode);
  if (!secret) return html(layoutInternal({ judul: u.nama, user, isi: `<div class="card"><h3>${esc(u.nama)}</h3>
    <p>Login otomatis dari MAW Group OS belum diaktifkan untuk unit ini. Silakan masuk dengan username &amp; password di website unit.</p>
    <a class="btn" href="${esc(u.app_url)}" rel="noopener">Buka ${esc(u.nama)}</a></div>` }));
  const tiket = await buatTiket(secret, { unit: unitWebsite(kode), username: user.username, nama: user.nama });
  await catat(env, user.id, 'sso_masuk', kode);
  const ke = INDUK[kode]?.ke ? `&ke=${encodeURIComponent(INDUK[kode].ke)}` : '';
  return new Response(null, { status: 303, headers: {
    Location: `${u.app_url.replace(/\/+$/, '')}/sso?t=${encodeURIComponent(tiket)}${ke}`,
    'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' } });
}

