// Panel Super Admin: pengguna & role, unit, konten beranda.
import { esc, html, redirect, layoutInternal, pesanFlash } from '../lib/html.js';
import { hashPassword, syaratPassword, catat, hashBelumAktif, sudahAktif } from '../lib/auth.js';
import { ROLES } from '../lib/config.js';

const ke = (path, jenis, pesan) => redirect(`${path}?${jenis}=${encodeURIComponent(pesan)}`);
const teks = (f, n, max) => String(f.get(n) || '').trim().slice(0, max);

export async function daftarUser(env, user, url) {
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username, u.nama, u.status, u.login_terakhir, u.password_hash,
       (SELECT GROUP_CONCAT(r.role || ' (' || r.unit_kode || ')', ', ') FROM user_roles r WHERE r.user_id = u.id) AS roles
     FROM users u ORDER BY u.nama`).all();
  const baris = results.map((u) => `<tr><td><a href="/admin/users/${u.id}"><b>${esc(u.nama)}</b></a><br><span class="small muted">${esc(u.username)}</span></td>
    <td class="small">${esc(u.roles || '—')}</td><td><span class="pill">${esc(u.status)}</span>${sudahAktif(u.password_hash) ? '' : ' <span class="pill">login via website unit</span>'}</td><td class="small">${esc(u.login_terakhir || '—')}</td></tr>`).join('');
  const isi = `<div class="row" style="justify-content:space-between"><h2>Pengguna</h2><div class="row"><a class="btn" href="/admin/users/baru">+ Pengguna baru</a><a class="btn sec" href="/admin/users/impor">Impor daftar karyawan</a></div></div>${pesanFlash(url)}
    <table><tr><th>Nama</th><th>Role</th><th>Status</th><th>Login terakhir</th></tr>${baris}</table>`;
  return html(layoutInternal({ judul: 'Pengguna', user, isi, aktif: 'admin' }));
}

export function formUserBaru(user, url) {
  const isi = `<h2>Pengguna baru</h2>${pesanFlash(url)}<div class="card" style="max-width:560px"><form method="post" action="/admin/users/baru">
    <div class="f"><label>Nama lengkap</label><input name="nama" required maxlength="120"></div>
    <div class="f"><label>Username</label><input name="username" required pattern="[A-Za-z0-9._-]{3,40}"></div>
    <div class="two"><div class="f"><label>Email</label><input name="email" type="email"></div><div class="f"><label>No. HP</label><input name="no_hp"></div></div>
    <div class="f"><label>Password awal (min. 8 karakter)</label><input name="password" required minlength="8"></div>
    <div class="f"><label>Role pertama</label>${pilihRole()}</div>
    <button class="btn">Simpan</button></form></div>`;
  return html(layoutInternal({ judul: 'Pengguna baru', user, isi, aktif: 'admin' }));
}

function pilihRole() {
  return `<select name="unit_role" required><option value="">— pilih —</option>${Object.entries(ROLES)
    .map(([unit, roles]) => `<optgroup label="${esc(unit)}">${roles.map((r) => `<option value="${esc(unit)}|${esc(r)}">${esc(r)} — ${esc(unit)}</option>`).join('')}</optgroup>`)
    .join('')}</select>`;
}

function urai(unitRole) {
  const [unit, role] = String(unitRole || '').split('|');
  return ROLES[unit] && ROLES[unit].includes(role) ? { unit, role } : null;
}

export async function simpanUserBaru(env, user, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 120), username = teks(f, 'username', 40), password = String(f.get('password') || '');
  const ur = urai(f.get('unit_role'));
  if (!nama || !/^[A-Za-z0-9._-]{3,40}$/.test(username)) return ke('/admin/users/baru', 'err', 'Nama wajib; username 3–40 karakter (huruf, angka, titik, minus, garis bawah).');
  const salah = syaratPassword(password);
  if (salah) return ke('/admin/users/baru', 'err', salah);
  if (!ur) return ke('/admin/users/baru', 'err', 'Pilih role.');
  const ada = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
  if (ada) return ke('/admin/users/baru', 'err', 'Username sudah dipakai.');
  const r = await env.DB.prepare('INSERT INTO users (username, password_hash, nama, email, no_hp) VALUES (?, ?, ?, ?, ?)')
    .bind(username, await hashPassword(password), nama, teks(f, 'email', 160), teks(f, 'no_hp', 30)).run();
  const id = r.meta.last_row_id;
  await env.DB.prepare('INSERT INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, ur.unit, ur.role).run();
  await catat(env, user.id, 'buat_user', username);
  return ke(`/admin/users/${id}`, 'ok', 'Pengguna dibuat.');
}

export async function formUser(env, user, id, url) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const { results: roles } = await env.DB.prepare('SELECT * FROM user_roles WHERE user_id = ? ORDER BY unit_kode').bind(id).all();
  const daftarRole = roles.map((r) => `<tr><td>${esc(r.role)}</td><td>${esc(r.unit_kode)}</td><td>
    <form method="post" action="/admin/users/${id}/role-hapus" style="margin:0"><input type="hidden" name="role_id" value="${r.id}"><button class="btn sm danger">Hapus</button></form></td></tr>`).join('');
  const isi = `<p><a href="/admin/users">← Pengguna</a></p><h2>${esc(u.nama)}</h2>${pesanFlash(url)}<div class="two">
    <div class="card"><h3>Data</h3><form method="post" action="/admin/users/${id}">
      <div class="f"><label>Nama</label><input name="nama" value="${esc(u.nama)}" required></div>
      <div class="f"><label>Username</label><input value="${esc(u.username)}" disabled></div>
      <div class="two"><div class="f"><label>Email</label><input name="email" type="email" value="${esc(u.email)}"></div>
      <div class="f"><label>No. HP</label><input name="no_hp" value="${esc(u.no_hp)}"></div></div>
      <div class="f"><label>Status</label><select name="status"><option ${u.status === 'aktif' ? 'selected' : ''}>aktif</option><option ${u.status === 'nonaktif' ? 'selected' : ''}>nonaktif</option></select></div>
      <button class="btn">Simpan</button></form>
      <h3 style="margin-top:24px">Password MAW Group OS (opsional)</h3><p class="small muted">${sudahAktif(u.password_hash) ? 'Akun ini punya password MAW Group OS sendiri.' : 'Akun ini masuk memakai password website unitnya (mis. KENDALI).'} Isi bila akun perlu password khusus MAW Group; password website unit tetap bisa dipakai.</p><form method="post" action="/admin/users/${id}/reset">
      <div class="f"><input name="password" placeholder="Password baru (min. 8)" required minlength="8"></div><button class="btn sec">Reset</button></form></div>
    <div class="card"><h3>Role</h3><table>${daftarRole || '<tr><td class="muted">Belum ada role.</td></tr>'}</table>
      <form method="post" action="/admin/users/${id}/role" style="margin-top:12px"><div class="f"><label>Tambah role</label>${pilihRole()}</div><button class="btn sm">Tambah</button></form></div></div>`;
  return html(layoutInternal({ judul: u.nama, user, isi, aktif: 'admin' }));
}

async function sisaSuperAdmin(env, kecualiUser, kecualiRoleId) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM user_roles r JOIN users u ON u.id = r.user_id
     WHERE r.unit_kode = 'GRUP' AND r.role = 'Super Admin' AND u.status = 'aktif' AND u.id != ? AND r.id != ?`).bind(kecualiUser ?? -1, kecualiRoleId ?? -1).first();
  return r.n;
}

async function superAdminAktif(env, id) {
  const r = await env.DB.prepare("SELECT 1 FROM user_roles WHERE user_id = ? AND unit_kode = 'GRUP' AND role = 'Super Admin'").bind(id).first();
  return !!r;
}

export async function simpanUser(env, user, id, request) {
  const f = await request.formData();
  const status = f.get('status') === 'nonaktif' ? 'nonaktif' : 'aktif';
  const nama = teks(f, 'nama', 120);
  if (!nama) return ke(`/admin/users/${id}`, 'err', 'Nama wajib diisi.');
  if (status === 'nonaktif' && (await superAdminAktif(env, id)) && (await sisaSuperAdmin(env, id, null)) === 0)
    return ke(`/admin/users/${id}`, 'err', 'Tidak bisa menonaktifkan Super Admin terakhir.');
  await env.DB.prepare('UPDATE users SET nama = ?, email = ?, no_hp = ?, status = ? WHERE id = ?').bind(nama, teks(f, 'email', 160), teks(f, 'no_hp', 30), status, id).run();
  if (status === 'nonaktif') await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
  await catat(env, user.id, 'ubah_user', `${id}:${status}`);
  return ke(`/admin/users/${id}`, 'ok', 'Tersimpan.');
}

export async function resetPassword(env, user, id, request) {
  const f = await request.formData();
  const pw = String(f.get('password') || '');
  const salah = syaratPassword(pw);
  if (salah) return ke(`/admin/users/${id}`, 'err', salah);
  await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
  await catat(env, user.id, 'reset_password', String(id));
  return ke(`/admin/users/${id}`, 'ok', 'Password direset. Beri tahu pengguna password barunya.');
}

export async function tambahRole(env, user, id, request) {
  const ur = urai((await request.formData()).get('unit_role'));
  if (!ur) return ke(`/admin/users/${id}`, 'err', 'Pilih role.');
  await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, ur.unit, ur.role).run();
  await catat(env, user.id, 'tambah_role', `${id}:${ur.unit}:${ur.role}`);
  return ke(`/admin/users/${id}`, 'ok', 'Role ditambahkan.');
}

export async function hapusRole(env, user, id, request) {
  const roleId = Number((await request.formData()).get('role_id'));
  const r = await env.DB.prepare('SELECT * FROM user_roles WHERE id = ? AND user_id = ?').bind(roleId, id).first();
  if (!r) return ke(`/admin/users/${id}`, 'err', 'Role tidak ditemukan.');
  if (r.unit_kode === 'GRUP' && r.role === 'Super Admin' && (await sisaSuperAdmin(env, null, roleId)) === 0)
    return ke(`/admin/users/${id}`, 'err', 'Tidak bisa menghapus Super Admin terakhir.');
  await env.DB.prepare('DELETE FROM user_roles WHERE id = ?').bind(roleId).run();
  await catat(env, user.id, 'hapus_role', `${id}:${r.unit_kode}:${r.role}`);
  return ke(`/admin/users/${id}`, 'ok', 'Role dihapus.');
}

export async function halamanUnit(env, user, url) {
  const { results: units } = await env.DB.prepare('SELECT * FROM units ORDER BY urutan').all();
  const { results: konten } = await env.DB.prepare('SELECT * FROM public_content ORDER BY kunci').all();
  const formUnit = units.filter((u) => u.kode !== 'GRUP').map((u) => `<details class="card" style="margin-bottom:12px"><summary><b>${esc(u.nama)}</b> <span class="muted small">/${esc(u.slug)}</span></summary>
    <form method="post" action="/admin/unit/${esc(u.kode)}" style="margin-top:12px">
    <div class="two"><div class="f"><label>Nama</label><input name="nama" value="${esc(u.nama)}" required></div><div class="f"><label>Bidang</label><input name="jenis" value="${esc(u.jenis)}"></div></div>
    <div class="f"><label>Ringkasan (1 kalimat)</label><input name="ringkasan" value="${esc(u.ringkasan)}"></div>
    <div class="f"><label>Deskripsi</label><textarea name="deskripsi">${esc(u.deskripsi)}</textarea></div>
    <div class="f"><label>Layanan (satu per baris)</label><textarea name="layanan">${esc(u.layanan)}</textarea></div>
    <div class="two"><div class="f"><label>Kontak</label><input name="kontak" value="${esc(u.kontak)}"></div>
    <div class="f"><label>URL sistem internal</label><input name="app_url" value="${esc(u.app_url)}" placeholder="https://..."></div></div>
    <div class="f"><label><input type="checkbox" name="tampil_publik" value="1" style="width:auto" ${u.tampil_publik ? 'checked' : ''}> Tampil di website publik</label></div>
    <button class="btn">Simpan ${esc(u.nama)}</button></form></details>`).join('');
  const label = { beranda_judul: 'Judul beranda (judul tab browser)', beranda_subjudul: 'Paragraf pembuka beranda', tentang: 'Tentang MAW Group', kontak_umum: 'Kontak umum (footer)',
    angka: 'Angka unggulan — satu per baris: angka | keterangan (maks. 4)', keunggulan: 'Nilai / keunggulan grup — satu per baris: judul | penjelasan', visi: 'Visi & misi' };
  const urut = ['beranda_judul', 'beranda_subjudul', 'tentang', 'angka', 'keunggulan', 'visi', 'kontak_umum'];
  konten.sort((a, b) => (urut.indexOf(a.kunci) + 1 || 99) - (urut.indexOf(b.kunci) + 1 || 99));
  const formKonten = `<form method="post" action="/admin/konten" class="card">${konten.map((k) => `<div class="f"><label>${esc(label[k.kunci] || k.kunci)}</label>
    <textarea name="${esc(k.kunci)}" style="min-height:70px">${esc(k.nilai)}</textarea></div>`).join('')}<button class="btn">Simpan konten beranda</button></form>`;
  const isi = `<h2>Unit &amp; Konten</h2>${pesanFlash(url)}<h3>Halaman unit</h3>${formUnit}<h3 style="margin-top:28px">Beranda MAW Group</h3><p class="small muted">Bagian yang dikosongkan tidak ditampilkan di halaman publik. Profil tiap unit diisi di website unit masing-masing (menu Profil perusahaan).</p>${formKonten}`;
  return html(layoutInternal({ judul: 'Unit & Konten', user, isi, aktif: 'unitadm' }));
}

export async function simpanUnit(env, user, kode, request) {
  const f = await request.formData();
  const appUrl = teks(f, 'app_url', 300);
  if (appUrl && !/^https:\/\//.test(appUrl)) return ke('/admin/unit', 'err', 'URL sistem harus diawali https://');
  const r = await env.DB.prepare(
    'UPDATE units SET nama = ?, jenis = ?, ringkasan = ?, deskripsi = ?, layanan = ?, kontak = ?, app_url = ?, tampil_publik = ? WHERE kode = ? AND kode != \'GRUP\'')
    .bind(teks(f, 'nama', 120) || kode, teks(f, 'jenis', 120), teks(f, 'ringkasan', 300), teks(f, 'deskripsi', 5000), teks(f, 'layanan', 2000),
      teks(f, 'kontak', 300), appUrl, f.get('tampil_publik') ? 1 : 0, kode).run();
  if (!r.meta.changes) return null;
  await catat(env, user.id, 'ubah_unit', kode);
  return ke('/admin/unit', 'ok', 'Unit tersimpan.');
}

export async function simpanKonten(env, user, request) {
  const f = await request.formData();
  const { results } = await env.DB.prepare('SELECT kunci FROM public_content').all();
  for (const { kunci } of results) {
    if (f.has(kunci)) await env.DB.prepare("UPDATE public_content SET nilai = ?, diubah = datetime('now'), diubah_oleh = ? WHERE kunci = ?").bind(teks(f, kunci, 3000), user.id, kunci).run();
  }
  await catat(env, user.id, 'ubah_konten');
  return ke('/admin/unit', 'ok', 'Konten beranda tersimpan.');
}

// ---------- Impor daftar karyawan (masuk memakai password website unit) ----------
const UNIT_IMPOR = Object.keys(ROLES).filter((k) => k !== 'GRUP');

function uraiImpor(teksTempel) {
  return String(teksTempel || '').replace(/\r/g, '').split('\n').filter((b) => b.trim()).map((b, i) => {
    const sel = (b.includes('\t') ? b.split('\t') : b.split(/[;|]/)).map((x) => x.trim());
    return { no: i + 1, sel };
  }).filter((r, i) => !(i === 0 && /^username$/i.test(r.sel[0] || '')));
}

async function periksaImpor(env, data) {
  const { results } = await env.DB.prepare('SELECT id, username FROM users').all();
  const ada = new Map(results.map((u) => [u.username.toLowerCase(), u.id]));
  const dilihat = new Set();
  return uraiImpor(data).map(({ no, sel }) => {
    const [username = '', nama = '', unitRaw = 'NK', roleRaw = ''] = sel;
    const unit = (unitRaw || 'NK').toUpperCase();
    const role = ROLES[unit] && ROLES[unit].includes(roleRaw) ? roleRaw : 'Karyawan';
    const r = { no, username, nama, unit, role, idLama: ada.get(username.toLowerCase()) || null, galat: '' };
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) r.galat = 'Username 3–40 karakter (huruf, angka, titik, minus, garis bawah)';
    else if (!nama && !r.idLama) r.galat = 'Nama wajib';
    else if (!UNIT_IMPOR.includes(unit)) r.galat = `Unit tidak dikenal (pakai ${UNIT_IMPOR.join(', ')})`;
    else if (dilihat.has(username.toLowerCase())) r.galat = 'Username ganda di data';
    dilihat.add(username.toLowerCase());
    return r;
  });
}

export function formImpor(user, url) {
  const isi = `<p><a href="/admin/users">← Pengguna</a></p><h2>Impor daftar karyawan</h2>${pesanFlash(url)}<div class="card">
    <p>Tempel daftar dari Excel / Google Sheets / KENDALI, satu orang per baris. Kolom: <b>username</b> · <b>nama</b> · <b>unit</b> (${UNIT_IMPOR.join(', ')}; kosong = NK) · <b>role</b> (opsional).</p>
    <p class="small muted">Username harus sama persis dengan username di website unit (mis. KENDALI). Karyawan masuk ke MAW Group OS memakai <b>password website unitnya</b> (mis. KENDALI) — tidak perlu password baru. Username yang sudah ada hanya ditambah akses unitnya. Karyawan Natara yang belum diimpor juga otomatis dibuatkan akun saat pertama kali masuk.</p>
    <form method="post" action="/admin/users/impor"><textarea name="data" style="min-height:240px;font-family:monospace" required>${esc(url.searchParams.get('data') || '')}</textarea>
    <button class="btn" name="aksi" value="pratinjau">Periksa dulu</button></form></div>`;
  return html(layoutInternal({ judul: 'Impor pengguna', user, isi, aktif: 'admin' }));
}

export async function prosesImpor(env, user, request) {
  const f = await request.formData();
  const data = String(f.get('data') || '').slice(0, 200000);
  const rows = await periksaImpor(env, data);
  if (!rows.length) return ke('/admin/users/impor', 'err', 'Tidak ada baris yang bisa dibaca.');
  const galat = rows.filter((r) => r.galat);
  if (f.get('aksi') !== 'simpan' || galat.length) {
    const baru = rows.filter((r) => !r.galat && !r.idLama).length, lama = rows.filter((r) => !r.galat && r.idLama).length;
    const tabel = rows.map((r) => `<tr${r.galat ? ' style="background:#f6e3df"' : ''}><td>${r.no}</td><td>${esc(r.username)}</td><td>${esc(r.nama)}</td><td>${esc(r.unit)}</td><td>${esc(r.role)}</td>
      <td class="small">${r.galat ? esc(r.galat) : r.idLama ? 'Sudah ada — tambah akses unit' : 'Baru'}</td></tr>`).join('');
    const isi = `<p><a href="/admin/users/impor">← Ubah data</a></p><h2>Impor — pratinjau</h2>
      ${galat.length ? `<div class="alert err">${galat.length} baris bermasalah (merah). Perbaiki lalu periksa lagi.</div>` : `<div class="alert ok">${baru} akun baru, ${lama} akun sudah ada.</div>`}
      <table><tr><th>#</th><th>Username</th><th>Nama</th><th>Unit</th><th>Role</th><th>Status</th></tr>${tabel}</table>
      <form method="post" action="/admin/users/impor" style="margin-top:12px"><textarea name="data" hidden>${esc(data)}</textarea>
      ${galat.length ? '' : '<button class="btn" name="aksi" value="simpan">Simpan</button>'}</form>`;
    return html(layoutInternal({ judul: 'Impor pengguna', user, isi, aktif: 'admin' }));
  }
  let baru = 0, lama = 0;
  for (const r of rows) {
    let id = r.idLama;
    if (!id) {
      const ins = await env.DB.prepare('INSERT INTO users (username, password_hash, nama) VALUES (?, ?, ?)').bind(r.username, hashBelumAktif(), r.nama.slice(0, 120)).run();
      id = ins.meta.last_row_id; baru++;
    } else lama++;
    await env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, unit_kode, role) VALUES (?, ?, ?)').bind(id, r.unit, r.role).run();
  }
  await catat(env, user.id, 'impor_pengguna', `${baru} baru, ${lama} lama`);
  return ke('/admin/users', 'ok', `${baru} akun baru dibuat${lama ? `, ${lama} akun lama ditambah akses` : ''}. Karyawan masuk memakai username & password website unitnya.`);
}
