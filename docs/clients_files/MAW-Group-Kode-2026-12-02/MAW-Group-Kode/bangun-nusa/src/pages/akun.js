// Login, setup Kepala Toko pertama, masuk dari MAW Group OS (SSO), verifikasi password untuk MAW Group,
// kelola pengguna, pengaturan toko, dan ganti password.
import { esc, html, redirect, layoutInternal, layoutMasuk, pesanFlash } from '../lib/html.js';
import { hashPassword, cekPassword, syaratPassword, buatSesi, cookieHapus, hapusSesi, terlaluBanyakGagal, catat, TANPA_PASSWORD } from '../lib/auth.js';
import { ROLES } from '../lib/akses.js';
import { verifikasiTiketSipatuo } from '../lib/sso-verify.js';
import { hmacHex, jsonRes } from '../lib/unit-api.js';
import { waktu } from '../lib/util.js';

const ke = (path, jenis, pesan) => redirect(`${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}`);
const teks = (f, n, max = 200) => String(f.get(n) ?? '').trim().slice(0, max);
const USERNAME = /^[A-Za-z0-9._-]{3,40}$/;

import { bacaProfil, formProfil, simpanProfil } from '../lib/profil.js';
import { ringkasKas, daftarTagihan, daftarLog } from '../lib/tagihan-unit.js';
const halamanPolos = (judul, isi) => html(layoutMasuk(judul, isi));

const adaUser = async (env) => !!(await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first());

export async function formLogin(env, url) {
  if (!(await adaUser(env))) return redirect('/setup');
  const err = url.searchParams.get('err');
  const sipatuo = env.SIPATUO_URL ? `<a class="btn sec" href="${esc(env.SIPATUO_URL.replace(/\/+$/, ''))}/login">Masuk lewat MAW Group OS</a>` : '';
  return halamanPolos('Masuk', `<h1>Masuk ke Bangun Nusa</h1><p class="muted">Untuk karyawan Bangun Nusa.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/login"><label for="u">Username</label><input id="u" name="username" required autocomplete="username" autofocus>
    <label for="p">Password</label><input id="p" name="password" type="password" required autocomplete="current-password"><button>Masuk</button></form>${sipatuo}
    <p class="muted" style="margin-top:16px"><a href="/">← Ke halaman toko</a></p>`);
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
    return gagal(u && u.password_hash === TANPA_PASSWORD ? 'Akun ini masuk lewat MAW Group OS, atau minta Kepala Toko membuatkan password.' : 'Username atau password salah.');
  }
  await catat(env, u.id, 'login', '', ip);
  return masukkan(env, u.id, '/bn');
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
  return halamanPolos('Setup', `<h1>Setup awal</h1><p class="muted">Buat akun Kepala Toko pertama. Halaman ini tertutup setelah akun dibuat.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/setup"><label>Nama</label><input name="nama" required><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}">
    <label>Password (min. 8 karakter)</label><input name="password" type="password" required minlength="8"><label>Kode setup</label><input name="kode" required><button>Buat Kepala Toko</button></form>`);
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
  const r = await env.DB.prepare("INSERT INTO users (username, nama, password_hash, role) VALUES (?, ?, ?, 'Kepala Toko')").bind(username, nama, await hashPassword(password)).run();
  await catat(env, r.meta.last_row_id, 'setup_kepala_toko', username);
  return masukkan(env, r.meta.last_row_id, '/bn');
}

// ---------- Masuk dari MAW Group OS: GET /sso?t=<tiket> ----------
export async function sso(env, url) {
  const gagal = (p) => halamanPolos('Masuk dari MAW Group OS', `<h1>Tidak bisa masuk</h1><div class="err">${esc(p)}</div><a class="btn sec" href="/login">Ke halaman masuk</a>`);
  const h = await verifikasiTiketSipatuo(url.searchParams.get('t'), env.SSO_SECRET, 'BN');
  if (!h.ok) return gagal(h.alasan);
  try {
    await env.DB.prepare('INSERT INTO sso_jti (jti, exp) VALUES (?, ?)').bind(h.jti, h.exp).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return gagal('Tiket sudah dipakai. Masuk ulang dari MAW Group OS.');
    console.error('sso jti gagal', e?.message);
    return gagal(/limit|exceeded/i.test(String(e?.message)) ? 'Sistem sedang mencapai batas harian penyimpanan Cloudflare. Coba lagi setelah pukul 08.00 WITA.' : 'Tiket tidak bisa diproses. Coba lagi.');
  }
  const u = await env.DB.prepare("SELECT id FROM users WHERE username = ? AND status = 'aktif'").bind(h.username).first();
  if (!u) return gagal(`Username "${h.username}" belum terdaftar di Bangun Nusa. Minta Kepala Toko menambahkan akun dengan username yang sama.`);
  await catat(env, u.id, 'login_sso', 'sipatuo');
  return masukkan(env, u.id, '/bn');
}

// ---------- MAW Group memeriksa password karyawan Bangun Nusa: POST /api/sipatuo/verify-login ----------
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

// ---------- Kelola pengguna (Kepala Toko) ----------
const halaman = (user, judul, isi, url, aktif = '') => html(layoutInternal({ judul, user, aktif, isi: `<h2>${esc(judul)}</h2>${url ? pesanFlash(url) : ''}${isi}` }));
const opsiRole = (pilih) => ROLES.map((r) => `<option ${r === pilih ? 'selected' : ''}>${esc(r)}</option>`).join('');

export async function daftarPengguna(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY status, role, nama').all();
  const isi = `<div class="two"><div><table><tr><th>Nama</th><th>Username</th><th>Role</th><th>Login</th><th>Terakhir masuk</th></tr>${results.map((u) =>
    `<tr${u.status === 'aktif' ? '' : ' class="muted"'}><td><a href="/bn/pengguna/${u.id}">${esc(u.nama)}</a>${u.status === 'aktif' ? '' : ' (nonaktif)'}</td><td class="small">${esc(u.username)}</td><td>${esc(u.role)}</td>
     <td class="small">${u.password_hash === TANPA_PASSWORD ? 'Lewat MAW Group OS' : 'Password sendiri'}</td><td class="small">${waktu(u.login_terakhir)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>Tambah pengguna</h3><p class="small muted">Pakai <b>username yang sama</b> dengan akun MAW Group/KENDALI orang tersebut agar bisa masuk dari MAW Group OS. Password boleh dikosongkan bila hanya masuk lewat MAW Group OS.</p>
    <form method="post" action="/bn/pengguna"><div class="f"><label>Nama</label><input name="nama" required maxlength="120"></div><div class="f"><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole('Admin Penjualan')}</select></div><div class="f"><label>No. HP</label><input name="no_hp" maxlength="30"></div>
    <div class="f"><label>Password (opsional, min. 8)</label><input name="password" type="password" minlength="8" autocomplete="new-password"></div><button class="btn">Tambah</button></form></div></div>`;
  return halaman(user, 'Pengguna', isi, url, '/bn/pengguna');
}

export async function tambahPengguna(env, user, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 120), username = teks(f, 'username', 40), role = String(f.get('role') || ''), pw = String(f.get('password') || '');
  if (!nama || !USERNAME.test(username)) return ke('/bn/pengguna', 'err', 'Nama wajib; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  if (!ROLES.includes(role)) return ke('/bn/pengguna', 'err', 'Role tidak dikenal.');
  if (pw && syaratPassword(pw)) return ke('/bn/pengguna', 'err', syaratPassword(pw));
  try {
    await env.DB.prepare('INSERT INTO users (username, nama, password_hash, role, no_hp) VALUES (?, ?, ?, ?, ?)')
      .bind(username, nama, pw ? await hashPassword(pw) : TANPA_PASSWORD, role, teks(f, 'no_hp', 30)).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return ke('/bn/pengguna', 'err', 'Username sudah dipakai.');
    throw e;
  }
  await catat(env, user.id, 'pengguna_baru', `${username} (${role})`);
  return ke('/bn/pengguna', 'ok', `Akun ${username} dibuat.`);
}

export async function formPengguna(env, user, id, url) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const isi = `<p><a href="/bn/pengguna">← Pengguna</a></p><div class="two"><div class="card"><h3>${esc(u.nama)}</h3><p class="small muted">${esc(u.username)}</p>
    <form method="post" action="/bn/pengguna/${id}"><div class="f"><label>Nama</label><input name="nama" value="${esc(u.nama)}" required maxlength="120"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole(u.role)}</select></div><div class="f"><label>No. HP</label><input name="no_hp" value="${esc(u.no_hp)}" maxlength="30"></div>
    <div class="f"><label>Status</label><select name="status"><option value="aktif" ${u.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${u.status !== 'aktif' ? 'selected' : ''}>Nonaktif</option></select></div>
    <button class="btn">Simpan</button></form></div>
    <div class="card"><h3>Password</h3><p class="small muted">${u.password_hash === TANPA_PASSWORD ? 'Saat ini hanya masuk lewat MAW Group OS.' : 'Punya password sendiri.'}</p>
    <form method="post" action="/bn/pengguna/${id}/password"><div class="f"><label>Password baru (min. 8)</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn sec">Atur password</button></form></div></div>`;
  return halaman(user, 'Ubah pengguna', isi, url, '/bn/pengguna');
}

export async function simpanPengguna(env, user, id, request) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const f = await request.formData();
  const role = String(f.get('role') || ''), status = f.get('status') === 'nonaktif' ? 'nonaktif' : 'aktif', nama = teks(f, 'nama', 120);
  if (!ROLES.includes(role) || !nama) return ke(`/bn/pengguna/${id}`, 'err', 'Data tidak valid.');
  if (u.role === 'Kepala Toko' && (role !== 'Kepala Toko' || status !== 'aktif')) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'Kepala Toko' AND status = 'aktif' AND id != ?").bind(id).first();
    if (!n.n) return ke(`/bn/pengguna/${id}`, 'err', 'Harus ada minimal satu Kepala Toko aktif.');
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET nama = ?, role = ?, status = ?, no_hp = ? WHERE id = ?').bind(nama, role, status, teks(f, 'no_hp', 30), id),
    ...(status === 'nonaktif' ? [env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id)] : []),
  ]);
  await catat(env, user.id, 'pengguna_ubah', `${u.username}: ${role}, ${status}`);
  return ke(`/bn/pengguna/${id}`, 'ok', 'Tersimpan.');
}

export async function aturPassword(env, user, id, request) {
  const u = await env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const pw = String((await request.formData()).get('password') || '');
  const salah = syaratPassword(pw);
  if (salah) return ke(`/bn/pengguna/${id}`, 'err', salah);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  await catat(env, user.id, 'pengguna_password', u.username);
  return ke(`/bn/pengguna/${id}`, 'ok', 'Password diatur.');
}

// ---------- Akun sendiri ----------
export function halamanAkun(user, url) {
  return halaman(user, 'Akun saya', `<div class="card" style="max-width:460px"><p>${esc(user.nama)} · ${esc(user.username)} · ${esc(user.role)}</p>
    <form method="post" action="/bn/akun"><div class="f"><label>Password lama</label><input name="lama" type="password" autocomplete="current-password"></div>
    <div class="f"><label>Password baru (min. 8)</label><input name="baru" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn">Ganti password</button></form>
    <p class="small muted">Akun yang selama ini masuk lewat MAW Group OS boleh mengosongkan password lama.</p></div>`, url);
}

export async function gantiPassword(env, user, request) {
  const f = await request.formData();
  const u = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
  const lama = String(f.get('lama') || ''), baru = String(f.get('baru') || '');
  if (u.password_hash !== TANPA_PASSWORD && !(await cekPassword(lama, u.password_hash))) return ke('/bn/akun', 'err', 'Password lama salah.');
  const salah = syaratPassword(baru);
  if (salah) return ke('/bn/akun', 'err', salah);
  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(baru), user.id).run();
  await catat(env, user.id, 'ganti_password');
  return ke('/bn/akun', 'ok', 'Password diganti.');
}

// ---------- Pengaturan toko & unit (Kepala Toko) ----------
const KUNCI = [['tentang', 'Tentang toko (tampil di halaman depan)', 'textarea'], ['alamat', 'Alamat toko', 'input'], ['telepon', 'Telepon', 'input'], ['whatsapp', 'WhatsApp (contoh 6281234567890)', 'input'], ['jam_buka', 'Jam buka', 'input']];

export async function halamanPengaturan(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM pengaturan').all();
  const v = Object.fromEntries(results.map((r) => [r.kunci, r.nilai]));
  const { results: units } = await env.DB.prepare('SELECT * FROM units ORDER BY kode').all();
  const isi = `<div class="two"><div class="card"><h3>Info &amp; profil perusahaan</h3><p class="small muted">Alamat, kontak, dan isi halaman publik sekarang diatur di satu tempat.</p><a class="btn sec" href="/bn/profil">Buka Profil perusahaan</a></div>
    <div class="card"><h3>Website unit pemesan</h3><p class="small muted">Alamat dipakai untuk mengirim pemberitahuan status order. Kunci rahasia tiap unit diatur sebagai secret <code>KUNCI_&lt;KODE&gt;</code> di Cloudflare.</p>
    <form method="post" action="/bn/pengaturan/unit"><table>${units.map((u) =>
    `<tr><td>${esc(u.nama)} (${esc(u.kode)})<input type="hidden" name="kode" value="${esc(u.kode)}"></td><td><input name="app_url" value="${esc(u.app_url)}" placeholder="https://..." maxlength="200"></td>
     <td class="small">${env[`KUNCI_${u.kode}`] ? 'Kunci terpasang' : '<span style="color:var(--danger)">Kunci belum ada</span>'}</td></tr>`).join('')}</table><button class="btn sm">Simpan alamat</button></form></div></div>`;
  return halaman(user, 'Pengaturan', isi, url, '/bn/pengaturan');
}

export async function simpanPengaturan(env, user, request) {
  const f = await request.formData();
  await env.DB.batch(KUNCI.map(([k]) => env.DB.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai').bind(k, teks(f, k, 1000))));
  await catat(env, user.id, 'ubah_pengaturan');
  return ke('/bn/pengaturan', 'ok', 'Pengaturan tersimpan.');
}

export async function simpanUnit(env, user, request) {
  const f = await request.formData();
  const kode = f.getAll('kode'), urls = f.getAll('app_url');
  for (const u of urls) if (u && !/^https:\/\/[^\s]+$/.test(String(u).trim())) return ke('/bn/pengaturan', 'err', 'Alamat website harus diawali https://');
  await env.DB.batch(kode.map((k, i) => env.DB.prepare('UPDATE units SET app_url = ? WHERE kode = ?').bind(String(urls[i] || '').trim().replace(/\/+$/, ''), String(k))));
  await catat(env, user.id, 'ubah_unit');
  return ke('/bn/pengaturan', 'ok', 'Alamat website unit tersimpan.');
}

// ---------- MAW Group OS membaca ringkasan toko: POST /api/sipatuo/ringkasan (baca saja) ----------
export async function ringkasan(env, request) {
  if (!env.SSO_SECRET) return jsonRes({ ok: false, message: 'SSO belum dikonfigurasi.' }, 503);
  const raw = await request.text();
  if (raw.length > 4000) return jsonRes({ ok: false, message: 'Permintaan terlalu besar.' }, 413);
  const ts = Number(request.headers.get('x-sipatuo-ts') || 0);
  const sig = String(request.headers.get('x-sipatuo-sig') || '');
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 60) return jsonRes({ ok: false, message: 'Waktu permintaan tidak valid.' }, 401);
  const harap = await hmacHex(env.SSO_SECRET, `${ts}.${raw}`);
  if (harap.length !== sig.length || [...harap].reduce((b, c, i) => b | (c.charCodeAt(0) ^ sig.charCodeAt(i)), 0)) return jsonRes({ ok: false, message: 'Tanda tangan tidak cocok.' }, 401);
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const [jual, jualBulan, order, nilaiUnit, tagihan, stok, terbaru] = await env.DB.batch([
    q('SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM sales'),
    q("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM sales WHERE strftime('%Y-%m', dibuat, '+8 hours') = strftime('%Y-%m', 'now', '+8 hours')"),
    q('SELECT unit_kode, status, COUNT(*) AS n FROM orders GROUP BY unit_kode, status'),
    q(`SELECT o.unit_kode, COALESCE(SUM(ROUND(i.qty_diterima * i.harga_satuan)),0) AS diterima FROM orders o JOIN order_items i ON i.order_id = o.id GROUP BY o.unit_kode`),
    q("SELECT ke_unit, status, COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM internal_invoices GROUP BY ke_unit, status"),
    q('SELECT COUNT(*) AS material, SUM(CASE WHEN stok <= stok_minimum AND stok_minimum > 0 THEN 1 ELSE 0 END) AS menipis, COALESCE(SUM(stok * harga_jual),0) AS nilai_stok FROM materials WHERE aktif = 1'),
    q(`SELECT o.nomor, o.unit_kode, o.proyek, o.status, o.dibuat, (SELECT COALESCE(SUM(ROUND((CASE WHEN i.qty_disanggupi > 0 THEN i.qty_disanggupi ELSE i.qty_diminta END) * i.harga_satuan)),0) FROM order_items i WHERE i.order_id = o.id) AS nilai FROM orders o ORDER BY (o.status IN ('selesai','ditolak','dibatalkan')), o.id DESC LIMIT 40`),
  ]);
  const kas = await ringkasKas(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7));
  const tagihanUnit = await daftarTagihan(env), logTagihan = await daftarLog(env);
  return jsonRes({ ok: true, unit: 'BN', kas, tagihanUnit, logTagihan, generatedAt: new Date().toISOString(),
    penjualanUmum: { total: jual.results[0].total, transaksi: jual.results[0].n, bulanIni: jualBulan.results[0].total, transaksiBulanIni: jualBulan.results[0].n },
    order: order.results, nilaiDiterimaPerUnit: nilaiUnit.results, tagihanInternal: tagihan.results, stok: stok.results[0], orderTerbaru: terbaru.results });
}

// ---------- Profil perusahaan (isi halaman publik) ----------
export const bolehProfil = (user) => !!user && (user.superAdmin || ['Admin Penjualan'].includes(user.role));
export async function halamanProfilPerusahaan(env, user, url) {
  return halaman(user, 'Profil perusahaan', formProfil(await bacaProfil(env), '/bn/profil', '/'), url, '/bn/profil');
}
export async function simpanProfilPerusahaan(env, user, request) {
  await simpanProfil(env, await request.formData());
  await catat(env, user.id, 'ubah_profil');
  return redirect('/bn/profil?ok=' + encodeURIComponent('Profil tersimpan. Halaman publik sudah diperbarui.'));
}
