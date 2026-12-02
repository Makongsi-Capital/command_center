// Autentikasi: hash password (PBKDF2-SHA256), sesi berbasis cookie, cek role.

const ITERASI = 100000; // batas atas PBKDF2 di Cloudflare Workers
const NAMA_COOKIE = 'daarp_sesi';
const UMUR_SESI_HARI = 7;

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function turunkan(password, salt, iterasi) {
  const kunci = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iterasi }, kunci, 256);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hasil = await turunkan(password, salt, ITERASI);
  return `pbkdf2$${ITERASI}$${b64(salt)}$${b64(hasil)}`;
}

export async function cekPassword(password, tersimpan) {
  const [alg, iter, salt, hash] = String(tersimpan).split('$');
  if (alg !== 'pbkdf2') return false;
  const hasil = new Uint8Array(await turunkan(password, unb64(salt), Number(iter)));
  const harap = unb64(hash);
  if (hasil.length !== harap.length) return false;
  let beda = 0;
  for (let i = 0; i < hasil.length; i++) beda |= hasil[i] ^ harap[i];
  return beda === 0;
}

export function syaratPassword(pw) {
  if (!pw || pw.length < 8) return 'Password minimal 8 karakter.';
  return null;
}

function idAcak() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function buatSesi(env, userId) {
  const id = idAcak();
  const kedaluwarsa = new Date(Date.now() + UMUR_SESI_HARI * 864e5).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, kedaluwarsa) VALUES (?, ?, ?)').bind(id, userId, kedaluwarsa).run();
  await env.DB.prepare("UPDATE users SET login_terakhir = datetime('now') WHERE id = ?").bind(userId).run();
  return `${NAMA_COOKIE}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${UMUR_SESI_HARI * 86400}`;
}

export function cookieHapus() {
  return `${NAMA_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function bacaCookie(request) {
  const raw = request.headers.get('Cookie') || '';
  for (const bagian of raw.split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === NAMA_COOKIE) return v.join('=');
  }
  return null;
}

// Mengembalikan { id, username, nama, role, roles:[{unit_kode:'BN', role}], superAdmin } atau null.
// Kepala Studio = akses penuh di website DAARP.
export async function userDariSesi(env, request) {
  const sid = bacaCookie(request);
  if (!sid || !/^[0-9a-f]{64}$/.test(sid)) return null;
  const u = await env.DB.prepare(
    `SELECT u.id, u.username, u.nama, u.role, u.no_hp FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.kedaluwarsa > ? AND u.status = 'aktif'`
  ).bind(sid, new Date().toISOString()).first();
  if (!u) return null;
  u.roles = [{ unit_kode: 'DAARP', role: u.role }];
  u.superAdmin = u.role === 'Kepala Studio';
  u.direksi = false;
  return u;
}

export async function hapusSesi(env, request) {
  const sid = bacaCookie(request);
  if (sid) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sid).run();
}

// Batasi percobaan login gagal: maks 5 dalam 15 menit per username
export async function terlaluBanyakGagal(env, username) {
  const r = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM audit_log WHERE aksi = 'login_gagal' AND detail = ? AND waktu > datetime('now', '-15 minutes')"
  ).bind(username.toLowerCase()).first();
  return r.n >= 5;
}

// Catatan audit tidak boleh menggagalkan proses utama.
export async function catat(env, userId, aksi, detail = '', ip = '') {
  const uid = userId === undefined || userId === null || userId === '' ? null : Number(userId);
  try {
    await env.DB.prepare('INSERT INTO audit_log (user_id, aksi, detail, ip) VALUES (?, ?, ?, ?)')
      .bind(Number.isFinite(uid) ? uid : null, String(aksi ?? ''), String(detail ?? ''), String(ip ?? '')).run();
  } catch (e) {
    console.error('catat gagal', JSON.stringify({ aksi, pesan: e?.message }));
  }
}

export const TANPA_PASSWORD = 'tanpa$';
