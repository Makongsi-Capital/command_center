// Sambungan server-ke-server antara Bangun Nusa dan website unit (KENDALI, TAJAMA Workspace, website ATI).
//
// Setiap unit punya satu kunci rahasia bersama: secret KUNCI_<KODE> di Bangun Nusa = secret BANGUN_NUSA_KEY di website unit.
// Kedua arah ditandatangani dengan cara yang sama:
//   x-bn-unit: kode pengirim (NK / TJM / ATI saat unit → BN; "BN" saat BN → unit)
//   x-bn-ts:   detik Unix
//   x-bn-sig:  hex HMAC-SHA256(kunci, ts + "." + body)
// Permintaan ditolak bila beda waktu > 5 menit atau tanda tangan tidak cocok.

const enc = new TextEncoder();
const JENDELA_DETIK = 300;

export async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function samaAman(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

export const kunciUnit = (env, kode) => env[`KUNCI_${kode}`] || '';

// Hasil: { ok:true, unit, body, raw } | { ok:false, status, pesan }
export async function bacaPermintaanUnit(env, request) {
  const unit = String(request.headers.get('x-bn-unit') || '').toUpperCase();
  const ts = Number(request.headers.get('x-bn-ts') || 0);
  const sig = String(request.headers.get('x-bn-sig') || '');
  const raw = await request.text();
  if (raw.length > 100000) return { ok: false, status: 413, pesan: 'Permintaan terlalu besar.' };
  if (!/^[A-Z]{2,5}$/.test(unit)) return { ok: false, status: 401, pesan: 'Unit tidak dikenal.' };
  const secret = kunciUnit(env, unit);
  if (!secret) return { ok: false, status: 401, pesan: 'Unit belum tersambung ke Bangun Nusa.' };
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > JENDELA_DETIK) return { ok: false, status: 401, pesan: 'Waktu permintaan tidak valid.' };
  if (!samaAman(await hmacHex(secret, `${ts}.${raw}`), sig)) return { ok: false, status: 401, pesan: 'Tanda tangan tidak cocok.' };
  const u = await env.DB.prepare('SELECT * FROM units WHERE kode = ? AND aktif = 1').bind(unit).first();
  if (!u) return { ok: false, status: 403, pesan: 'Unit tidak aktif.' };
  let body;
  try { body = raw ? JSON.parse(raw) : {}; } catch { return { ok: false, status: 400, pesan: 'Isi permintaan bukan JSON.' }; }
  return { ok: true, unit: u, body, raw };
}

export const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// Kirim satu pemberitahuan ke website unit: POST {app_url}/api/bangun-nusa/status
export async function kirimKeUnit(env, kode, body) {
  const u = await env.DB.prepare('SELECT * FROM units WHERE kode = ?').bind(kode).first();
  const secret = kunciUnit(env, kode);
  if (!u?.app_url || !secret) return { ok: false, pesan: 'Website unit belum tersambung.' };
  const ts = String(Math.floor(Date.now() / 1000));
  const svc = env[`UNIT_${kode}`];
  const kirim = svc && typeof svc.fetch === 'function' ? (x, i) => svc.fetch(x, i) : fetch;
  try {
    const r = await kirim(`${u.app_url.replace(/\/+$/, '')}/api/bangun-nusa/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bn-unit': 'BN', 'x-bn-ts': ts, 'x-bn-sig': await hmacHex(secret, `${ts}.${body}`) },
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) return { ok: true };
    return { ok: false, pesan: `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, pesan: String(e?.message || e).slice(0, 200) };
  }
}

// Kirim semua pemberitahuan yang belum terkirim (dipanggil setelah aksi & oleh cron).
export async function prosesOutbox(env, batas = 20) {
  let rows = [];
  try {
    ({ results: rows } = await env.DB.prepare(
      'SELECT * FROM outbox WHERE terkirim IS NULL AND percobaan < 10 ORDER BY id LIMIT ?').bind(batas).all());
  } catch (e) { console.error('outbox baca gagal', e?.message); return; }
  for (const o of rows) {
    const h = await kirimKeUnit(env, o.unit_kode, o.body);
    try {
      if (h.ok) await env.DB.prepare("UPDATE outbox SET terkirim = datetime('now'), percobaan = percobaan + 1, galat = '' WHERE id = ?").bind(o.id).run();
      else await env.DB.prepare('UPDATE outbox SET percobaan = percobaan + 1, galat = ? WHERE id = ?').bind(h.pesan || '', o.id).run();
    } catch (e) { console.error('outbox tulis gagal', e?.message); }
  }
}
