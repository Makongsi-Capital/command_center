// Sambungan server-ke-server website DAARP Architect.
//  • KENDALI (Natara) ↔ DAARP dan TAJAMA ↔ DAARP: header x-maw-unit / x-maw-ts / x-maw-sig = hex HMAC-SHA256(kunci, `${ts}.${body}`).
//      Kunci: secret KUNCI_NK di DAARP = secret DAARP_KEY di KENDALI;  secret KUNCI_TJM di DAARP = secret DAARP_KEY di TAJAMA.
//      Unit → DAARP : /api/unit/gambar[/status|/tanggapan|/batal]   (x-maw-unit: NK | TJM)
//      DAARP → unit : /api/daarp/status  (x-maw-unit: DAARP) — kabar status permintaan & paket serah terima gambar.
const enc = new TextEncoder();
export async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const samaAman = (a, b) => a.length === b.length && ![...a].reduce((r, c, i) => r | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0);
export const jsonRes = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const JENDELA = 300;

export const UNIT = {
  NK: { nama: 'Natara (KENDALI)', url: (env) => env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev', kunci: (env) => env.KUNCI_NK, binding: 'UNIT_NK' },
  TJM: { nama: 'TAJAMA', url: (env) => env.TAJAMA_URL || 'https://tajama-website.tajama.workers.dev', kunci: (env) => env.KUNCI_TJM, binding: null },
};

// Baca & verifikasi permintaan masuk dari unit mana pun yang dikenal. Hasil { ok, unit, body } | { ok:false, res }
export async function bacaMasuk(env, request) {
  const unit = String(request.headers.get('x-maw-unit') || '');
  const k = UNIT[unit];
  const secret = k ? String(k.kunci(env) || '') : '';
  if (!k || !secret) return { ok: false, res: jsonRes({ ok: false, message: 'Unit belum tersambung ke Ruaka Studio.' }, 401) };
  const ts = Number(request.headers.get('x-maw-ts') || 0), sig = String(request.headers.get('x-maw-sig') || '');
  const raw = await request.text();
  if (raw.length > 500000) return { ok: false, res: jsonRes({ ok: false, message: 'Terlalu besar.' }, 413) };
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > JENDELA || !samaAman(await hmacHex(secret, `${ts}.${raw}`), sig)) return { ok: false, res: jsonRes({ ok: false, message: 'Tanda tangan tidak sah.' }, 401) };
  try { return { ok: true, unit, body: raw ? JSON.parse(raw) : {} }; } catch { return { ok: false, res: jsonRes({ ok: false, message: 'Isi bukan JSON.' }, 400) }; }
}

export async function panggil(env, ke, path, payload) {
  const k = UNIT[ke];
  const secret = k && String(k.kunci(env) || '');
  if (!secret) throw new Error(`Website Ruaka Studio belum tersambung ke ${k?.nama || ke}.`);
  const body = JSON.stringify(payload || {}), ts = String(Math.floor(Date.now() / 1000));
  const headers = { 'content-type': 'application/json', 'x-maw-unit': 'DAARP', 'x-maw-ts': ts, 'x-maw-sig': await hmacHex(secret, `${ts}.${body}`) };
  const url = k.url(env).replace(/\/+$/, '') + path;
  const svc = k.binding ? env[k.binding] : null;
  let r;
  try { r = svc && typeof svc.fetch === 'function' ? await svc.fetch(url, { method: 'POST', headers, body }) : await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) }); }
  catch (e) { throw new Error(`${k.nama} tidak dapat dihubungi: ${e?.message || e}`); }
  let d = {}; try { d = await r.json(); } catch { /* kosong */ }
  if (!r.ok || d.ok === false) throw new Error(d.message || d.pesan || d.error || `${k.nama} menjawab HTTP ${r.status}`);
  return d;
}

// Kirim lewat outbox: dicoba langsung, bila gagal diulang saat ada kunjungan berikutnya.
export async function kabari(env, ke, path, payload) {
  const r = await env.DB.prepare('INSERT INTO outbox (tujuan, path, body) VALUES (?, ?, ?)').bind(ke, path, JSON.stringify(payload)).run();
  try { await panggil(env, ke, path, payload); await env.DB.prepare("UPDATE outbox SET terkirim = datetime('now') WHERE id = ?").bind(r.meta.last_row_id).run(); return true; }
  catch (e) { await env.DB.prepare('UPDATE outbox SET percobaan = 1, galat = ? WHERE id = ?').bind(String(e.message || e).slice(0, 300), r.meta.last_row_id).run(); return false; }
}

export async function prosesOutbox(env, batas = 30) {
  const { results } = await env.DB.prepare('SELECT * FROM outbox WHERE terkirim IS NULL AND percobaan < 20 ORDER BY id LIMIT ?').bind(batas).all();
  for (const o of results) {
    try { await panggil(env, o.tujuan, o.path, JSON.parse(o.body)); await env.DB.prepare("UPDATE outbox SET terkirim = datetime('now') WHERE id = ?").bind(o.id).run(); }
    catch (e) { await env.DB.prepare('UPDATE outbox SET percobaan = percobaan + 1, galat = ? WHERE id = ?').bind(String(e.message || e).slice(0, 300), o.id).run(); }
  }
}
