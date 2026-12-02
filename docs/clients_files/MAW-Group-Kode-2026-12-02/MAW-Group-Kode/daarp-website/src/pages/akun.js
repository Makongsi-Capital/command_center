// Login, setup Kepala Studio pertama, masuk dari MAW Group OS (SSO), verifikasi password untuk MAW Group OS,
// kelola pengguna, pengaturan studio, dan ganti password.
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
const halamanPolos = (judul, isi) => html(layoutMasuk(judul, isi));

const adaUser = async (env) => !!(await env.DB.prepare('SELECT 1 FROM users LIMIT 1').first());

export async function formLogin(env, url) {
  if (!(await adaUser(env))) return redirect('/setup');
  const err = url.searchParams.get('err');
  const sipatuo = env.SIPATUO_URL ? `<a class="btn sec" href="${esc(env.SIPATUO_URL.replace(/\/+$/, ''))}/login">Masuk lewat MAW Group OS</a>` : '';
  return halamanPolos('Masuk', `<h1>Masuk ke Ruaka Studio</h1><p class="muted">Untuk tim Ruaka Studio.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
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
    return gagal(u && u.password_hash === TANPA_PASSWORD ? 'Akun ini masuk lewat MAW Group OS, atau minta Kepala Studio membuatkan password.' : 'Username atau password salah.');
  }
  await catat(env, u.id, 'login', '', ip);
  return masukkan(env, u.id, '/daarp');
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
  return halamanPolos('Setup', `<h1>Setup awal</h1><p class="muted">Buat akun Kepala Studio pertama. Halaman ini tertutup setelah akun dibuat.</p>${err ? `<div class="err">${esc(err)}</div>` : ''}
    <form method="post" action="/setup"><label>Nama</label><input name="nama" required><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}">
    <label>Password (min. 8 karakter)</label><input name="password" type="password" required minlength="8"><label>Kode setup</label><input name="kode" required><button>Buat Kepala Studio</button></form>`);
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
  const r = await env.DB.prepare("INSERT INTO users (username, nama, password_hash, role) VALUES (?, ?, ?, 'Kepala Studio')").bind(username, nama, await hashPassword(password)).run();
  await catat(env, r.meta.last_row_id, 'setup_kepala_ati', username);
  return masukkan(env, r.meta.last_row_id, '/daarp');
}

// ---------- Masuk dari MAW Group OS: GET /sso?t=<tiket> ----------
export async function sso(env, url) {
  const gagal = (p) => halamanPolos('Masuk dari MAW Group OS', `<h1>Tidak bisa masuk</h1><div class="err">${esc(p)}</div><a class="btn sec" href="/login">Ke halaman masuk</a>`);
  const h = await verifikasiTiketSipatuo(url.searchParams.get('t'), env.SSO_SECRET, 'DAARP');
  if (!h.ok) return gagal(h.alasan);
  try {
    await env.DB.prepare('INSERT INTO sso_jti (jti, exp) VALUES (?, ?)').bind(h.jti, h.exp).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return gagal('Tiket sudah dipakai. Masuk ulang dari MAW Group OS.');
    console.error('sso jti gagal', e?.message);
    return gagal(/limit|exceeded/i.test(String(e?.message)) ? 'Sistem sedang mencapai batas harian penyimpanan Cloudflare. Coba lagi setelah pukul 08.00 WITA.' : 'Tiket tidak bisa diproses. Coba lagi.');
  }
  const u = await env.DB.prepare("SELECT id FROM users WHERE username = ? AND status = 'aktif'").bind(h.username).first();
  if (!u) return gagal(`Username "${h.username}" belum terdaftar di Ruaka Studio. Minta Kepala Studio menambahkan akun dengan username yang sama.`);
  await catat(env, u.id, 'login_sso', 'sipatuo');
  return masukkan(env, u.id, '/daarp');
}

// ---------- MAW Group OS memeriksa password karyawan DAARP: POST /api/sipatuo/verify-login ----------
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

// ---------- Kelola pengguna (Kepala Studio) ----------
export const halaman = (user, judul, isi, url, aktif = '') => html(layoutInternal({ judul, user, aktif, isi: `<h2>${esc(judul)}</h2>${url ? pesanFlash(url) : ''}${isi}` }));
const opsiRole = (pilih) => ROLES.map((r) => `<option ${r === pilih ? 'selected' : ''}>${esc(r)}</option>`).join('');

export async function daftarPengguna(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY status, role, nama').all();
  const isi = `<div class="two"><div><table><tr><th>Nama</th><th>Username</th><th>Role</th><th>Login</th><th>Terakhir masuk</th></tr>${results.map((u) =>
    `<tr${u.status === 'aktif' ? '' : ' class="muted"'}><td><a href="/daarp/pengguna/${u.id}">${esc(u.nama)}</a>${u.status === 'aktif' ? '' : ' (nonaktif)'}</td><td class="small">${esc(u.username)}</td><td>${esc(u.role)}</td>
     <td class="small">${u.password_hash === TANPA_PASSWORD ? 'Lewat MAW Group OS' : 'Password sendiri'}</td><td class="small">${waktu(u.login_terakhir)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>Tambah pengguna</h3><p class="small muted">Pakai <b>username yang sama</b> dengan akun MAW Group/KENDALI orang tersebut agar bisa masuk dari MAW Group OS. Password boleh dikosongkan bila hanya masuk lewat MAW Group OS.</p>
    <form method="post" action="/daarp/pengguna"><div class="f"><label>Nama</label><input name="nama" required maxlength="120"></div><div class="f"><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole('Arsitek')}</select></div><div class="f"><label>No. HP</label><input name="no_hp" maxlength="30"></div>
    <div class="f"><label>Password (opsional, min. 8)</label><input name="password" type="password" minlength="8" autocomplete="new-password"></div><button class="btn">Tambah</button></form></div></div>`;
  return halaman(user, 'Pengguna', isi, url, '/daarp/pengguna');
}

export async function tambahPengguna(env, user, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 120), username = teks(f, 'username', 40), role = String(f.get('role') || ''), pw = String(f.get('password') || '');
  if (!nama || !USERNAME.test(username)) return ke('/daarp/pengguna', 'err', 'Nama wajib; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  if (!ROLES.includes(role)) return ke('/daarp/pengguna', 'err', 'Role tidak dikenal.');
  if (pw && syaratPassword(pw)) return ke('/daarp/pengguna', 'err', syaratPassword(pw));
  try {
    await env.DB.prepare('INSERT INTO users (username, nama, password_hash, role, no_hp) VALUES (?, ?, ?, ?, ?)')
      .bind(username, nama, pw ? await hashPassword(pw) : TANPA_PASSWORD, role, teks(f, 'no_hp', 30)).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return ke('/daarp/pengguna', 'err', 'Username sudah dipakai.');
    throw e;
  }
  await catat(env, user.id, 'pengguna_baru', `${username} (${role})`);
  return ke('/daarp/pengguna', 'ok', `Akun ${username} dibuat.`);
}

export async function formPengguna(env, user, id, url) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const isi = `<p><a href="/daarp/pengguna">← Pengguna</a></p><div class="two"><div class="card"><h3>${esc(u.nama)}</h3><p class="small muted">${esc(u.username)}</p>
    <form method="post" action="/daarp/pengguna/${id}"><div class="f"><label>Nama</label><input name="nama" value="${esc(u.nama)}" required maxlength="120"></div>
    <div class="f"><label>Role</label><select name="role">${opsiRole(u.role)}</select></div><div class="f"><label>No. HP</label><input name="no_hp" value="${esc(u.no_hp)}" maxlength="30"></div>
    <div class="f"><label>Status</label><select name="status"><option value="aktif" ${u.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${u.status !== 'aktif' ? 'selected' : ''}>Nonaktif</option></select></div>
    <button class="btn">Simpan</button></form></div>
    <div class="card"><h3>Password</h3><p class="small muted">${u.password_hash === TANPA_PASSWORD ? 'Saat ini hanya masuk lewat MAW Group OS.' : 'Punya password sendiri.'}</p>
    <form method="post" action="/daarp/pengguna/${id}/password"><div class="f"><label>Password baru (min. 8)</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn sec">Atur password</button></form></div></div>`;
  return halaman(user, 'Ubah pengguna', isi, url, '/daarp/pengguna');
}

export async function simpanPengguna(env, user, id, request) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const f = await request.formData();
  const role = String(f.get('role') || ''), status = f.get('status') === 'nonaktif' ? 'nonaktif' : 'aktif', nama = teks(f, 'nama', 120);
  if (!ROLES.includes(role) || !nama) return ke(`/daarp/pengguna/${id}`, 'err', 'Data tidak valid.');
  if (u.role === 'Kepala Studio' && (role !== 'Kepala Studio' || status !== 'aktif')) {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'Kepala Studio' AND status = 'aktif' AND id != ?").bind(id).first();
    if (!n.n) return ke(`/daarp/pengguna/${id}`, 'err', 'Harus ada minimal satu Kepala Studio aktif.');
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET nama = ?, role = ?, status = ?, no_hp = ? WHERE id = ?').bind(nama, role, status, teks(f, 'no_hp', 30), id),
    ...(status === 'nonaktif' ? [env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id)] : []),
  ]);
  await catat(env, user.id, 'pengguna_ubah', `${u.username}: ${role}, ${status}`);
  return ke(`/daarp/pengguna/${id}`, 'ok', 'Tersimpan.');
}

export async function aturPassword(env, user, id, request) {
  const u = await env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const pw = String((await request.formData()).get('password') || '');
  const salah = syaratPassword(pw);
  if (salah) return ke(`/daarp/pengguna/${id}`, 'err', salah);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
  ]);
  await catat(env, user.id, 'pengguna_password', u.username);
  return ke(`/daarp/pengguna/${id}`, 'ok', 'Password diatur.');
}

// ---------- Akun sendiri ----------
export function halamanAkun(user, url) {
  return halaman(user, 'Akun saya', `<div class="card" style="max-width:460px"><p>${esc(user.nama)} · ${esc(user.username)} · ${esc(user.role)}</p>
    <form method="post" action="/daarp/akun"><div class="f"><label>Password lama</label><input name="lama" type="password" autocomplete="current-password"></div>
    <div class="f"><label>Password baru (min. 8)</label><input name="baru" type="password" minlength="8" required autocomplete="new-password"></div><button class="btn">Ganti password</button></form>
    <p class="small muted">Akun yang selama ini masuk lewat MAW Group OS boleh mengosongkan password lama.</p></div>`, url);
}

export async function gantiPassword(env, user, request) {
  const f = await request.formData();
  const u = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
  const lama = String(f.get('lama') || ''), baru = String(f.get('baru') || '');
  if (u.password_hash !== TANPA_PASSWORD && !(await cekPassword(lama, u.password_hash))) return ke('/daarp/akun', 'err', 'Password lama salah.');
  const salah = syaratPassword(baru);
  if (salah) return ke('/daarp/akun', 'err', salah);
  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(baru), user.id).run();
  await catat(env, user.id, 'ganti_password');
  return ke('/daarp/akun', 'ok', 'Password diganti.');
}

// ---------- Pengaturan (Kepala Studio): info studio & status sambungan ----------
const KUNCI = [['tentang', 'Tentang Ruaka Studio (tampil di halaman depan)', 'textarea'], ['alamat', 'Alamat', 'input'], ['telepon', 'Telepon', 'input'], ['whatsapp', 'WhatsApp (contoh 6281234567890)', 'input']];

export async function halamanPengaturan(env, user, url) {
  const { results } = await env.DB.prepare('SELECT * FROM pengaturan').all();
  const v = Object.fromEntries(results.map((r) => [r.kunci, r.nilai]));
  const sambung = [['KENDALI (Natara)', env.KUNCI_NK], ['TAJAMA', env.KUNCI_TJM], ['MAW Group OS', env.SSO_SECRET], ['Penyimpanan berkas (R2)', env.BERKAS]];
  const tertunda = await env.DB.prepare('SELECT * FROM outbox WHERE terkirim IS NULL ORDER BY id DESC LIMIT 20').all();
  const isi = `<div class="two"><div class="card"><h3>Info &amp; profil perusahaan</h3><p class="small muted">Alamat, kontak, dan isi halaman publik sekarang diatur di satu tempat.</p><p><a class="btn sec" href="/daarp/profil">Buka Profil perusahaan</a></p></div>
    <div class="card"><h3>Sambungan</h3><table>${sambung.map(([n, k]) => `<tr><td>${esc(n)}</td><td>${k ? 'Terpasang' : '<span style="color:var(--danger)">Belum ada</span>'}</td></tr>`).join('')}</table>
    <h3 style="margin-top:20px">Kabar tertunda ke unit</h3>${tertunda.results.length ? `<table>${tertunda.results.map((o) => `<tr><td class="small">${esc(o.tujuan)} ${esc(o.path)}</td><td class="small">${o.percobaan}× · ${esc(o.galat)}</td></tr>`).join('')}</table><p class="small muted">Dikirim ulang otomatis saat website dibuka.</p>` : '<p class="small muted">Tidak ada.</p>'}</div></div>`;
  return halaman(user, 'Pengaturan', isi, url, '/daarp/pengaturan');
}

export async function simpanPengaturan(env, user, request) {
  const f = await request.formData();
  await env.DB.batch(KUNCI.map(([k]) => env.DB.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai').bind(k, teks(f, k, 1000))));
  await catat(env, user.id, 'ubah_pengaturan');
  return ke('/daarp/pengaturan', 'ok', 'Pengaturan tersimpan.');
}

// ---------- MAW Group OS membaca ringkasan DAARP: POST /api/sipatuo/ringkasan (baca saja) ----------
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
  const [pr, minta, st, telat, kontrak, bayar, bayarBulan] = await env.DB.batch([
    q("SELECT status, COUNT(*) AS n FROM proyek GROUP BY status"),
    q("SELECT unit_kode, status, COUNT(*) AS n FROM permintaan GROUP BY unit_kode, status"),
    q("SELECT status, COUNT(*) AS n FROM serah_terima GROUP BY status"),
    q("SELECT COUNT(*) AS n FROM proyek WHERE status = 'Aktif' AND target IS NOT NULL AND target < date('now')"),
    q("SELECT COALESCE(SUM(nilai_kontrak),0) AS n, COALESCE(SUM(CASE WHEN status IN ('Aktif','Ditunda') THEN nilai_kontrak END),0) AS aktif FROM proyek WHERE status != 'Batal'"),
    q("SELECT COALESCE(SUM(b.jumlah),0) AS n FROM pembayaran b JOIN proyek p ON p.id = b.proyek_id WHERE p.status != 'Batal'"),
    q("SELECT COALESCE(SUM(jumlah),0) AS n FROM pembayaran WHERE substr(tanggal,1,7) = strftime('%Y-%m','now','+8 hours')"),
  ]);
  const [dp, dm] = await env.DB.batch([
    q(`SELECT p.kode, p.nama, p.klien, p.sumber, p.status, p.target, p.nilai_kontrak AS nilai,
        COALESCE((SELECT SUM(jumlah) FROM pembayaran b WHERE b.proyek_id = p.id), 0) AS dibayar,
        COALESCE((SELECT ROUND(SUM(CASE WHEN t.status = 'Selesai' THEN t.bobot WHEN t.status = 'Berjalan' THEN t.bobot / 2.0 ELSE 0 END) * 100.0 / NULLIF(SUM(t.bobot), 0)) FROM tahap t WHERE t.proyek_id = p.id), 0) AS progres,
        (SELECT nama FROM tahap t WHERE t.proyek_id = p.id AND t.status != 'Selesai' ORDER BY urutan LIMIT 1) AS tahap
      FROM proyek p WHERE p.status != 'Batal' ORDER BY (p.status = 'Selesai'), p.id DESC LIMIT 60`),
    q("SELECT nomor, unit_kode, judul, proyek, status, tgl_butuh FROM permintaan WHERE status NOT IN ('Selesai','Ditolak','Dibatalkan') ORDER BY id DESC LIMIT 40"),
  ]);
  const kas = await ringkasKas(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7));
  const tagihanUnit = await daftarTagihan(env), logTagihan = await daftarLog(env);
  return jsonRes({ ok: true, unit: 'DAARP', kas, tagihanUnit, logTagihan, daftarProyek: dp.results, daftarPermintaan: dm.results, generatedAt: new Date().toISOString(), proyek: pr.results, permintaan: minta.results, serahTerima: st.results, proyekTerlambat: telat.results[0].n,
    keuangan: { nilaiKontrak: kontrak.results[0].n, nilaiKontrakAktif: kontrak.results[0].aktif, dibayar: bayar.results[0].n, dibayarBulan: bayarBulan.results[0].n, piutang: Math.max(0, kontrak.results[0].n - bayar.results[0].n) } });
}

// ---------- Profil perusahaan (isi halaman publik) ----------
export const bolehProfil = (user) => !!user && (user.superAdmin || ['Admin Studio'].includes(user.role));
export async function halamanProfilPerusahaan(env, user, url) {
  return halaman(user, 'Profil perusahaan', formProfil(await bacaProfil(env), '/daarp/profil', '/'), url, '/daarp/profil');
}
export async function simpanProfilPerusahaan(env, user, request) {
  await simpanProfil(env, await request.formData());
  await catat(env, user.id, 'ubah_profil');
  return redirect('/daarp/profil?ok=' + encodeURIComponent('Profil tersimpan. Halaman publik sudah diperbarui.'));
}
