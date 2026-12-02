import { INDUK } from './config.js';
// Tiket masuk (SSO) dari MAW Group OS ke website unit.
// Format: <payload base64url>.<tanda tangan HMAC-SHA256 base64url>
// Payload: { v, iss:'sipatuo', aud:<kode unit>, sub:<username>, name, iat, exp, jti }
// Kunci rahasia per unit disimpan sebagai secret Worker: SSO_NK, SSO_TJM, SSO_BN, SSO_DAARP, SSO_ATI.
// Website unit menyimpan kunci yang sama (mis. SSO_SECRET) dan memverifikasi tiket — lihat docs/SSO.md.

export const UMUR_TIKET_DETIK = 60;

const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

// Kode unit pemilik website (HRF → TJM). Tiket SSO & kunci memakai unit pemilik website.
export const unitWebsite = (kode) => INDUK[kode]?.unit || kode;
export const kunciUnit = (env, kode) => env[`SSO_${unitWebsite(kode)}`] || null;

export async function buatTiket(secret, { unit, username, nama }) {
  const iat = Math.floor(Date.now() / 1000);
  const jti = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const payload = b64url(enc.encode(JSON.stringify({ v: 1, iss: 'sipatuo', aud: unit, sub: username, name: nama, iat, exp: iat + UMUR_TIKET_DETIK, jti })));
  return `${payload}.${b64url(await hmac(secret, payload))}`;
}
