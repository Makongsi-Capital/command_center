// MAW Group OS membaca ringkasan data dari website unit (baca saja).
// POST {app_url}/api/sipatuo/ringkasan, ditandatangani: x-sipatuo-ts + x-sipatuo-sig = hex HMAC(SSO_<KODE>, ts + "." + body).
// Hasil disimpan di cache Cloudflare 5 menit supaya dashboard cepat dan tidak membebani database unit.
import { kunciUnit, unitWebsite } from './sso.js';

const enc = new TextEncoder();
const UMUR_CACHE = 300;

async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const cacheKey = (kode) => new Request(`https://maw-group-os.cache/ringkasan/${kode}`);

// Hasil: { ok:true, data, waktu, dariCache } | { ok:false, pesan }
export async function ambilRingkasan(env, unit, { segarkan = false } = {}) {
  if (!unit?.app_url) return { ok: false, pesan: 'Website unit belum tersambung.' };
  const secret = kunciUnit(env, unit.kode);
  if (!secret) return { ok: false, pesan: 'Kunci sambungan belum dipasang.' };
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  if (cache && !segarkan) {
    const c = await cache.match(cacheKey(unit.kode));
    if (c) { const j = await c.json(); return { ok: true, data: j, waktu: j.generatedAt, dariCache: true }; }
  }
  const body = JSON.stringify({ dari: 'maw-group-os' });
  const ts = String(Math.floor(Date.now() / 1000));
  const svc = env[`UNIT_${unitWebsite(unit.kode)}`];
  const kirim = svc && typeof svc.fetch === 'function' ? (u, i) => svc.fetch(u, i) : fetch;
  try {
    const r = await kirim(`${unit.app_url.replace(/\/+$/, '')}/api/sipatuo/ringkasan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sipatuo-ts': ts, 'x-sipatuo-sig': await hmacHex(secret, `${ts}.${body}`) },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (r.status === 404) return { ok: false, pesan: 'Website unit belum menyediakan data untuk MAW Group OS.' };
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) return { ok: false, pesan: j?.message || `Website unit menjawab HTTP ${r.status}.` };
    if (cache) await cache.put(cacheKey(unit.kode), new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${UMUR_CACHE}` } }));
    return { ok: true, data: j, waktu: j.generatedAt, dariCache: false };
  } catch (e) {
    console.error('ringkasan unit gagal', JSON.stringify({ unit: unit.kode, pesan: e?.message }));
    return { ok: false, pesan: 'Website unit tidak bisa dihubungi.' };
  }
}

export async function semuaRingkasan(env, units, opsi) {
  // Unit yang menumpang (HRF di TJM) memakai jawaban unit pemilik website bila ikut dibaca — satu panggilan saja.
  const sendiri = units.filter((u) => unitWebsite(u.kode) === u.kode || !units.some((x) => x.kode === unitWebsite(u.kode)));
  const hasil = await Promise.all(sendiri.map((u) => ambilRingkasan(env, u, opsi)));
  const per = Object.fromEntries(sendiri.map((u, i) => [u.kode, hasil[i]]));
  for (const u of units) if (!per[u.kode]) per[u.kode] = per[unitWebsite(u.kode)];
  return per;
}

// Kirim tindakan Direksi ke website unit (ditandatangani dengan kunci yang sama dengan ringkasan).
export async function kirimKeUnit(env, unit, path, payload) {
  if (!unit?.app_url) return { ok: false, message: 'Website unit belum tersambung.' };
  const secret = kunciUnit(env, unit.kode);
  if (!secret) return { ok: false, message: 'Kunci sambungan belum dipasang.' };
  const body = JSON.stringify(payload), ts = String(Math.floor(Date.now() / 1000));
  const svc = env[`UNIT_${unitWebsite(unit.kode)}`];
  const kirim = svc && typeof svc.fetch === 'function' ? (u, i) => svc.fetch(u, i) : fetch;
  try {
    const r = await kirim(`${unit.app_url.replace(/\/+$/, '')}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sipatuo-ts': ts, 'x-sipatuo-sig': await hmacHex(secret, `${ts}.${body}`) }, body, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.ok) { try { if (typeof caches !== 'undefined') await caches.default.delete(cacheKey(unit.kode)); } catch {} }
    return j || { ok: false, message: `Website unit menjawab HTTP ${r.status}.` };
  } catch { return { ok: false, message: 'Website unit tidak bisa dihubungi.' }; }
}
