// Modul verifikasi tiket MAW Group — salin file ini ke website unit (KENDALI, TAJAMA Workspace, Bangun Nusa, ...).
// Tidak butuh library; memakai Web Crypto bawaan Cloudflare Workers.
//
//   import { verifikasiTiketSipatuo } from './sso-verify.js';
//   const hasil = await verifikasiTiketSipatuo(url.searchParams.get('t'), env.SSO_SECRET, 'NK');
//   if (!hasil.ok) → tampilkan hasil.alasan
//   else → hasil.username, hasil.nama, hasil.jti, hasil.exp
//
// Wajib di sisi unit: simpan jti yang sudah dipakai (sampai exp lewat) supaya tiket tidak bisa dipakai dua kali.

const enc = new TextEncoder();
const dariB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export async function verifikasiTiketSipatuo(token, secret, kodeUnit, { toleransiDetik = 30 } = {}) {
  if (!secret) return { ok: false, alasan: 'SSO belum dikonfigurasi (secret SSO_SECRET kosong).' };
  if (!token || typeof token !== 'string' || token.length > 2048 || token.split('.').length !== 2) return { ok: false, alasan: 'Tiket tidak valid.' };
  const [payload, sig] = token.split('.');
  let sah = false;
  try {
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    sah = await crypto.subtle.verify('HMAC', key, dariB64url(sig), enc.encode(payload));
  } catch { sah = false; }
  if (!sah) return { ok: false, alasan: 'Tanda tangan tiket tidak cocok.' };
  let d;
  try { d = JSON.parse(new TextDecoder().decode(dariB64url(payload))); } catch { return { ok: false, alasan: 'Isi tiket rusak.' }; }
  const now = Math.floor(Date.now() / 1000);
  if (d.v !== 1 || d.iss !== 'sipatuo') return { ok: false, alasan: 'Penerbit tiket tidak dikenal.' };
  if (d.aud !== kodeUnit) return { ok: false, alasan: 'Tiket ini untuk unit lain.' };
  if (typeof d.exp !== 'number' || d.exp + toleransiDetik < now) return { ok: false, alasan: 'Tiket sudah kedaluwarsa. Masuk ulang dari MAW Group OS.' };
  if (typeof d.iat !== 'number' || d.iat - toleransiDetik > now) return { ok: false, alasan: 'Waktu tiket tidak valid.' };
  if (!d.sub || !d.jti) return { ok: false, alasan: 'Tiket tidak lengkap.' };
  return { ok: true, username: String(d.sub), nama: String(d.name || ''), jti: String(d.jti), exp: d.exp };
}
