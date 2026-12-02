// Sambungan TAJAMA Workspace ↔ MAW Group OS (dulu MAW Group).
// - GET  /sso?t=<tiket>               : masuk otomatis dari portal MAW Group OS (tiket HMAC, sekali pakai)
// - POST /api/sipatuo/verify-login    : MAW Group OS memeriksa username & password karyawan TAJAMA
// - POST /api/sipatuo/ringkasan       : ringkasan baca-saja untuk Group overview
// Kunci: secret SSO_SECRET di Worker TAJAMA = secret SSO_TJM di Worker maw-group.
const enc = new TextEncoder();
const dariB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const samaAman = (a, b) => a.length === b.length && ![...a].reduce((r, c, i) => r | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0);

async function verifikasiTiket(token, secret) {
  if (!secret) return { ok: false, alasan: 'Login dari MAW Group OS belum diaktifkan (secret SSO_SECRET kosong).' };
  if (!token || token.length > 2048 || token.split('.').length !== 2) return { ok: false, alasan: 'Tiket tidak valid.' };
  const [payload, sig] = token.split('.');
  let sah = false;
  try {
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    sah = await crypto.subtle.verify('HMAC', key, dariB64url(sig), enc.encode(payload));
  } catch { sah = false; }
  if (!sah) return { ok: false, alasan: 'Tanda tangan tiket tidak cocok.' };
  let d; try { d = JSON.parse(new TextDecoder().decode(dariB64url(payload))); } catch { return { ok: false, alasan: 'Isi tiket rusak.' }; }
  const now = Math.floor(Date.now() / 1000);
  if (d.v !== 1 || d.iss !== 'sipatuo' || d.aud !== 'TJM') return { ok: false, alasan: 'Tiket ini bukan untuk TAJAMA.' };
  if (typeof d.exp !== 'number' || d.exp + 30 < now || typeof d.iat !== 'number' || d.iat - 30 > now) return { ok: false, alasan: 'Tiket sudah kedaluwarsa. Masuk ulang dari MAW Group OS.' };
  if (!d.sub || !d.jti) return { ok: false, alasan: 'Tiket tidak lengkap.' };
  return { ok: true, username: String(d.sub), jti: String(d.jti), exp: d.exp };
}

async function bacaTertanda(env, req) {
  if (!env.SSO_SECRET) return { res: json({ ok: false, message: 'SSO belum dikonfigurasi.' }, 503) };
  const raw = await req.text();
  if (raw.length > 4000) return { res: json({ ok: false, message: 'Permintaan terlalu besar.' }, 413) };
  const ts = Number(req.headers.get('x-sipatuo-ts') || 0), sig = String(req.headers.get('x-sipatuo-sig') || '');
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 60) return { res: json({ ok: false, message: 'Waktu permintaan tidak valid.' }, 401) };
  if (!samaAman(await hmacHex(env.SSO_SECRET, `${ts}.${raw}`), sig)) return { res: json({ ok: false, message: 'Tanda tangan tidak cocok.' }, 401) };
  try { return { body: JSON.parse(raw || '{}') }; } catch { return { body: {} }; }
}

const JABATAN = { super_admin: 'Super Admin', head_bu: 'Head BU', komersial: 'Komersial', produksi: 'Koordinator Produksi', finance: 'Finance', manajemen: 'Manajemen', admin_tajama: 'Admin TAJAMA', herfee: 'Tim HERFEE' };
// Role TAJAMA yang juga mengurus HERFEE (unit HRF di MAW Group OS — website-nya menumpang di TAJAMA).
const ROLE_HERFEE = { super_admin: 'Head BU', head_bu: 'Head BU', herfee: 'Karyawan', manajemen: 'Karyawan' };
// Halaman tujuan setelah masuk dari MAW Group OS (?ke=...). Hanya nama menu yang dikenal.
const TUJUAN = { herfee: '/app/#/herfee' };

export function makeSipatuo({ hashPassword, safeEqual, audit, sessionCookie, ringkasHerfee, ringkasKeuangan }) {
  async function verifyLogin(req, env) {
    const v = await bacaTertanda(env, req); if (v.res) return v.res;
    const username = String(v.body.username || '').trim().slice(0, 60), password = String(v.body.password || '');
    if (!username || !password) return json({ ok: false, message: 'Username dan password wajib diisi.' }, 400);
    const u = await env.DB.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').bind(username).first();
    if (!u || !u.active || u.role === 'pic_natara') return json({ ok: false, message: 'Username atau password salah.' }, 401);
    const { hash } = await hashPassword(password, u.salt);
    if (!safeEqual(hash, u.pass_hash)) { await audit(env, null, 'login_gagal_sipatuo', 'users', u.id, null); return json({ ok: false, message: 'Username atau password salah.' }, 401); }
    await audit(env, u, 'login_sipatuo', 'users', u.id, null);
    return json({ ok: true, username: u.username, name: u.name, jabatan: JABATAN[u.role] || u.role, unitLain: ROLE_HERFEE[u.role] ? [{ kode: 'HRF', jabatan: ROLE_HERFEE[u.role] }] : [] });
  }

  async function ringkasan(req, env) {
    const v = await bacaTertanda(env, req); if (v.res) return v.res;
    const q = (s) => env.DB.prepare(s);
    const [opp, job, unit, dj] = await env.DB.batch([
      q("SELECT stage AS status, COUNT(*) AS n, COALESCE(SUM(value),0) AS nilai FROM opportunities GROUP BY stage"),
      q("SELECT status, COUNT(*) AS n FROM jobs GROUP BY status"),
      q("SELECT status, COUNT(*) AS n FROM unit_jobs GROUP BY status"),
      q(`SELECT j.number, o.project, o.client_name AS klien, j.status, j.contract_value AS nilai, j.progress, j.due_date,
          COALESCE((SELECT SUM(amount) FROM finance_entries f WHERE f.job_id = j.id AND f.kind = 'kas_masuk'), 0) AS diterima,
          CASE WHEN EXISTS (SELECT 1 FROM unit_jobs u WHERE u.job_id = j.id) THEN 'Natara' ELSE '' END AS sumber
        FROM jobs j LEFT JOIN opportunities o ON o.id = j.opp_id ORDER BY (j.status IN ('Lunas','Batal')), j.id DESC LIMIT 60`),
    ]);
    let herfee = null, keuangan = null;
    if (ringkasHerfee) { try { herfee = await ringkasHerfee(env); } catch (e) { console.error('ringkasan herfee', e?.message); } }
    if (ringkasKeuangan) { try { keuangan = await ringkasKeuangan(env); } catch (e) { console.error('ringkasan keuangan', e?.message); } }
    return json({ ok: true, unit: 'TJM', generatedAt: new Date().toISOString(), peluang: opp.results, pekerjaan: job.results, pekerjaanNatara: unit.results, daftarPekerjaan: dj.results, keuangan, herfee });
  }

  async function sso(req, env, url) {
    const gagal = (p) => new Response(`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Masuk dari MAW Group OS · TAJAMA</title>
      <body style="font-family:system-ui;max-width:460px;margin:60px auto;padding:0 16px"><h2>Tidak bisa masuk</h2><p style="color:#b42318">${esc(p)}</p><p><a href="/app/">Ke halaman masuk TAJAMA</a></p></body></html>`,
      { status: 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    const h = await verifikasiTiket(url.searchParams.get('t'), env.SSO_SECRET);
    if (!h.ok) return gagal(h.alasan);
    try { await env.DB.prepare('INSERT INTO sso_jti (jti, exp) VALUES (?, ?)').bind(h.jti, h.exp).run(); }
    catch (e) { return gagal(/UNIQUE/i.test(String(e?.message)) ? 'Tiket sudah dipakai. Masuk ulang dari MAW Group OS.' : 'Tiket tidak bisa diproses. Coba lagi.'); }
    await env.DB.prepare('DELETE FROM sso_jti WHERE exp < ?').bind(Math.floor(Date.now() / 1000) - 3600).run().catch(() => {});
    const u = await env.DB.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').bind(h.username).first();
    if (!u || !u.active || u.role === 'pic_natara') return gagal(`Username "${h.username}" belum terdaftar di TAJAMA. Minta Super Admin TAJAMA menambahkan akun dengan username yang sama.`);
    const token = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
    const days = 14;
    await env.DB.prepare('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)').bind(token, u.id, new Date(Date.now() + days * 864e5).toISOString()).run();
    await audit(env, u, 'login_sso', 'users', u.id, 'MAW Group OS');
    return new Response(null, { status: 303, headers: { Location: TUJUAN[url.searchParams.get('ke')] || '/app/', 'set-cookie': sessionCookie(token, days * 86400), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }

  return { verifyLogin, ringkasan, sso };
}
