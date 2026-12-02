// Memeriksa username & password karyawan ke website unit (mis. KENDALI), server ke server.
// Karyawan cukup memakai satu password: password di website unitnya. MAW Group tidak menyimpan password itu.
// Permintaan ditandatangani dengan kunci SSO unit: x-sipatuo-sig = HMAC-SHA256(SSO_<KODE>, ts + "." + body) (hex).
import { kunciUnit } from './sso.js';

const enc = new TextEncoder();
async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Hasil: { ok:true, username, nama, jabatan } | { ok:false, status, pesan }
export async function cekLoginUnit(env, unit, username, password) {
  const secret = kunciUnit(env, unit.kode);
  if (!secret || !unit.app_url) return { ok: false, status: 0, pesan: 'tidak tersambung' };
  const body = JSON.stringify({ username, password });
  const ts = String(Math.floor(Date.now() / 1000));
  // Pakai Service Binding (env.UNIT_<KODE>) bila ada; fetch biasa untuk website di luar akun Cloudflare ini.
  const svc = env[`UNIT_${unit.kode}`];
  const kirim = svc && typeof svc.fetch === 'function' ? (u, init) => svc.fetch(u, init) : fetch;
  try {
    const r = await kirim(`${unit.app_url.replace(/\/+$/, '')}/api/sipatuo/verify-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sipatuo-ts': ts, 'x-sipatuo-sig': await hmacHex(secret, `${ts}.${body}`) },
      body,
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok && j.username) return { ok: true, username: String(j.username), nama: String(j.name || j.username), jabatan: String(j.jabatan || ''),
      unitLain: (Array.isArray(j.unitLain) ? j.unitLain : []).filter((x) => x && /^[A-Z]{2,6}$/.test(String(x.kode || ''))).slice(0, 5).map((x) => ({ kode: String(x.kode), jabatan: String(x.jabatan || '') })) };
    return { ok: false, status: r.status, pesan: String(j.message || '') };
  } catch (e) {
    return { ok: false, status: 0, pesan: 'website unit tidak bisa dihubungi' };
  }
}
