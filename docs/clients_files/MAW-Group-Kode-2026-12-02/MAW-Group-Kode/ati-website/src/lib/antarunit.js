// Sambungan server-ke-server website ATI.
//  • KENDALI (Natara) ↔ ATI: header x-maw-unit / x-maw-ts / x-maw-sig = hex HMAC-SHA256(kunci, `${ts}.${body}`).
//      Kunci: secret KUNCI_NK di ATI = secret ATI_KEY di KENDALI.
//      KENDALI → ATI: /api/unit/permintaan[/status|/selesai|/batal]   (x-maw-unit: NK)
//      ATI → KENDALI: /api/ati/status, /api/ati/tukang, /api/ati/kehadiran, /api/ati/ekspor   (x-maw-unit: ATI)
//  • ATI ↔ Bangun Nusa: header x-bn-unit / x-bn-ts / x-bn-sig. Kunci: BANGUN_NUSA_KEY di ATI = KUNCI_ATI di Bangun Nusa.
//  Worker di akun Cloudflare yang sama memakai Service Binding (UNIT_NK, UNIT_BN) karena workers.dev tidak bisa saling fetch.

const enc = new TextEncoder();
const JENDELA = 300;

export async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function samaAman(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }

export const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const KONF = {
  NK: { url: (env) => env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev', kunci: (env) => env.KUNCI_NK, binding: 'UNIT_NK', h: ['x-maw-unit', 'x-maw-ts', 'x-maw-sig'] },
  BN: { url: (env) => env.BANGUN_NUSA_URL || 'https://bangun-nusa.natarakonstruksi.workers.dev', kunci: (env) => env.BANGUN_NUSA_KEY, binding: 'UNIT_BN', h: ['x-bn-unit', 'x-bn-ts', 'x-bn-sig'] },
};

// Baca & verifikasi permintaan masuk. dari = 'NK' | 'BN'. Hasil { ok, body } | { ok:false, res }
export async function bacaMasuk(env, request, dari) {
  const k = KONF[dari];
  const secret = k.kunci(env);
  if (!secret) return { ok: false, res: jsonRes({ ok: false, message: 'Integrasi belum dikonfigurasi.' }, 401) };
  const unit = request.headers.get(k.h[0]) || '', ts = Number(request.headers.get(k.h[1]) || 0), sig = request.headers.get(k.h[2]) || '';
  const raw = await request.text();
  if (raw.length > 500000) return { ok: false, res: jsonRes({ ok: false, message: 'Terlalu besar.' }, 413) };
  if (unit !== dari || !ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > JENDELA || !samaAman(await hmacHex(secret, `${ts}.${raw}`), sig)) return { ok: false, res: jsonRes({ ok: false, message: 'Tanda tangan tidak sah.' }, 401) };
  try { return { ok: true, body: raw ? JSON.parse(raw) : {} }; } catch { return { ok: false, res: jsonRes({ ok: false, message: 'Isi bukan JSON.' }, 400) }; }
}

// Panggil unit lain secara langsung (menunggu jawaban). Melempar Error bila gagal.
export async function panggil(env, ke, path, payload, { timeout = 15000 } = {}) {
  const k = KONF[ke];
  const secret = k.kunci(env);
  if (!secret) throw new Error(ke === 'NK' ? 'Website ATI belum tersambung ke KENDALI (secret KUNCI_NK belum diisi).' : 'Website ATI belum tersambung ke Bangun Nusa (secret BANGUN_NUSA_KEY belum diisi).');
  const body = JSON.stringify(payload || {}); const ts = String(Math.floor(Date.now() / 1000));
  const headers = { 'content-type': 'application/json', [k.h[0]]: 'ATI', [k.h[1]]: ts, [k.h[2]]: await hmacHex(secret, `${ts}.${body}`) };
  const url = String(k.url(env)).replace(/\/+$/, '') + path;
  const svc = env[k.binding];
  let r;
  try { r = svc && typeof svc.fetch === 'function' ? await svc.fetch(url, { method: 'POST', headers, body }) : await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(timeout) }); }
  catch (e) { throw new Error(`${ke === 'NK' ? 'KENDALI' : 'Bangun Nusa'} tidak dapat dihubungi: ${e?.message || e}`); }
  let d = {};
  try { d = await r.json(); } catch { /* kosong */ }
  if (!r.ok || d.ok === false) throw new Error(d.message || d.pesan || `${ke === 'NK' ? 'KENDALI' : 'Bangun Nusa'} menjawab HTTP ${r.status}`);
  return d;
}

// Kabar yang boleh tertunda: simpan di outbox lalu coba kirim sekarang.
export async function kabari(env, ke, path, payload) {
  const r = await env.DB.prepare('INSERT INTO outbox (tujuan, path, body) VALUES (?, ?, ?)').bind(ke, path, JSON.stringify(payload)).run();
  await kirimSatu(env, await env.DB.prepare('SELECT * FROM outbox WHERE id = ?').bind(r.meta.last_row_id).first());
}
async function kirimSatu(env, o) {
  if (!o || o.terkirim) return;
  try {
    await panggil(env, o.tujuan, o.path, JSON.parse(o.body));
    await env.DB.prepare("UPDATE outbox SET terkirim = datetime('now'), percobaan = percobaan + 1, galat = '' WHERE id = ?").bind(o.id).run();
  } catch (e) {
    await env.DB.prepare('UPDATE outbox SET percobaan = percobaan + 1, galat = ? WHERE id = ?').bind(String(e.message || e).slice(0, 300), o.id).run();
  }
}
export async function prosesOutbox(env, batas = 30) {
  const { results } = await env.DB.prepare('SELECT * FROM outbox WHERE terkirim IS NULL AND percobaan < 12 ORDER BY id LIMIT ?').bind(batas).all();
  for (const o of results) await kirimSatu(env, o);
}
