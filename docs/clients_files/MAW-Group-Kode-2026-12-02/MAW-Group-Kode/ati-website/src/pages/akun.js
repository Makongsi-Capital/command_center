// Login, setup Kepala ATI pertama, masuk dari MAW Group OS (SSO), verifikasi password untuk MAW Group OS,
// kelola pengguna, pengaturan ATI, dan ganti password.
import { esc, html, redirect, layoutInternal, pesanFlash, ke, layoutMasuk } from '../lib/html.js';
import { hashPassword, cekPassword, syaratPassword, buatSesi, cookieHapus, hapusSesi, terlaluBanyakGagal, catat, TANPA_PASSWORD } from '../lib/auth.js';
import { ROLES } from '../lib/akses.js';
import { verifikasiTiketSipatuo } from '../lib/sso-verify.js';
import { hmacHex, jsonRes } from '../lib/antarunit.js';
import { waktu } from '../lib/util.js';

const teks = (f, n, max = 200) => String(f.get(n) ?? '').trim().slice(0, max);
const USERNAME = /^[A-Za-z0-9._-]{3,40}$/;

import { bacaProfil, formProfil, simpanProfil } from '../lib/profil.js';
import { ringkasKas, daftarTagihan, daftarLog } from '../lib/tagihan-unit.js';
import { laporanUntukMaw, tanggapiDireksi } from '../lib/laporan-pelatihan.js';
const halamanPolos = (judul, isi) => html(layoutMasuk(judul, isi));

const adaUser = async (env) => !!(await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first());

export async function formLogin(env, url) {
  if (!(await adaUser(env))) return redirect('/setup');
  const err = url.searchParams.get('err');
  const sipatuo = env.SIPATUO_URL ? `<a class="btn sec" href="${esc(env.SIPATUO_URL.replace(/\/+$/, ''))}/login">Masuk lewat MAW Group OS</a>` : '';
  return halamanPolos('Masuk', `<h1>Masuk ke ATI</h1><p class="muted">Untuk tim Akademi Tukang Indonesia.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/login"><label for="u">Username</label><input id="u" name="username" required autocomplete="username" autofocus>
    <label for="p">Password</label><input id="p" name="password" type="password" required autocomplete="current-password"><button>Masuk</button></form>${sipatuo}
    <p class="muted" style="margin-top:16px"><a href="/">← Ke halaman depan</a></p>`);
}

export async function prosesLogin(env, request) {
  const f = await request.formData();
  const username = teks(f, 'username', 60), password = String(f.get('password') || '');
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const gagal = (p) => ke('/login', 'err', p);
  if (!username || !password) return gagal('Isi username dan password.');
  if (await terlaluBanyakGagal(env, username)) return gagal('Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.');
  const u = await env.DB.prepare("SELECT id, password_hash FROM users WHERE username = ? AND status = 'aktif'").bind(username).first();
  if (!u || !(await cekPassword(password, u.password_hash))) {
    await catat(env, null, 'login_gagal', username.toLowerCase(), ip);
    return gagal(u && u.password_hash === TANPA_PASSWORD ? 'Akun ini masuk lewat MAW Group OS, atau minta Kepala ATI membuatkan password.' : 'Username atau password salah.');
  }
  await catat(env, u.id, 'login', '', ip);
  return masukkan(env, u.id, '/ati');
}

async function masukkan(env, id, tujuan) {
  try { return redirect(tujuan, { 'Set-Cookie': await buatSesi(env, id) }); }
  catch (e) {
    console.error('buat sesi gagal', e?.message);
    return ke('/login', 'err', /limit|exceeded/i.test(String(e?.message)) ? 'Sistem sedang mencapai batas harian penyimpanan Cloudflare. Coba lagi setelah pukul 08.00 WITA.' : 'Sesi tidak dapat dibuat. Coba lagi.');
  }
}

export async function logout(env, request) {
  await hapusSesi(env, request);
  return redirect('/login', { 'Set-Cookie': cookieHapus() });
}

export async function formSetup(env, url) {
  if (await adaUser(env)) return null;
  const err = url.searchParams.get('err');
  return halamanPolos('Setup', `<h1>Setup awal</h1><p class="muted">Buat akun Kepala ATI pertama. Halaman ini tertutup setelah akun dibuat.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/setup"><label>Nama</label><input name="nama" required><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}">
    <label>Password (min. 8 karakter)</label><input name="password" type="password" required minlength="8"><label>Kode setup</label><input name="kode" required><button>Buat Kepala ATI</button></form>`);
}

export async function prosesSetup(env, request) {
  if (await adaUser(env)) return null;
  const f = await request.formData();
  const nama = teks(f, 'nama', 120), username = teks(f, 'username', 40), password = String(f.get('password') || '');
  const gagal = (p) => ke('/setup', 'err', p);
  if (!env.SETUP_KODE || String(f.get('kode') || '') !== env.SETUP_KODE) return gagal('Kode setup salah. Kode diatur sebagai secret SETUP_KODE di Cloudflare.');
  if (!nama || !USERNAME.test(username)) return gagal('Nama wajib; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  const salah = syaratPassword(password);
  if (salah) return gagal(salah);
  const r = await env.DB.prepare("INSERT INTO users (username, nama, password_hash, role) VALUES (?, ?, ?, 'Kepala ATI')").bind(username, nama, await hashPassword(password)).run();
  await catat(env, r.meta.last_row_id, 'setup_kepala_ati', username);
  return masukkan(env, r.meta.last_row_id, '/ati');
}

// ---------- Masuk dari MAW Group OS: GET /sso?t=<tiket> ----------
export async function sso(env, url) {
  const gagal = (p) => halamanPolos('Masuk dari MAW Group OS', `<h1>Tidak bisa masuk</h1><div class="err">${esc(p)}</div><a class="btn sec" href="/login">Ke halaman masuk</a>`);
  const h = await verifikasiTiketSipatuo(url.searchParams.get('t'), env.SSO_SECRET, 'ATI');
  if (!h.ok) return gagal(h.alasan);
  try {
    await env.DB.prepare('INSERT INTO sso_jti (jti, exp) VALUES (?, ?)').bind(h.jti, h.exp).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return gagal('Tiket sudah dipakai. Masuk ulang dari MAW Group OS.');
    console.error('sso jti gagal', e?.message);
    return gagal(/limit|exceeded/i.test(String(e?.message)) ? 'Sistem sedang mencapai batas harian penyimpanan Cloudflare. Coba lagi setelah pukul 08.00 WITA.' : 'Tiket tidak bisa diproses. Coba lagi.');
  }
  const u = await env.DB.prepare("SELECT id FROM users WHERE username = ? AND status = 'aktif'").bind(h.username).first();
  if (!u) return gagal(`Username "${h.username}" belum terdaftar di ATI. Minta Kepala ATI menambahkan akun dengan username yang sama.`);
  await catat(env, u.id, 'login_sso', 'sipatuo');
  return masukkan(env, u.id, '/ati');
}

// ---------- MAW Group OS memeriksa password karyawan ATI: POST /api/sipatuo/verify-login ----------
export async function verifyLogin(env, request) {
  if (!env.SSO_SECRET) return jsonRes({ ok: false, message: 'SSO belum dikonfigurasi.' }, 503);
  const raw = await request.text();
  if (raw.length > 4000) return jsonRes({ ok: false, message: 'Permintaan terlalu besar.' }, 413);
  const ts = Number(request.headers.get('x-sipatuo-ts') || 0);
  const sig = String(request.headers.get('x-sipatuo-sig') || '');
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 60) return jsonRes({ ok: false, message: 'Waktu permintaan tidak valid.' }, 401);
  const harap = await hmacHex(env.SSO_SECRET, `${ts}.${raw}`);
  if (harap.length !== sig.length || [...harap].reduce((b, c, i) => b | (c.charCodeAt(0) ^ sig.charCodeAt(i)), 0)) return jsonRes({ ok: false, message: 'Tanda tangan tidak cocok.' }, 401);
  let body = {};
  try { body = JSON.parse(raw); } catch { /* kosong */ }
  const username = String(body.username || '').trim(), password = String(body.password || '');
  if (!username || !password) return jsonRes({ ok: false, message: 'Username dan password wajib diisi.' }, 400);
  if (await terlaluBanyakGagal(env, username)) return jsonRes({ ok: false, message: 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.' }, 429);
  const u = await env.DB.prepare("SELECT id, username, nama, role, password_hash FROM users WHERE username = ? AND status = 'aktif'").bind(username).first();
  if (!u || !(await cekPassword(password, u.password_hash))) {
    await catat(env, null, 'login_gagal', username.toLowerCase(), 'sipatuo');
    return jsonRes({ ok: false, message: 'Username atau password salah.' }, 401);
  }
  await catat(env, u.id, 'login_sipatuo', '');
  return jsonRes({ ok: true, username: u.username, name: u.nama, jabatan: u.role });
}

// ---------- Kelola pengguna (Kepala ATI) ----------
export const halaman = (user, judul, isi, url, aktif = '') => html(layoutInternal({ judul, user, aktif, isi: `<h2>${esc(judul)}</h2>${url ? pesanFlash(url) : ''}${isi}` }));
const opsiRole = (pilih) => ROLES.map((r) => `<option ${r === pilih ? 'selected' : ''}>${esc(r)}</option>`).join('');

export async function daftarPengguna(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY status, role, nama').all();
  const isi = `<div class="two"><div><table><tr><th>Nama</th><th>Username</th><th>Role</th><th>Login</th><th>Terakhir masuk</th></tr>${results.map((u) =>
    `<tr${u.status === 'aktif' ? '' : ' class="muted"'}><td><a href="/ati/pengguna/${u.id}">${esc(u.nama)}</a>${u.status === 'aktif' ? '' : ' (nonaktif)'}</td><td class="small">${esc(u.username)}</td><td>${esc(u.role)}</td>
     <td class="small">${u.password_hash === TANPA_PASSWORD ? 'Lewat MAW Group OS' : 'Password sendiri'}</td><td class="small">${waktu(u.login_terakhir)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>Tambah pengguna</h3><p class="small muted">Pakai <b>username yang sama</b> dengan akun MAW Group/KENDALI orang tersebut agar bisa masuk dari MAW Group OS. Password boleh dikosongkan bila hanya masuk lewat MAW Group OS.</p>
    <form method="post" action="/ati/pengguna"><div class="f"><label>Nama</label><input name="nama" required maxlength="120"></div><div class="f"><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole('Admin ATI')}</select></div><div class="f"><label>No. HP</label><input name="no_hp" maxlength="30"></div>
    <div class="f"><label>Password (opsional, min. 8)</label><input name="password" type="password" minlength="8" autocomplete="new-password"></div><button class="btn">Tambah</button></form></div></div>`;
  return halaman(user, 'Pengguna', isi, url, '/ati/pengguna');
}

export async function tambahPengguna(env, user, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 120), username = teks(f, 'username', 40), role = String(f.get('role') || ''), pw = String(f.get('password') || '');
  if (!nama || !USERNAME.test(username)) return ke('/ati/pengguna', 'err', 'Nama wajib; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  if (!ROLES.includes(role)) return ke('/ati/pengguna', 'err', 'Role tidak dikenal.');
  if (pw && syaratPassword(pw)) return ke('/ati/pengguna', 'err', syaratPassword(pw));
  try {
    await env.DB.prepare('INSERT INTO users (username, nama, password_hash, role, no_hp) VALUES (?, ?, ?, ?, ?)')
      .bind(username, nama, pw ? await hashPassword(pw) : TANPA_PASSWORD, role, teks(f, 'no_hp', 30)).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return ke('/ati/pengguna', 'err', 'Username sudah dipakai.');
    throw e;
  }
  await catat(env, user.id, 'pengguna_baru', `${username} (${role})`);
  return ke('/ati/pengguna', 'ok', `Akun ${username} dibuat.`);
}

export async function formPengguna(env, user, id, url) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const isi = `<p><a href="/ati/pengguna">← Pengguna</a></p><div class="two"><div class="card"><h3>${esc(u.nama)}</h3><p class="small muted">${esc(u.username)}</p>
    <form method="post" action="/ati/pengguna/${id}"><div class="f"><label>Nama</label><input name="nama" value="${esc(u.nama)}" required maxlength="120"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole(u.role)}</select></div><div class="f"><label>No. HP</label><input name="no_hp" value="${esc(u.no_hp)}" maxlength="30"></div>
    <div class="f"><label>Status</label><select name="status"><option value="aktif" ${u.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${u.status !== 'aktif' ? 'selected' : ''}>Nonaktif</option></select></div>
    <button class="btn">Simpan</button></form></div>
    <div class="card"><h3>Password</h3><p class="small muted">${u.password_hash === TANPA_PASSWORD ? 'Saat ini hanya masuk lewat MAW Group OS.' : 'Punya password sendiri.'}</p>
    <form method="post" action="/ati/pengguna/${id}/password"><div class="f"><label>Password baru (min. 8)</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn sec">Atur password</button></form></div></div>`;
  return halaman(user, 'Ubah pengguna', isi, url, '/ati/pengguna');
}

export async function simpanPengguna(env, user, id, request) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const f = await request.formData();
  const role = String(f.get('role') || ''), status = f.get('status') === 'nonaktif' ? 'nonaktif' : 'aktif', nama = teks(f, 'nama', 120);
  if (!ROLES.includes(role) || !nama) return ke(`/ati/pengguna/${id}`, 'err', 'Data tidak valid.');
  if (u.role === 'Kepala ATI' && (role !== 'Kepala ATI' || status !== 'aktif')) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'Kepala ATI' AND status = 'aktif' AND id != ?").bind(id).first();
    if (!n.n) return ke(`/ati/pengguna/${id}`, 'err', 'Harus ada minimal satu Kepala ATI aktif.');
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET nama = ?, role = ?, status = ?, no_hp = ? WHERE id = ?').bind(nama, role, status, teks(f, 'no_hp', 30), id),
    ...(status === 'nonaktif' ? [env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id)] : []),
  ]);
  await catat(env, user.id, 'pengguna_ubah', `${u.username}: ${role}, ${status}`);
  return ke(`/ati/pengguna/${id}`, 'ok', 'Tersimpan.');
}

export async function aturPassword(env, user, id, request) {
  const u = await env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const pw = String((await request.formData()).get('password') || '');
  const salah = syaratPassword(pw);
  if (salah) return ke(`/ati/pengguna/${id}`, 'err', salah);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  await catat(env, user.id, 'pengguna_password', u.username);
  return ke(`/ati/pengguna/${id}`, 'ok', 'Password diatur.');
}

// ---------- Akun sendiri ----------
export function halamanAkun(user, url) {
  return halaman(user, 'Akun saya', `<div class="card" style="max-width:460px"><p>${esc(user.nama)} · ${esc(user.username)} · ${esc(user.role)}</p>
    <form method="post" action="/ati/akun"><div class="f"><label>Password lama</label><input name="lama" type="password" autocomplete="current-password"></div>
    <div class="f"><label>Password baru (min. 8)</label><input name="baru" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn">Ganti password</button></form>
    <p class="small muted">Akun yang selama ini masuk lewat MAW Group OS boleh mengosongkan password lama.</p></div>`, url);
}

export async function gantiPassword(env, user, request) {
  const f = await request.formData();
  const u = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
  const lama = String(f.get('lama') || ''), baru = String(f.get('baru') || '');
  if (u.password_hash !== TANPA_PASSWORD && !(await cekPassword(lama, u.password_hash))) return ke('/ati/akun', 'err', 'Password lama salah.');
  const salah = syaratPassword(baru);
  if (salah) return ke('/ati/akun', 'err', salah);
  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(baru), user.id).run();
  await catat(env, user.id, 'ganti_password');
  return ke('/ati/akun', 'ok', 'Password diganti.');
}

// ---------- Pengaturan (Kepala ATI): info ATI & daftar keahlian ----------
const KUNCI = [['tentang', 'Tentang ATI (tampil di halaman depan)', 'textarea'], ['alamat', 'Alamat', 'input'], ['telepon', 'Telepon', 'input'], ['whatsapp', 'WhatsApp (contoh 6281234567890)', 'input']];

export async function halamanPengaturan(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM pengaturan').all();
  const v = Object.fromEntries(results.map((r) => [r.kunci, r.nilai]));
  const { results: sk } = await env.DB.prepare('SELECT * FROM skills ORDER BY aktif DESC, urutan, nama').all();
  const sambung = [['KENDALI (Natara)', env.KUNCI_NK], ['Bangun Nusa', env.BANGUN_NUSA_KEY], ['MAW Group OS', env.SSO_SECRET]];
  const isi = `<div class="two"><div class="card"><h3>Info &amp; profil perusahaan</h3><p class="small muted">Alamat, kontak, dan isi halaman publik sekarang diatur di satu tempat.</p><p><a class="btn sec" href="/ati/profil">Buka Profil perusahaan</a></p>
    <h3 style="margin-top:24px">Sambungan</h3><table>${sambung.map(([n, k]) => `<tr><td>${esc(n)}</td><td>${k ? 'Kunci terpasang' : '<span style="color:var(--danger)">Kunci belum ada</span>'}</td></tr>`).join('')}</table>
    <p class="small"><a href="/ati/impor">Impor data ATI dari KENDALI →</a></p></div>
    <div class="card"><h3>Daftar keahlian</h3><p class="small muted">Dipakai untuk nilai skill tukang (0–100), asesmen, pelatihan, dan kebutuhan permintaan tukang.</p>
    <table>${sk.map((x) => `<tr${x.aktif ? '' : ' class="muted"'}><td>${esc(x.nama)}</td><td><form method="post" action="/ati/pengaturan/skill" style="margin:0"><input type="hidden" name="nama" value="${esc(x.nama)}"><input type="hidden" name="aksi" value="${x.aktif ? 'nonaktif' : 'aktif'}"><button class="btn sm sec">${x.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button></form></td></tr>`).join('')}</table>
    <form method="post" action="/ati/pengaturan/skill" class="row" style="margin-top:12px"><input type="hidden" name="aksi" value="tambah"><input name="nama" placeholder="Keahlian baru" required maxlength="60" style="flex:1"><button class="btn sm">Tambah</button></form></div></div>`;
  return halaman(user, 'Pengaturan', isi, url, '/ati/pengaturan');
}

export async function simpanPengaturan(env, user, request) {
  const f = await request.formData();
  await env.DB.batch(KUNCI.map(([k]) => env.DB.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai').bind(k, teks(f, k, 1000))));
  await catat(env, user.id, 'ubah_pengaturan');
  return ke('/ati/pengaturan', 'ok', 'Pengaturan tersimpan.');
}

export async function simpanSkill(env, user, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 60), aksi = String(f.get('aksi') || '');
  if (!nama) return ke('/ati/pengaturan', 'err', 'Nama keahlian wajib.');
  if (aksi === 'tambah') await env.DB.prepare('INSERT INTO skills (nama, urutan) VALUES (?, 50) ON CONFLICT(nama) DO UPDATE SET aktif = 1').bind(nama).run();
  else await env.DB.prepare('UPDATE skills SET aktif = ? WHERE nama = ?').bind(aksi === 'aktif' ? 1 : 0, nama).run();
  await catat(env, user.id, 'ubah_skill', `${aksi} ${nama}`);
  return ke('/ati/pengaturan', 'ok', 'Daftar keahlian diperbarui.');
}

// ---------- MAW Group OS membaca ringkasan ATI: POST /api/sipatuo/ringkasan (baca saja) ----------
// MAW Group (Direksi) menandai laporan pelatihan sudah dibaca + catatan. Ditandatangani seperti ringkasan.
export async function tanggapiLaporan(env, request) {
  if (request.method !== 'POST') return jsonRes({ ok: false, message: 'Metode tidak didukung.' }, 405);
  if (!env.SSO_SECRET) return jsonRes({ ok: false, message: 'SSO belum dikonfigurasi.' }, 503);
  const raw = await request.text();
  if (raw.length > 6000) return jsonRes({ ok: false, message: 'Permintaan terlalu besar.' }, 413);
  const ts = Number(request.headers.get('x-sipatuo-ts') || 0);
  const sig = String(request.headers.get('x-sipatuo-sig') || '');
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 60) return jsonRes({ ok: false, message: 'Waktu permintaan tidak valid.' }, 401);
  const harap = await hmacHex(env.SSO_SECRET, `${ts}.${raw}`);
  if (harap.length !== sig.length || [...harap].reduce((b, c, i) => b | (c.charCodeAt(0) ^ sig.charCodeAt(i)), 0)) return jsonRes({ ok: false, message: 'Tanda tangan tidak cocok.' }, 401);
  let b; try { b = JSON.parse(raw); } catch { return jsonRes({ ok: false, message: 'Data tidak valid.' }, 400); }
  const r = await tanggapiDireksi(env, b);
  return jsonRes(r, r.ok ? 200 : 404);
}

export async function ringkasan(env, request) {
  if (!env.SSO_SECRET) return jsonRes({ ok: false, message: 'SSO belum dikonfigurasi.' }, 503);
  const raw = await request.text();
  if (raw.length > 4000) return jsonRes({ ok: false, message: 'Permintaan terlalu besar.' }, 413);
  const ts = Number(request.headers.get('x-sipatuo-ts') || 0);
  const sig = String(request.headers.get('x-sipatuo-sig') || '');
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 60) return jsonRes({ ok: false, message: 'Waktu permintaan tidak valid.' }, 401);
  const harap = await hmacHex(env.SSO_SECRET, `${ts}.${raw}`);
  if (harap.length !== sig.length || [...harap].reduce((b, c, i) => b | (c.charCodeAt(0) ^ sig.charCodeAt(i)), 0)) return jsonRes({ ok: false, message: 'Tanda tangan tidak cocok.' }, 401);
  const q = (sql) => env.DB.prepare(sql);
  const [tk, lv, tugas, minta, masalah, latih, nilai, tarif] = await env.DB.batch([
    q("SELECT COUNT(*) AS total, SUM(status='AKTIF') AS aktif FROM tukang"),
    q("SELECT level, COUNT(*) AS n FROM tukang WHERE status='AKTIF' GROUP BY level"),
    q("SELECT COUNT(DISTINCT tukang_id) AS n FROM penugasan WHERE status='Ditugaskan'"),
    q("SELECT status, COUNT(*) AS n FROM permintaan GROUP BY status"),
    q("SELECT status, COUNT(*) AS n FROM masalah GROUP BY status"),
    q("SELECT status, COUNT(*) AS n FROM pelatihan GROUP BY status"),
    q("SELECT ROUND(AVG(skor),1) AS rata FROM asesmen WHERE tanggal >= date('now','-180 days')"),
    // Estimasi nilai jasa tukang yang sedang ditugaskan (tarif harian), untuk dasbor keuangan Direksi.
    q("SELECT COALESCE(SUM(t.tarif_harian),0) AS harian FROM tukang t WHERE t.id IN (SELECT tukang_id FROM penugasan WHERE status='Ditugaskan')"),
  ]);
  const dp = await q(`SELECT p.nomor, p.unit_kode, p.proyek, p.paket, p.kebutuhan, p.mulai, p.selesai, p.status,
      (SELECT COUNT(*) FROM penugasan g WHERE g.permintaan_id = p.id AND g.status = 'Ditugaskan') AS ditugaskan
    FROM permintaan p WHERE p.status NOT IN ('Selesai','Ditolak','Dibatalkan') ORDER BY p.id DESC LIMIT 60`).all();
  const daftarPermintaan = dp.results.map((r) => { let k = []; try { k = JSON.parse(r.kebutuhan || '[]'); } catch {} return { ...r, kebutuhan: undefined, butuh: k.reduce((s, x) => s + (Number(x.jumlah) || 0), 0) }; });
  const kas = await ringkasKas(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7));
  const tagihanUnit = await daftarTagihan(env), logTagihan = await daftarLog(env);
  let laporanPelatihan = []; try { laporanPelatihan = await laporanUntukMaw(env); } catch (e) { console.error('laporan pelatihan', e?.message); }
  return jsonRes({ ok: true, unit: 'ATI', kas, tagihanUnit, logTagihan, laporanPelatihan, daftarPermintaan, generatedAt: new Date().toISOString(), tukang: { ...tk.results[0], ditugaskan: tugas.results[0].n, perLevel: lv.results },
    permintaan: minta.results, masalah: masalah.results, pelatihan: latih.results, rataSkorAsesmen6Bulan: nilai.results[0].rata, nilaiTugasHarian: tarif.results[0].harian });
}

// ---------- Profil perusahaan (isi halaman publik) ----------
export const bolehProfil = (user) => !!user && (user.superAdmin || ['Admin ATI'].includes(user.role));
export async function halamanProfilPerusahaan(env, user, url) {
  return halaman(user, 'Profil perusahaan', formProfil(await bacaProfil(env), '/ati/profil', '/'), url, '/ati/profil');
}
export async function simpanProfilPerusahaan(env, user, request) {
  await simpanProfil(env, await request.formData());
  await catat(env, user.id, 'ubah_profil');
  return redirect('/ati/profil?ok=' + encodeURIComponent('Profil tersimpan. Halaman publik sudah diperbarui.'));
}
