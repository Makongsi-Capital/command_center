// TAJAMA Workspace — Cloudflare Worker (API)
// Static files (public/) dilayani oleh Workers Assets; semua /api/* ditangani di sini.

const ROLES = {
  super_admin: 'Super Admin',
  head_bu: 'Head BU TAJAMA',
  komersial: 'Staf Komersial / Estimator',
  produksi: 'Koordinator Produksi & QC',
  finance: 'Finance',
  admin_tajama: 'Admin TAJAMA (Logistik)',
  herfee: 'Tim HERFEE',
  manajemen: 'Manajemen (lihat saja)',
};

const CATEGORIES = ['Interior & Furniture', 'Aluminium & Kaca', 'Stainless', 'Welding & Canopy', 'Sofa & Upholstery', 'Lainnya'];
const CHECKLIST = {
  harga: 'Harga terverifikasi',
  kapasitas: 'Kapasitas produksi terverifikasi',
  mutu: 'Standar mutu / sampel diperiksa',
  termin: 'Termin pembayaran disepakati',
  dokumentasi: 'Dokumentasi produk / izin konten',
  kesepakatan: 'Kesepakatan tertulis ditandatangani',
};
const DEFAULT_PROFILE = {
  name: 'TAJAMA Workspace',
  tagline: 'Manufaktur Hub — Research · Design · Manufacturing · Collaboration',
  about: 'TAJAMA adalah Manufaktur Hub. Kami mengubah kebutuhan menjadi solusi nyata melalui project solutions, produksi custom, jaringan mitra, pengembangan produk, dan pengalaman ruang yang hidup.',
  group: 'Made to Matter.',
  address: 'Patontongan, Kec. Mandai, Kab. Maros, Sulawesi Selatan',
  maps_url: '',
  phone: '',
  whatsapp: '',
  email: '',
  hours: 'Senin–Sabtu, 08.00–17.00 WITA',
};
const MAX_FILE = 10 * 1024 * 1024;
const ALLOWED_MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|application\/(vnd\.openxmlformats-officedocument\.(spreadsheetml\.sheet|wordprocessingml\.document)|msword|vnd\.ms-excel|zip|x-zip-compressed))$/;

import { STATIC } from './static.js';
import { makeIntegrasi } from './integrasi.js';
import { makeSipatuo } from './sipatuo.js';
import { makeDaarp } from './daarp.js';
import { makeHerfeeBisnis, HERFEE_BISNIS_TABLES } from './herfee-bisnis.js';
import { makeTagihanUnit, TU_TABLES } from './tagihan-unit.js';
function serveEmbedded(url) {
  let p = url.pathname;
  if (p.endsWith('/')) p += 'index.html';
  const f = STATIC[p];
  if (!f) return new Response('Tidak ditemukan', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const body = f.b64 ? Uint8Array.from(atob(f.body), (c) => c.charCodeAt(0)) : f.body;
  return new Response(body, { headers: { 'content-type': f.type, 'cache-control': p.endsWith('.html') ? 'no-cache' : 'public, max-age=3600' } });
}

// ---------- helpers ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg) => { throw new HttpError(400, msg); };
const forbid = (msg = 'Anda tidak memiliki akses untuk tindakan ini') => { throw new HttpError(403, msg); };
const notFound = (msg = 'Data tidak ditemukan') => { throw new HttpError(404, msg); };
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v, max = 2000) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const witaNow = () => new Date(Date.now() + 8 * 3600 * 1000);
const today = () => witaNow().toISOString().slice(0, 10);

async function all(env, sql, ...b) { return (await env.DB.prepare(sql).bind(...b).all()).results || []; }
async function one(env, sql, ...b) { return await env.DB.prepare(sql).bind(...b).first(); }
async function run(env, sql, ...b) { return await env.DB.prepare(sql).bind(...b).run(); }

async function nextNumber(env, type) {
  // Format: 001/PNW-TJM/XI/2026 — urut per jenis per tahun
  const d = witaNow();
  const year = d.getUTCFullYear();
  const key = `${type}-${year}`;
  await run(env, `INSERT INTO counters(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=value+1`, key);
  const row = await one(env, `SELECT value FROM counters WHERE key=?`, key);
  return `${String(row.value).padStart(3, '0')}/${type}-TJM/${ROMAN[d.getUTCMonth()]}/${year}`;
}
async function ticket(env, prefix) {
  const d = witaNow();
  const key = `${prefix}-${d.getUTCFullYear()}`;
  await run(env, `INSERT INTO counters(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=value+1`, key);
  const row = await one(env, `SELECT value FROM counters WHERE key=?`, key);
  return `${prefix}-${String(d.getUTCFullYear()).slice(2)}${String(row.value).padStart(4, '0')}`;
}
async function audit(env, user, action, entity, entityId, detail) {
  await run(env, `INSERT INTO audit_log(user_id,action,entity,entity_id,detail) VALUES(?,?,?,?,?)`, user ? user.id : null, action, entity, entityId ?? null, detail ? String(detail).slice(0, 1000) : null);
}
async function getSetting(env, key, fallback) {
  const r = await one(env, `SELECT value FROM settings WHERE key=?`, key);
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return fallback; }
}
async function setSetting(env, key, value) {
  await run(env, `INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, JSON.stringify(value));
}

// ---------- password & session ----------
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function hashPassword(password, saltB64) {
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function getCookie(req, name) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}
async function currentUser(req, env) {
  const token = getCookie(req, 'tjm_session');
  if (!token) return null;
  const row = await one(env, `SELECT u.id,u.username,u.name,u.role,u.email,u.phone,u.active,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?`, token);
  if (!row || !row.active || row.role === 'pic_natara' || new Date(row.expires_at) < new Date()) return null;
  return row;
}
function sessionCookie(token, maxAge) {
  return `tjm_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

// ---------- permissions ----------
const P = {
  viewAll: ['super_admin', 'head_bu', 'komersial', 'produksi', 'finance', 'manajemen'],
  oppCreate: ['super_admin', 'head_bu', 'komersial'],
  oppQualify: ['super_admin', 'komersial'],
  oppDecide: ['super_admin', 'head_bu'],
  quoteEdit: ['super_admin', 'komersial'],
  quoteApprove: ['super_admin', 'head_bu'],
  partnerEdit: ['super_admin', 'head_bu', 'komersial', 'produksi'],
  partnerReady: ['super_admin', 'head_bu'],
  jobOps: ['super_admin', 'produksi'],
  jobClose: ['super_admin', 'head_bu', 'finance'],
  finance: ['super_admin', 'finance'],
  financeView: ['super_admin', 'head_bu', 'finance', 'manajemen'],
  opexEdit: ['super_admin', 'head_bu', 'finance'],
  applications: ['super_admin', 'head_bu', 'komersial', 'produksi'],
  applicationsView: ['super_admin', 'head_bu', 'komersial', 'produksi', 'manajemen'],
  inquiries: ['super_admin', 'head_bu', 'komersial'],
  inquiriesView: ['super_admin', 'head_bu', 'komersial', 'manajemen'],
  kpiEdit: ['super_admin', 'head_bu'],
  settings: ['super_admin', 'head_bu'],
  users: ['super_admin'],
  tasksAssign: ['super_admin', 'head_bu'],
};
const need = (user, perm) => { if (!P[perm].includes(user.role)) forbid(); };
const has = (user, perm) => P[perm].includes(user.role);

// ---------- rate limit for public forms ----------
async function rateLimit(env, key, max, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const r = await one(env, `SELECT n, window_start FROM rate_limits WHERE k=?`, key);
  if (!r || now - r.window_start > windowSec) {
    await run(env, `INSERT INTO rate_limits(k,n,window_start) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=1, window_start=excluded.window_start`, key, now);
    return;
  }
  if (r.n >= max) throw new HttpError(429, 'Terlalu banyak pengiriman. Silakan coba lagi nanti.');
  await run(env, `UPDATE rate_limits SET n=n+1 WHERE k=?`, key);
}

// ---------- files ----------
async function saveFile(env, file, entity, entityId, label, userId) {
  if (!file || typeof file === 'string' || !file.size) return null;
  if (file.size > MAX_FILE) bad(`File "${file.name}" melebihi 10 MB`);
  const mime = file.type || 'application/octet-stream';
  if (!ALLOWED_MIME.test(mime)) bad(`Jenis file "${file.name}" tidak didukung (PDF, gambar, Word, Excel, ZIP)`);
  const key = `${entity}/${entityId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${(file.name || 'file').replace(/[^\w.\-]+/g, '_').slice(-80)}`;
  if (env.FILES) await env.FILES.put(key, file.stream(), { httpMetadata: { contentType: mime } });
  else if (env.FILES_KV) await env.FILES_KV.put(key, await file.arrayBuffer());
  else bad('Penyimpanan file belum dikonfigurasi');
  const r = await run(env, `INSERT INTO attachments(r2_key,name,mime,size,entity,entity_id,label,uploaded_by) VALUES(?,?,?,?,?,?,?,?)`, key, file.name, mime, file.size, entity, entityId, label || null, userId || null);
  return r.meta.last_row_id;
}
const attachmentsOf = (env, entity, id) => all(env, `SELECT a.id,a.name,a.mime,a.size,a.label,a.created_at,a.uploaded_by,u.name AS by_name FROM attachments a LEFT JOIN users u ON u.id=a.uploaded_by WHERE entity=? AND entity_id=? ORDER BY a.id`, entity, id);
const logOf = (env, entity, id) => all(env, `SELECT l.action,l.detail,l.created_at,u.name AS by_name FROM audit_log l LEFT JOIN users u ON u.id=l.user_id WHERE entity=? AND entity_id=? ORDER BY l.id DESC LIMIT 100`, entity, id);

// ======================================================================
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) {
      if (url.pathname === '/app') return Response.redirect(url.origin + '/app/', 301);
      if (url.pathname === '/sso' && req.method === 'GET') { await ensureSchema(env); return SIP.sso(req, env, url); }
      if (env.ASSETS) return env.ASSETS.fetch(req);
      return serveEmbedded(url);
    }
    try {
      return await route(req, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Terjadi kesalahan pada server: ' + (e.message || e) }, 500);
    }
  },
  // Cron: kirim ulang kabar ke KENDALI / Bangun Nusa yang tertunda.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(INT.prosesOutbox(env).catch((e) => console.error('outbox', e)));
    ctx.waitUntil(TU.prosesOutbox(env).catch((e) => console.error('tu outbox', e)));
  },
};

async function body(req) {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('application/json')) { try { return await req.json(); } catch { bad('Format data tidak valid'); } }
  return {};
}

// Tabel tambahan dibuat otomatis (idempoten) agar update tidak perlu menjalankan SQL manual
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS job_links (job_id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS client_visible (kind TEXT NOT NULL, ref_id INTEGER NOT NULL, PRIMARY KEY (kind, ref_id))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ticket TEXT, name TEXT, org TEXT, contact TEXT, interest TEXT, field TEXT, assets TEXT, idea TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'Baru', review_note TEXT, reviewed_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sso_jti (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS drawing_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE, job_id INTEGER, title TEXT NOT NULL, jenis TEXT, uraian TEXT, needed_date TEXT, ref_link TEXT, status TEXT NOT NULL DEFAULT 'Draft', daarp TEXT, sent_at TEXT, history TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS herfee_items (kind TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (kind, key))`),
    ...HERFEE_BISNIS_TABLES.map((x) => env.DB.prepare(x)),
    ...TU_TABLES.map((x) => env.DB.prepare(x)),
  ]);
  schemaReady = true;
}
const TOKEN_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => TOKEN_ABC[b % TOKEN_ABC.length]).join('');
async function ensureJobLink(env, jobId, regenerate) {
  const cur = await one(env, `SELECT * FROM job_links WHERE job_id=?`, jobId);
  if (cur && !regenerate) return cur;
  const token = newToken();
  if (cur) await run(env, `UPDATE job_links SET token=?, active=1 WHERE job_id=?`, token, jobId);
  else await run(env, `INSERT INTO job_links(job_id,token) VALUES(?,?)`, jobId, token);
  return { job_id: jobId, token, active: 1 };
}
const setVisible = (env, kind, id, on) => on ? run(env, `INSERT OR IGNORE INTO client_visible(kind,ref_id) VALUES(?,?)`, kind, id) : run(env, `DELETE FROM client_visible WHERE kind=? AND ref_id=?`, kind, id);
const CLIENT_STEPS = ['Persiapan', 'Produksi', 'Pemeriksaan mutu', 'Serah terima', 'Selesai'];
const clientStage = (s) => ({ Persiapan: 0, Produksi: 1, QC: 2, 'Siap BAST': 2, BAST: 3, Ditagih: 3, Lunas: 3, Selesai: 4 }[s] ?? 0);

async function publicProgress(req, env, seg) {
  await rateLimit(env, 'progress:' + (req.headers.get('cf-connecting-ip') || 'x'), 600, 3600);
  const code = String(seg[2] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const link = code.length === 10 ? await one(env, `SELECT * FROM job_links WHERE token=? AND active=1`, code) : null;
  if (!link) notFound('Kode pantau tidak ditemukan atau sudah tidak aktif. Hubungi tim TAJAMA.');
  const j = await one(env, `SELECT j.id,j.status,j.progress,j.start_date,j.due_date,j.client_spk_no,j.updated_at,o.project,o.client_name,o.category FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.id=?`, link.job_id);
  if (!j) notFound();
  if (seg[3] === 'file') {
    const a = await one(env, `SELECT a.* FROM attachments a JOIN client_visible v ON v.kind='file' AND v.ref_id=a.id WHERE a.id=? AND a.entity='job' AND a.entity_id=?`, Number(seg[4]), j.id);
    if (!a) notFound();
    const obj = env.FILES ? await env.FILES.get(a.r2_key) : env.FILES_KV ? await env.FILES_KV.get(a.r2_key, { type: 'stream' }) : null;
    if (!obj) notFound();
    return new Response(env.FILES ? obj.body : obj, { headers: { 'content-type': a.mime || 'application/octet-stream', 'content-disposition': `inline; filename="${(a.name || 'file').replace(/"/g, '')}"`, 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' } });
  }
  const ups = await all(env, `SELECT u.id,u.kind,u.progress,u.result,u.note,u.created_at,(SELECT 1 FROM client_visible v WHERE v.kind='update' AND v.ref_id=u.id) vis FROM job_updates u WHERE job_id=? ORDER BY u.id DESC`, j.id);
  const timeline = [];
  let qcShown = false;
  for (const u of ups) {
    if (u.kind === 'qc' && u.result !== 'Lolos') continue;
    if (u.kind === 'ajukan_qc') { if (qcShown) continue; qcShown = true; } // revisi QC tidak terlihat oleh klien
    const text = { mulai: 'Produksi dimulai', progres: `Progres ${u.progress}%`, ajukan_qc: 'Masuk pemeriksaan mutu', qc: 'Lolos pemeriksaan mutu', bast: 'Serah terima pekerjaan' }[u.kind];
    if (!text) continue;
    timeline.push({ text, note: u.vis && u.kind === 'progres' ? u.note : null, at: u.created_at });
  }
  const photos = await all(env, `SELECT a.id,a.name,a.mime,a.label,a.created_at FROM attachments a JOIN client_visible v ON v.kind='file' AND v.ref_id=a.id WHERE a.entity='job' AND a.entity_id=? ORDER BY a.id DESC`, j.id);
  const profile = { ...DEFAULT_PROFILE, ...(await getSetting(env, 'public_profile', {})) };
  return json({
    project: j.project, client: j.client_name, category: j.category, spk: j.client_spk_no, start: j.start_date, due: j.due_date,
    status: CLIENT_STEPS[clientStage(j.status)], step: clientStage(j.status), steps: CLIENT_STEPS, progress: j.status === 'Persiapan' ? 0 : ['QC', 'Siap BAST', 'BAST', 'Ditagih', 'Lunas', 'Selesai'].includes(j.status) ? 100 : j.progress,
    updated_at: j.updated_at, timeline, photos, contact: { name: profile.name, whatsapp: profile.whatsapp, phone: profile.phone, email: profile.email },
  });
}

async function route(req, env, url) {
  await ensureSchema(env);
  const path = url.pathname.replace(/\/+$/, '');
  const m = req.method;
  const seg = path.split('/').slice(2); // after /api

  // ---------------- PUBLIC ----------------
  if (seg[0] === 'public') {
    if (seg[1] === 'profile' && m === 'GET') {
      const profile = { ...DEFAULT_PROFILE, ...(await getSetting(env, 'public_profile', {})) };
      const imgs = await all(env, `SELECT label, MAX(id) id FROM attachments WHERE entity='site' GROUP BY label`);
      return json({ profile, categories: CATEGORIES, images: Object.fromEntries(imgs.map((x) => [x.label, `/api/public/image/${x.label}?v=${x.id}`])) });
    }
    if (seg[1] === 'progress' && m === 'GET') return publicProgress(req, env, seg);
    if (seg[1] === 'collab' && m === 'POST') return publicCollab(req, env);
    if (seg[1] === 'image' && m === 'GET') {
      const slot = String(seg[2] || '');
      if (!SITE_IMAGES[slot]) notFound();
      const a = await one(env, `SELECT * FROM attachments WHERE entity='site' AND label=? ORDER BY id DESC LIMIT 1`, slot);
      if (!a) notFound();
      const obj = env.FILES ? await env.FILES.get(a.r2_key) : env.FILES_KV ? await env.FILES_KV.get(a.r2_key, { type: 'stream' }) : null;
      if (!obj) notFound();
      return new Response(env.FILES ? obj.body : obj, { headers: { 'content-type': a.mime, 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
    }
    if ((seg[1] === 'partner-application' || seg[1] === 'client-inquiry') && m === 'POST') return publicForm(req, env, seg[1]);
    if (seg[1] === 'status' && m === 'GET') {
      const t = (str(url.searchParams.get('ticket'), 30) || '').toUpperCase(), raw = String(url.searchParams.get('phone') || url.searchParams.get('contact') || '').trim().toLowerCase(), ph = raw.replace(/\D/g, '');
      if (!t || (ph.length < 6 && !raw.includes('@'))) bad('Isi nomor tiket dan kontak (telepon/email) yang didaftarkan');
      await rateLimit(env, 'status:' + (req.headers.get('cf-connecting-ip') || 'x'), 30, 3600);
      let r;
      if (t.startsWith('MTR') || t.startsWith('KRJ')) r = await one(env, `SELECT ticket,company,status,created_at,phone,email FROM ${t.startsWith('MTR') ? 'partner_applications' : 'client_inquiries'} WHERE ticket=?`, t);
      else { const l = await one(env, `SELECT ticket,COALESCE(org,name) company,status,created_at,contact FROM leads WHERE ticket=?`, t); if (l) r = { ...l, phone: l.contact, email: l.contact }; }
      const match = r && ((ph.length >= 6 && String(r.phone || '').replace(/\D/g, '').endsWith(ph.slice(-6))) || (raw.includes('@') && String(r.email || '').toLowerCase() === raw));
      if (!match) notFound('Tiket tidak ditemukan. Periksa kembali nomor tiket dan kontak.');
      return json({ ticket: r.ticket, company: r.company, status: r.status, created_at: r.created_at });
    }
    notFound();
  }

  // ---------------- INTEGRASI ANTAR UNIT (tanpa login, wajib tanda tangan) ----------------
  if (seg[0] === 'unit' && seg[1] === 'pekerjaan') return INT.unitApi(req, env, seg);
  if (seg[0] === 'tagihan-unit' && !seg[1] && m === 'POST' && (req.headers.get('x-maw-unit') || req.headers.get('x-bn-unit'))) return TU.terima(req, env);
  // MAW Group OS (login satu pintu & ringkasan grup)
  if (seg[0] === 'sipatuo' && seg[1] === 'verify-login' && m === 'POST') return SIP.verifyLogin(req, env);
  if (seg[0] === 'sipatuo' && seg[1] === 'ringkasan' && m === 'POST') return SIP.ringkasan(req, env);
  if (seg[0] === 'bangun-nusa' && seg[1] === 'status' && m === 'POST') return INT.bnStatus(req, env);
  if (seg[0] === 'daarp' && seg[1] === 'status' && m === 'POST') return DA.status(req, env);

  // ---------------- SETUP / AUTH ----------------
  if (seg[0] === 'setup') {
    const count = (await one(env, `SELECT COUNT(*) c FROM users`)).c;
    if (m === 'GET') return json({ needsSetup: count === 0 });
    if (m === 'POST') {
      if (count > 0) forbid('Sistem sudah memiliki pengguna');
      const b = await body(req);
      if (!env.SETUP_CODE || b.setup_code !== env.SETUP_CODE) forbid('Kode setup salah');
      const u = await createUser(env, { ...b, role: 'super_admin' });
      await audit(env, { id: u }, 'setup', 'users', u, 'Super Admin pertama dibuat');
      return json({ ok: true });
    }
  }
  if (seg[0] === 'login' && m === 'POST') {
    const b = await body(req);
    const ip = req.headers.get('cf-connecting-ip') || 'x';
    await rateLimit(env, 'login:' + ip, 20, 900);
    const u = await one(env, `SELECT * FROM users WHERE username=? COLLATE NOCASE`, str(b.username, 60) || '');
    if (!u || !u.active) bad('Username atau password salah');
    if (u.role === 'pic_natara') bad('Akun PIC Natara sudah tidak dipakai. Pekerjaan Natara untuk TAJAMA diajukan lewat KENDALI (PR / Vendor → Ke TAJAMA).');
    const { hash } = await hashPassword(String(b.password || ''), u.salt);
    if (!safeEqual(hash, u.pass_hash)) bad('Username atau password salah');
    const token = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
    const days = 14;
    await run(env, `DELETE FROM sessions WHERE user_id=? AND expires_at < datetime('now')`, u.id);
    await run(env, `INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)`, token, u.id, new Date(Date.now() + days * 864e5).toISOString());
    await audit(env, u, 'login', 'users', u.id, null);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token, days * 86400) });
  }
  if (seg[0] === 'logout' && m === 'POST') {
    const token = getCookie(req, 'tjm_session');
    if (token) await run(env, `DELETE FROM sessions WHERE token=?`, token);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
  }

  // ---------------- INTERNAL (login required) ----------------
  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Sesi berakhir, silakan login kembali');
  if (m !== 'GET' && req.headers.get('x-tjm') !== '1') forbid('Permintaan ditolak');

  if (user.role === 'herfee' && !['me', 'meta', 'inbox', 'tasks', 'herfee', 'attachments', 'files', 'users', 'kpi'].includes(seg[0])) forbid();
  switch (seg[0]) {
    case 'me': return meRoute(req, env, user, seg, m);
    case 'meta': return json({ roles: ROLES, categories: CATEGORIES, checklist: CHECKLIST, marginMin: await getSetting(env, 'margin_min', 15) });
    case 'dashboard': return json(await dashboard(env, user));
    case 'inbox': return json(await inbox(env, user));
    case 'opportunities': return oppRoute(req, env, user, seg, m, url);
    case 'quotes': return quoteRoute(req, env, user, seg, m);
    case 'partners': return partnerRoute(req, env, user, seg, m);
    case 'jobs': return jobRoute(req, env, user, seg, m);
    case 'material': return INT.mrRoute(req, env, user, seg, m);
    case 'gambar': return DA.route(req, env, user, seg, m);
    case 'finance': return financeRoute(req, env, user, seg, m);
    case 'tagihan-unit': return TU.route(req, env, user, seg, m);
    case 'applications': return applicationRoute(req, env, user, seg, m);
    case 'inquiries': return inquiryRoute(req, env, user, seg, m);
    case 'attachments': return attachmentRoute(req, env, user, seg, m);
    case 'files': return fileRoute(req, env, user, seg, m);
    case 'tasks': return taskRoute(req, env, user, seg, m);
    case 'kpi': return kpiRoute(req, env, user, seg, m, url);
    case 'settings': return settingsRoute(req, env, user, seg, m);
    case 'users': return userRoute(req, env, user, seg, m);
    case 'audit': need(user, 'users'); return json(await all(env, `SELECT l.*,u.name AS by_name FROM audit_log l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 300`));
    case 'import-legacy': return importLegacy(req, env, user);
    case 'leads': return leadRoute(req, env, user, seg, m);
    case 'herfee': return ['penjualan', 'klien', 'pesanan'].includes(seg[1]) ? HB.route(req, env, user, seg, m, url) : herfeeRoute(req, env, user, seg, m);
    case 'export': return exportAll(env, user);
  }
  notFound();
}

// ---------------- public forms ----------------
async function publicForm(req, env, kind) {
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  await rateLimit(env, 'form:' + ip, num(env.FORM_LIMIT) || 6, 3600);
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('multipart/form-data')) bad('Format pengiriman tidak valid');
  const fd = await req.formData();
  if (fd.get('website')) return json({ ok: true, ticket: 'OK' }); // honeypot
  const elapsed = Date.now() - num(fd.get('t0'));
  if (!fd.get('t0') || elapsed < 4000) bad('Mohon isi formulir dengan lengkap terlebih dahulu');
  if (fd.get('consent') !== 'ya') bad('Mohon setujui pernyataan kebenaran data');
  const g = (k, max) => str(fd.get(k), max);
  const cats = fd.getAll('categories').map((x) => String(x)).filter((x) => CATEGORIES.includes(x)).join(', ');
  const phone = g('phone', 30);
  if (!phone || phone.replace(/\D/g, '').length < 9) bad('Nomor telepon/WhatsApp tidak valid');
  const email = g('email', 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('Format email tidak valid');
  const files = fd.getAll('files').filter((f) => typeof f !== 'string' && f.size);
  if (files.length > 5) bad('Maksimal 5 lampiran');
  for (const f of files) { if (f.size > MAX_FILE) bad(`File "${f.name}" melebihi 10 MB`); if (!ALLOWED_MIME.test(f.type || '')) bad(`Jenis file "${f.name}" tidak didukung`); }

  let id, tk, entity;
  if (kind === 'partner-application') {
    if (!g('company', 150) || !g('contact_person', 100)) bad('Nama usaha dan nama kontak wajib diisi');
    if (!cats) bad('Pilih minimal satu bidang keahlian');
    tk = await ticket(env, 'MTR');
    const r = await run(env, `INSERT INTO partner_applications(ticket,company,owner_name,contact_person,phone,email,address,city,categories,capacity,experience,workforce,equipment,legal_docs,portfolio_url,message) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tk, g('company', 150), g('owner_name', 100), g('contact_person', 100), phone, email, g('address', 300), g('city', 80), cats, g('capacity', 500), g('experience', 1500), g('workforce', 100), g('equipment', 1000), fd.getAll('legal_docs').map(String).join(', ').slice(0, 300) || null, g('portfolio_url', 300), g('message', 2000));
    id = r.meta.last_row_id; entity = 'application';
  } else {
    if (!g('company', 150) || !g('contact_person', 100) || !g('project_name', 200)) bad('Nama perusahaan, kontak, dan nama proyek wajib diisi');
    if (!cats) bad('Pilih minimal satu jenis pekerjaan');
    tk = await ticket(env, 'KRJ');
    const r = await run(env, `INSERT INTO client_inquiries(ticket,company,contact_person,position,phone,email,company_type,project_name,project_location,categories,scope,volume,budget,target_start,target_finish,docs_available,message) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      tk, g('company', 150), g('contact_person', 100), g('position', 100), phone, email, g('company_type', 80), g('project_name', 200), g('project_location', 200), cats, g('scope', 2000), g('volume', 500), g('budget', 100), g('target_start', 20), g('target_finish', 20), fd.getAll('docs_available').map(String).join(', ').slice(0, 300) || null, g('message', 2000));
    id = r.meta.last_row_id; entity = 'inquiry';
  }
  for (const f of files) await saveFile(env, f, entity, id, 'Lampiran formulir', null);
  await audit(env, null, 'form_masuk', entity, id, `Formulir umum ${tk}`);
  return json({ ok: true, ticket: tk });
}

// ---------------- me ----------------
async function meRoute(req, env, user, seg, m) {
  if (seg[1] === 'password' && m === 'POST') {
    const b = await body(req);
    const u = await one(env, `SELECT * FROM users WHERE id=?`, user.id);
    const { hash } = await hashPassword(String(b.old_password || ''), u.salt);
    if (!safeEqual(hash, u.pass_hash)) bad('Password lama salah');
    if (String(b.new_password || '').length < 8) bad('Password baru minimal 8 karakter');
    const h = await hashPassword(String(b.new_password));
    await run(env, `UPDATE users SET pass_hash=?, salt=? WHERE id=?`, h.hash, h.salt, user.id);
    await audit(env, user, 'ganti_password', 'users', user.id, null);
    return json({ ok: true });
  }
  return json({ id: user.id, username: user.username, name: user.name, role: user.role, roleLabel: ROLES[user.role] });
}

// ---------------- dashboard & inbox ----------------
async function dashboard(env, user) {
  const own = user.role === 'pic_natara';
  const where = own ? `WHERE submitted_by=${user.id}` : '';
  const opps = await all(env, `SELECT id,code,project,category,value,margin_est,stage,start_date FROM opportunities ${where} ORDER BY id DESC`);
  const activeStages = ['Diajukan', 'Menunggu Go/No-Go', 'Penawaran'];
  const active = opps.filter((o) => activeStages.includes(o.stage));
  const res = {
    opp: {
      active: active.length,
      pipelineValue: active.reduce((s, o) => s + num(o.value), 0),
      potentialMargin: active.reduce((s, o) => s + num(o.value) * num(o.margin_est) / 100, 0),
      won: opps.filter((o) => ['Menang/SPK', 'Selesai'].includes(o.stage)).length,
      byStage: Object.entries(opps.reduce((a, o) => ((a[o.stage] = (a[o.stage] || 0) + 1), a), {})),
      top: active.slice().sort((a, b) => num(b.value) - num(a.value)).slice(0, 6),
    },
  };
  if (own) return res;
  res.partners = {
    ready: (await one(env, `SELECT COUNT(*) c FROM partners WHERE status='Siap komersial'`)).c,
    total: (await one(env, `SELECT COUNT(*) c FROM partners WHERE status!='Tidak aktif'`)).c,
  };
  res.jobs = await all(env, `SELECT j.id,j.number,j.status,j.progress,j.contract_value,o.project,p.name AS partner FROM jobs j JOIN opportunities o ON o.id=j.opp_id LEFT JOIN partners p ON p.id=j.partner_id WHERE j.status!='Selesai' ORDER BY j.id DESC LIMIT 8`);
  res.newForms = {
    partners: (await one(env, `SELECT COUNT(*) c FROM partner_applications WHERE status='Baru'`)).c,
    clients: (await one(env, `SELECT COUNT(*) c FROM client_inquiries WHERE status='Baru'`)).c,
  };
  if (has(user, 'financeView')) res.finance = await financeSummary(env);
  return res;
}

async function inbox(env, user) {
  const r = user.role, items = [];
  const add = (rows, type, text, link) => rows.forEach((x) => items.push({ type, text: text(x), link: link(x), date: x.updated_at || x.created_at }));
  const is = (...roles) => roles.includes(r) || r === 'super_admin';
  if (is('komersial')) {
    add(await all(env, `SELECT id,code,project,updated_at FROM opportunities WHERE stage='Diajukan'`), 'Kualifikasi peluang', (x) => `${x.code} · ${x.project}`, (x) => `#/peluang/${x.id}`);
    add(await all(env, `SELECT o.id,o.code,o.project,o.updated_at FROM opportunities o WHERE stage='Penawaran' AND NOT EXISTS(SELECT 1 FROM quotes q WHERE q.opp_id=o.id)`), 'Susun penawaran', (x) => `${x.code} · ${x.project}`, (x) => `#/peluang/${x.id}`);
    add(await all(env, `SELECT q.id,q.opp_id,q.status,o.project,q.updated_at FROM quotes q JOIN opportunities o ON o.id=q.opp_id WHERE q.status IN ('Draft','Revisi')`), 'Lengkapi penawaran', (x) => `${x.project} (${x.status})`, (x) => `#/peluang/${x.opp_id}`);
    add(await all(env, `SELECT q.id,q.opp_id,q.number,o.project,q.updated_at FROM quotes q JOIN opportunities o ON o.id=q.opp_id WHERE q.status='Disetujui'`), 'Kirim penawaran ke klien', (x) => `${x.number} · ${x.project}`, (x) => `#/peluang/${x.opp_id}`);
    add(await all(env, `SELECT q.id,q.opp_id,q.number,o.project,q.updated_at FROM quotes q JOIN opportunities o ON o.id=q.opp_id WHERE q.status='Terkirim'`), 'Catat hasil penawaran', (x) => `${x.number} · ${x.project}`, (x) => `#/peluang/${x.opp_id}`);
  }
  if (is('komersial', 'head_bu')) add(await all(env, `SELECT id,ticket,company,project_name,created_at FROM client_inquiries WHERE status IN ('Baru','Ditinjau')`), 'Permintaan kerja sama baru', (x) => `${x.ticket} · ${x.company} — ${x.project_name}`, () => `#/permintaan`);
  if (is('head_bu')) {
    add(await all(env, `SELECT id,code,project,updated_at FROM opportunities WHERE stage='Menunggu Go/No-Go'`), 'Keputusan Go/No-Go', (x) => `${x.code} · ${x.project}`, (x) => `#/peluang/${x.id}`);
    add(await all(env, `SELECT q.id,q.opp_id,o.project,q.margin_pct,q.updated_at FROM quotes q JOIN opportunities o ON o.id=q.opp_id WHERE q.status='Menunggu ACC'`), 'ACC harga penawaran', (x) => `${x.project} · margin ${num(x.margin_pct).toFixed(1)}%`, (x) => `#/peluang/${x.opp_id}`);
    const ps = await all(env, `SELECT id,name,checklist,updated_at FROM partners WHERE status='Verifikasi'`);
    add(ps.filter((p) => { try { const c = JSON.parse(p.checklist || '{}'); return Object.keys(CHECKLIST).every((k) => c[k]); } catch { return false; } }), 'Tetapkan mitra siap komersial', (x) => x.name, (x) => `#/mitra/${x.id}`);
  }
  if (is('produksi')) {
    add(await all(env, `SELECT id,ticket,company,created_at FROM partner_applications WHERE status IN ('Baru','Ditinjau')`), 'Pendaftaran mitra baru', (x) => `${x.ticket} · ${x.company}`, () => `#/pendaftaran`);
    add(await all(env, `SELECT id,name,status,updated_at FROM partners WHERE status IN ('Prospek','Verifikasi')`), 'Verifikasi mitra', (x) => `${x.name} (${x.status})`, (x) => `#/mitra/${x.id}`);
    add(await all(env, `SELECT j.id,j.number,j.status,o.project,j.updated_at FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status IN ('Persiapan','Produksi','QC','Siap BAST')`), 'Kendalikan produksi', (x) => `${x.number} · ${x.project} (${x.status})`, (x) => `#/pekerjaan/${x.id}`);
  }
  if (is('finance')) {
    add(await all(env, `SELECT j.id,j.number,o.project,j.updated_at FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status='BAST'`), 'Terbitkan tagihan', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
    add(await all(env, `SELECT j.id,j.number,o.project,j.updated_at FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status='Ditagih'`), 'Pantau penerimaan kas', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
    add(await all(env, `SELECT j.id,j.number,o.project,j.partner_cost,j.updated_at,(SELECT COALESCE(SUM(amount),0) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='bayar_mitra') paid FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status IN ('Lunas','Ditagih','BAST') AND j.partner_cost>0`).then((rs) => rs.filter((x) => x.paid < x.partner_cost)), 'Pembayaran mitra belum lunas', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
  }
  if (is('head_bu', 'finance')) add(await all(env, `SELECT j.id,j.number,o.project,j.updated_at FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status='Lunas'`), 'Tutup pekerjaan (lunas)', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
  if (r === 'pic_natara') add(await all(env, `SELECT id,code,project,stage,updated_at FROM opportunities WHERE submitted_by=? AND stage IN ('No-Go','Perlu info')`, user.id), 'Tanggapan atas paket Anda', (x) => `${x.code} · ${x.project} (${x.stage})`, (x) => `#/peluang/${x.id}`);
  if (HERFEE_EDIT.includes(r)) {
    const st = await herfeeState(env);
    st.tasks.filter((t) => t.status !== 'Selesai' && t.pic_id === user.id).forEach((t) => items.push({ type: 'Tugas HERFEE', text: `${t.id} · ${t.title} (${t.gate}/${t.week})`, link: '#/herfee/backlog', date: t.updated_at }));
    if (['head_bu', 'super_admin'].includes(r)) st.validations.filter((v) => !v.passed && v.evidence).forEach((v) => items.push({ type: 'Sahkan validasi HERFEE', text: v.area, link: '#/herfee/validasi', date: v.updated_at }));
  }
  if (is('head_bu')) add(await all(env, `SELECT id,ticket,kind,COALESCE(org,name) who,created_at FROM leads WHERE status='Baru'`), 'Minat investor / kolaborasi produk', (x) => `${x.ticket} · ${x.who}`, () => `#/kolaborasi`);
  else if (r === 'komersial') add(await all(env, `SELECT id,ticket,COALESCE(org,name) who,created_at FROM leads WHERE status='Baru' AND kind='produk'`), 'Kolaborasi produk baru', (x) => `${x.ticket} · ${x.who}`, () => `#/kolaborasi`);
  await INT.inboxItems(env, user, add, is);
  const tasks = await all(env, `SELECT t.*,u.name AS creator FROM tasks t LEFT JOIN users u ON u.id=t.created_by WHERE assignee_id=? AND done=0 ORDER BY due_date IS NULL, due_date`, user.id);
  return { items, tasks };
}

// ---------------- opportunities ----------------
const OPP_FIELDS = ['project', 'category', 'scope', 'source', 'client_name', 'value', 'margin_est', 'start_date', 'vendor_status', 'docs_available', 'pic', 'notes'];
function oppValues(b) {
  return OPP_FIELDS.map((k) => (['value', 'margin_est'].includes(k) ? num(b[k]) : str(b[k])));
}
async function getOpp(env, user, id) {
  const o = await one(env, `SELECT o.*,u.name AS submitter FROM opportunities o LEFT JOIN users u ON u.id=o.submitted_by WHERE o.id=?`, id);
  if (!o) notFound();
  if (user.role === 'pic_natara' && o.submitted_by !== user.id) forbid();
  return o;
}
async function oppRoute(req, env, user, seg, m, url) {
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') {
    const own = user.role === 'pic_natara' ? `WHERE o.submitted_by=${user.id}` : '';
    return json(await all(env, `SELECT o.id,o.code,o.project,o.category,o.scope,o.source,o.client_name,o.value,o.margin_est,o.start_date,o.stage,o.pic,o.updated_at,u.name AS submitter FROM opportunities o LEFT JOIN users u ON u.id=o.submitted_by ${own} ORDER BY o.id DESC`));
  }
  if (!id && m === 'POST') {
    need(user, 'oppCreate');
    const b = await body(req);
    if (!str(b.project)) bad('Nama proyek / pekerjaan wajib diisi');
    const code = await ticket(env, 'PLG');
    const r = await run(env, `INSERT INTO opportunities(code,${OPP_FIELDS.join(',')},submitted_by) VALUES(?,${OPP_FIELDS.map(() => '?').join(',')},?)`, code, ...oppValues(b), user.id);
    const nid = r.meta.last_row_id;
    await audit(env, user, 'buat', 'opportunity', nid, `Peluang ${code} diajukan`);
    return json({ id: nid, code });
  }
  const o = await getOpp(env, user, id);
  if (!seg[2] && m === 'GET') {
    const quotes = user.role === 'pic_natara' ? [] : await all(env, `SELECT q.*,p.name AS partner_name,u.name AS creator FROM quotes q LEFT JOIN partners p ON p.id=q.partner_id LEFT JOIN users u ON u.id=q.created_by WHERE opp_id=? ORDER BY q.id DESC`, id);
    const job = user.role === 'pic_natara' ? null : await one(env, `SELECT id,number,status FROM jobs WHERE opp_id=?`, id);
    return json({ opp: o, quotes, job, attachments: await attachmentsOf(env, 'opportunity', id), log: await logOf(env, 'opportunity', id) });
  }
  if (!seg[2] && m === 'PUT') {
    const editable = ['Diajukan', 'Perlu info', 'Menunggu Go/No-Go', 'Penawaran'].includes(o.stage);
    const allowed = has(user, 'oppQualify') || has(user, 'oppDecide') || (user.role === 'pic_natara' && ['Diajukan', 'Perlu info'].includes(o.stage));
    if (!allowed || !editable) forbid('Peluang tidak dapat diubah pada tahap ini');
    const b = await body(req);
    if (!str(b.project)) bad('Nama proyek wajib diisi');
    await run(env, `UPDATE opportunities SET ${OPP_FIELDS.map((k) => k + '=?').join(',')}, updated_at=datetime('now') WHERE id=?`, ...oppValues(b), id);
    if (o.stage === 'Perlu info' && user.role === 'pic_natara') await run(env, `UPDATE opportunities SET stage='Diajukan' WHERE id=?`, id);
    await audit(env, user, 'ubah', 'opportunity', id, 'Data peluang diperbarui');
    return json({ ok: true });
  }
  if (seg[2] === 'action' && m === 'POST') {
    const b = await body(req);
    const note = str(b.note);
    const T = {
      qualify: { perm: 'oppQualify', from: ['Diajukan'], to: 'Menunggu Go/No-Go', field: 'qualify_note', label: 'Dikualifikasi, diteruskan ke Head BU' },
      need_info: { perm: 'oppQualify', from: ['Diajukan', 'Menunggu Go/No-Go'], to: 'Perlu info', field: 'qualify_note', needNote: true, label: 'Dikembalikan ke pengaju: perlu info tambahan' },
      vendor_taken: { perm: 'oppQualify', from: ['Diajukan', 'Menunggu Go/No-Go', 'Penawaran'], to: 'Sudah dikontrak vendor lain', field: 'qualify_note', label: 'Ditutup: sudah dikontrak vendor lain' },
      go: { perm: 'oppDecide', from: ['Menunggu Go/No-Go'], to: 'Penawaran', field: 'decision_note', label: 'GO — lanjut penawaran' },
      nogo: { perm: 'oppDecide', from: ['Menunggu Go/No-Go'], to: 'No-Go', field: 'decision_note', needNote: true, label: 'NO-GO' },
      reopen: { perm: 'oppDecide', from: ['No-Go', 'Kalah', 'Sudah dikontrak vendor lain'], to: 'Menunggu Go/No-Go', field: 'decision_note', needNote: true, label: 'Dibuka kembali' },
    }[b.action];
    if (!T) bad('Tindakan tidak dikenal');
    need(user, T.perm);
    if (!T.from.includes(o.stage)) bad(`Tindakan tidak dapat dilakukan pada tahap "${o.stage}"`);
    if (T.needNote && !note) bad('Catatan/alasan wajib diisi');
    await run(env, `UPDATE opportunities SET stage=?, ${T.field}=COALESCE(?, ${T.field}), updated_at=datetime('now') WHERE id=?`, T.to, note, id);
    await audit(env, user, b.action, 'opportunity', id, T.label + (note ? ` — ${note}` : ''));
    return json({ ok: true });
  }
  if (seg[2] === 'quotes' && m === 'POST') {
    need(user, 'quoteEdit');
    if (o.stage !== 'Penawaran') bad('Penawaran hanya dapat disusun setelah keputusan GO');
    const open = await one(env, `SELECT id FROM quotes WHERE opp_id=? AND status NOT IN ('Kalah','Dibatalkan','Menang')`, id);
    if (open) bad('Masih ada penawaran aktif untuk peluang ini');
    const r = await run(env, `INSERT INTO quotes(opp_id,created_by,items,partner_offers) VALUES(?,?,?,?)`, id, user.id, JSON.stringify([{ desc: o.scope || o.project, spec: '', vol: 1, unit: 'ls', hpp_unit: 0 }]), '[]');
    await audit(env, user, 'buat_penawaran', 'opportunity', id, 'Draft penawaran dibuat');
    return json({ id: r.meta.last_row_id });
  }
  notFound();
}

// ---------------- quotes ----------------
function calcQuote(items, price) {
  const hpp = items.reduce((s, it) => s + num(it.vol) * num(it.hpp_unit), 0);
  const margin = price > 0 ? ((price - hpp) / price) * 100 : 0;
  return { hpp, margin };
}
async function quoteRoute(req, env, user, seg, m) {
  const id = Number(seg[1]);
  if (!id) notFound();
  if (user.role === 'pic_natara') forbid();
  const q = await one(env, `SELECT * FROM quotes WHERE id=?`, id);
  if (!q) notFound();
  const o = await one(env, `SELECT * FROM opportunities WHERE id=?`, q.opp_id);
  if (!seg[2] && m === 'GET') {
    const partner = q.partner_id ? await one(env, `SELECT * FROM partners WHERE id=?`, q.partner_id) : null;
    return json({ quote: q, opp: o, partner, profile: { ...DEFAULT_PROFILE, ...(await getSetting(env, 'public_profile', {})) } });
  }
  if (!seg[2] && m === 'PUT') {
    need(user, 'quoteEdit');
    if (!['Draft', 'Revisi'].includes(q.status)) bad('Penawaran hanya dapat diubah saat Draft/Revisi');
    const b = await body(req);
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 100).map((it) => ({ desc: str(it.desc, 300) || '', spec: str(it.spec, 500) || '', vol: num(it.vol), unit: str(it.unit, 20) || '', hpp_unit: num(it.hpp_unit) }));
    const offers = (Array.isArray(b.partner_offers) ? b.partner_offers : []).slice(0, 10).map((x) => ({ partner_id: Number(x.partner_id) || null, price: num(x.price), note: str(x.note, 300) || '' })).filter((x) => x.partner_id);
    const price = num(b.price);
    const { hpp, margin } = calcQuote(items, price);
    await run(env, `UPDATE quotes SET items=?, partner_offers=?, partner_id=?, hpp=?, price=?, margin_pct=?, low_margin_reason=?, updated_at=datetime('now') WHERE id=?`,
      JSON.stringify(items), JSON.stringify(offers), Number(b.partner_id) || null, hpp, price, margin, str(b.low_margin_reason), id);
    return json({ ok: true, hpp, margin });
  }
  if (seg[2] === 'action' && m === 'POST') {
    const b = await body(req);
    const note = str(b.note);
    const act = b.action;
    const go = async (status, extra = '', ...params) => {
      await run(env, `UPDATE quotes SET status=?${extra}, updated_at=datetime('now') WHERE id=?`, status, ...params, id);
    };
    if (act === 'submit') {
      need(user, 'quoteEdit');
      if (!['Draft', 'Revisi'].includes(q.status)) bad('Status penawaran tidak sesuai');
      const items = JSON.parse(q.items || '[]');
      if (!items.length || q.hpp <= 0) bad('Isi rincian pekerjaan dan HPP terlebih dahulu');
      if (q.price <= 0) bad('Isi harga penawaran');
      if (!q.partner_id) bad('Pilih mitra pelaksana');
      const p = await one(env, `SELECT status FROM partners WHERE id=?`, q.partner_id);
      if (!p || p.status !== 'Siap komersial') bad('Mitra terpilih belum berstatus "Siap komersial"');
      const min = await getSetting(env, 'margin_min', 15);
      if (q.margin_pct < min && !q.low_margin_reason) bad(`Margin ${q.margin_pct.toFixed(1)}% di bawah batas ${min}% — isi alasan margin rendah lalu simpan`);
      await go('Menunggu ACC');
      await audit(env, user, 'ajukan_acc', 'opportunity', q.opp_id, `Penawaran diajukan ke Head BU (margin ${q.margin_pct.toFixed(1)}%)`);
    } else if (act === 'approve' || act === 'revise') {
      need(user, 'quoteApprove');
      if (q.status !== 'Menunggu ACC') bad('Penawaran tidak sedang menunggu ACC');
      if (act === 'revise') {
        if (!note) bad('Tulis catatan revisi');
        await go('Revisi', ', head_note=?', note);
        await audit(env, user, 'revisi', 'opportunity', q.opp_id, `Penawaran dikembalikan untuk revisi — ${note}`);
      } else {
        const number = q.number ? q.number.replace(/-R\d+$/, '') + (q.revision ? `-R${q.revision}` : '') : await nextNumber(env, 'PNW');
        await go('Disetujui', ', head_note=?, number=?', note, number);
        await audit(env, user, 'acc', 'opportunity', q.opp_id, `Penawaran ${number} disetujui${note ? ' — ' + note : ''}`);
      }
    } else if (act === 'send') {
      need(user, 'quoteEdit');
      if (q.status !== 'Disetujui') bad('Penawaran harus disetujui Head BU dahulu');
      await go('Terkirim');
      await audit(env, user, 'kirim', 'opportunity', q.opp_id, `Penawaran ${q.number} dikirim ke klien`);
    } else if (act === 'negotiate') {
      need(user, 'quoteEdit');
      if (q.status !== 'Terkirim') bad('Status penawaran tidak sesuai');
      if (!note) bad('Tulis hasil/permintaan negosiasi klien');
      await go('Revisi', ', revision=revision+1, result_note=?', note);
      await audit(env, user, 'negosiasi', 'opportunity', q.opp_id, `Negosiasi: ${note}`);
    } else if (act === 'lose') {
      need(user, 'quoteEdit');
      if (!['Terkirim', 'Disetujui'].includes(q.status)) bad('Status penawaran tidak sesuai');
      if (!note) bad('Tulis alasan kalah');
      await go('Kalah', ', result_note=?', note);
      await run(env, `UPDATE opportunities SET stage='Kalah', updated_at=datetime('now') WHERE id=?`, q.opp_id);
      await audit(env, user, 'kalah', 'opportunity', q.opp_id, `Penawaran kalah — ${note}`);
    } else if (act === 'win') {
      need(user, 'quoteEdit');
      if (q.status !== 'Terkirim') bad('Penawaran harus berstatus Terkirim');
      const spk = str(b.client_spk_no, 100);
      if (!spk) bad('Isi nomor SPK/PO dari klien');
      await go('Menang', ', result_note=?', note);
      await run(env, `UPDATE opportunities SET stage='Menang/SPK', updated_at=datetime('now') WHERE id=?`, q.opp_id);
      const number = await nextNumber(env, 'SPK');
      const r = await run(env, `INSERT INTO jobs(number,opp_id,quote_id,partner_id,client_spk_no,contract_value,partner_cost,start_date,due_date,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)`,
        number, q.opp_id, q.id, q.partner_id, spk, q.price, q.hpp, str(b.start_date, 20), str(b.due_date, 20), user.id);
      await ensureJobLink(env, r.meta.last_row_id);
      await audit(env, user, 'menang', 'opportunity', q.opp_id, `MENANG — SPK klien ${spk}; SPK mitra ${number} diterbitkan`);
      await audit(env, user, 'buat', 'job', r.meta.last_row_id, `Pekerjaan dibuat dari penawaran ${q.number}`);
      return json({ ok: true, job_id: r.meta.last_row_id });
    } else if (act === 'cancel') {
      need(user, 'quoteEdit');
      if (!['Draft', 'Revisi'].includes(q.status)) bad('Hanya draft yang dapat dibatalkan');
      await go('Dibatalkan');
      await audit(env, user, 'batal_penawaran', 'opportunity', q.opp_id, 'Draft penawaran dibatalkan');
    } else bad('Tindakan tidak dikenal');
    return json({ ok: true });
  }
  notFound();
}

// ---------------- partners ----------------
const PARTNER_FIELDS = ['name', 'category', 'capacity', 'location', 'contact_person', 'phone', 'email', 'notes'];
async function partnerRoute(req, env, user, seg, m) {
  if (user.role === 'pic_natara') forbid();
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') return json(await all(env, `SELECT p.*,(SELECT COUNT(*) FROM jobs j WHERE j.partner_id=p.id) jobs FROM partners p ORDER BY CASE status WHEN 'Siap komersial' THEN 0 WHEN 'Verifikasi' THEN 1 WHEN 'Prospek' THEN 2 ELSE 3 END, name`));
  if (!id && m === 'POST') {
    need(user, 'partnerEdit');
    const b = await body(req);
    if (!str(b.name)) bad('Nama mitra wajib diisi');
    const code = await ticket(env, 'MT');
    const r = await run(env, `INSERT INTO partners(code,${PARTNER_FIELDS.join(',')},created_by) VALUES(?,${PARTNER_FIELDS.map(() => '?').join(',')},?)`, code, ...PARTNER_FIELDS.map((k) => str(b[k])), user.id);
    await audit(env, user, 'buat', 'partner', r.meta.last_row_id, `Mitra ${b.name} ditambahkan`);
    return json({ id: r.meta.last_row_id });
  }
  const p = await one(env, `SELECT * FROM partners WHERE id=?`, id);
  if (!p) notFound();
  if (!seg[2] && m === 'GET') {
    const jobs = await all(env, `SELECT j.id,j.number,j.status,j.contract_value,j.partner_cost,o.project FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.partner_id=? ORDER BY j.id DESC`, id);
    return json({ partner: p, jobs, attachments: await attachmentsOf(env, 'partner', id), log: await logOf(env, 'partner', id) });
  }
  if (!seg[2] && m === 'PUT') {
    need(user, 'partnerEdit');
    const b = await body(req);
    if (!str(b.name)) bad('Nama mitra wajib diisi');
    const cl = {}; Object.keys(CHECKLIST).forEach((k) => (cl[k] = !!(b.checklist || {})[k]));
    let status = p.status;
    if (status === 'Siap komersial' && !Object.values(cl).every(Boolean)) status = 'Verifikasi';
    await run(env, `UPDATE partners SET ${PARTNER_FIELDS.map((k) => k + '=?').join(',')}, checklist=?, status=?, updated_at=datetime('now') WHERE id=?`, ...PARTNER_FIELDS.map((k) => str(b[k])), JSON.stringify(cl), status, id);
    await audit(env, user, 'ubah', 'partner', id, `Data/checklist diperbarui (${Object.values(cl).filter(Boolean).length}/${Object.keys(CHECKLIST).length})`);
    return json({ ok: true });
  }
  if (seg[2] === 'action' && m === 'POST') {
    const b = await body(req);
    const to = b.status;
    if (!['Prospek', 'Verifikasi', 'Siap komersial', 'Tidak aktif'].includes(to)) bad('Status tidak valid');
    if (to === 'Siap komersial') {
      need(user, 'partnerReady');
      const cl = JSON.parse(p.checklist || '{}');
      if (!Object.keys(CHECKLIST).every((k) => cl[k])) bad('Checklist verifikasi belum lengkap');
    } else need(user, 'partnerEdit');
    await run(env, `UPDATE partners SET status=?, updated_at=datetime('now') WHERE id=?`, to, id);
    await audit(env, user, 'status', 'partner', id, `Status → ${to}${b.note ? ' — ' + str(b.note) : ''}`);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- jobs ----------------
async function jobRoute(req, env, user, seg, m) {
  if (user.role === 'pic_natara') forbid();
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') return json(await all(env, `SELECT j.*,o.project,o.code,p.name AS partner_name,(SELECT COALESCE(SUM(amount),0) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='kas_masuk') received,(SELECT status FROM unit_jobs uj WHERE uj.job_id=j.id) natara_status FROM jobs j JOIN opportunities o ON o.id=j.opp_id LEFT JOIN partners p ON p.id=j.partner_id ORDER BY j.id DESC`));
  const j = await one(env, `SELECT j.*,o.project,o.code,o.client_name,o.category,p.name AS partner_name,q.number AS quote_number FROM jobs j JOIN opportunities o ON o.id=j.opp_id LEFT JOIN partners p ON p.id=j.partner_id LEFT JOIN quotes q ON q.id=j.quote_id WHERE j.id=?`, id);
  if (!j) notFound();
  if (!seg[2] && m === 'GET') {
    const updates = await all(env, `SELECT u.*,us.name AS by_name FROM job_updates u LEFT JOIN users us ON us.id=u.created_by WHERE job_id=? ORDER BY u.id DESC`, id);
    const fin = await all(env, `SELECT f.*,u.name AS by_name FROM finance_entries f LEFT JOIN users u ON u.id=f.created_by WHERE job_id=? ORDER BY f.id`, id);
    const link = await ensureJobLink(env, id);
    const vis = await all(env, `SELECT kind, ref_id FROM client_visible WHERE (kind='update' AND ref_id IN (SELECT id FROM job_updates WHERE job_id=?)) OR (kind='file' AND ref_id IN (SELECT id FROM attachments WHERE entity='job' AND entity_id=?))`, id, id);
    const atts = await attachmentsOf(env, 'job', id);
    const visF = new Set(vis.filter((x) => x.kind === 'file').map((x) => x.ref_id)), visU = new Set(vis.filter((x) => x.kind === 'update').map((x) => x.ref_id));
    atts.forEach((a) => (a.client_visible = visF.has(a.id)));
    updates.forEach((u) => (u.client_visible = visU.has(u.id)));
    return json({ job: j, updates, finance: fin, attachments: atts, link: { token: link.token, active: !!link.active }, log: await logOf(env, 'job', id), natara: await INT.detailJob(env, id) });
  }
  if (!seg[2] && m === 'PUT') {
    need(user, 'jobOps');
    const b = await body(req);
    await run(env, `UPDATE jobs SET start_date=?, due_date=?, updated_at=datetime('now') WHERE id=?`, str(b.start_date, 20), str(b.due_date, 20), id);
    await audit(env, user, 'ubah', 'job', id, 'Jadwal diperbarui');
    return json({ ok: true });
  }
  if (seg[2] === 'natara' && m === 'POST') return INT.natRoute(req, env, user, id);
  if (seg[2] === 'link' && m === 'POST') {
    if (!['super_admin', 'head_bu', 'komersial', 'produksi'].includes(user.role)) forbid();
    const b = await body(req);
    if (b.action === 'regenerate') await ensureJobLink(env, id, true);
    else if (b.action === 'disable' || b.action === 'enable') { await ensureJobLink(env, id); await run(env, `UPDATE job_links SET active=? WHERE job_id=?`, b.action === 'enable' ? 1 : 0, id); }
    else bad('Tindakan tidak dikenal');
    await audit(env, user, 'link_klien', 'job', id, { regenerate: 'Kode pantau klien dibuat ulang (kode lama tidak berlaku)', disable: 'Link pantau klien dinonaktifkan', enable: 'Link pantau klien diaktifkan' }[b.action]);
    return json({ ok: true });
  }
  if (seg[2] === 'visibility' && m === 'POST') {
    if (!['super_admin', 'head_bu', 'produksi'].includes(user.role)) forbid();
    const b = await body(req);
    const kind = b.kind === 'file' ? 'file' : 'update';
    const ok = kind === 'file' ? await one(env, `SELECT id FROM attachments WHERE id=? AND entity='job' AND entity_id=?`, Number(b.ref_id), id) : await one(env, `SELECT id FROM job_updates WHERE id=? AND job_id=?`, Number(b.ref_id), id);
    if (!ok) notFound();
    await setVisible(env, kind, ok.id, !!b.visible);
    return json({ ok: true });
  }
  if (seg[2] === 'action' && m === 'POST') {
    const b = await body(req);
    const note = str(b.note);
    const upd = async (kind, extra = {}) => run(env, `INSERT INTO job_updates(job_id,kind,progress,result,note,created_by) VALUES(?,?,?,?,?,?)`, id, kind, extra.progress ?? null, extra.result ?? null, note, user.id);
    const setStatus = (s, prog) => run(env, `UPDATE jobs SET status=?${prog !== undefined ? ', progress=' + Number(prog) : ''}, updated_at=datetime('now') WHERE id=?`, s, id);
    switch (b.action) {
      case 'start':
        need(user, 'jobOps');
        if (j.status !== 'Persiapan') bad('Pekerjaan sudah berjalan');
        await INT.cekMulai(env, j);
        await setStatus('Produksi'); await upd('mulai');
        await audit(env, user, 'mulai', 'job', id, 'Produksi dimulai'); break;
      case 'progress': {
        need(user, 'jobOps');
        if (!['Produksi'].includes(j.status)) bad('Progres hanya dapat dicatat saat Produksi');
        const pr = Math.max(0, Math.min(100, num(b.progress)));
        await run(env, `UPDATE jobs SET progress=?, updated_at=datetime('now') WHERE id=?`, pr, id);
        const ur = await upd('progres', { progress: pr });
        if (b.client_visible !== false) await setVisible(env, 'update', ur.meta.last_row_id, true);
        await audit(env, user, 'progres', 'job', id, `Progres ${pr}%${note ? ' — ' + note : ''}`); break;
      }
      case 'to_qc':
        need(user, 'jobOps');
        if (j.status !== 'Produksi') bad('Status tidak sesuai');
        await setStatus('QC', 100); await upd('ajukan_qc');
        await audit(env, user, 'ajukan_qc', 'job', id, 'Produksi selesai, masuk QC'); break;
      case 'qc_pass':
      case 'qc_fail':
        need(user, 'jobOps');
        if (j.status !== 'QC') bad('Pekerjaan tidak sedang QC');
        if (b.action === 'qc_fail' && !note) bad('Tulis temuan QC yang harus diperbaiki');
        await upd('qc', { result: b.action === 'qc_pass' ? 'Lolos' : 'Revisi' });
        if (b.action === 'qc_pass') await setStatus('Siap BAST'); else await setStatus('Produksi', 90);
        await audit(env, user, b.action, 'job', id, b.action === 'qc_pass' ? 'QC lolos' : `QC revisi — ${note}`); break;
      case 'bast':
        need(user, 'jobOps');
        if (j.status !== 'Siap BAST') bad('Pekerjaan belum siap BAST');
        await INT.cekBast(env, j);
        await setStatus('BAST'); await upd('bast');
        await audit(env, user, 'bast', 'job', id, 'Serah terima (BAST) dengan klien selesai'); break;
      case 'close': {
        need(user, 'jobClose');
        if (j.status !== 'Lunas') bad('Pekerjaan hanya dapat ditutup setelah lunas');
        await setStatus('Selesai');
        await run(env, `UPDATE opportunities SET stage='Selesai', updated_at=datetime('now') WHERE id=?`, j.opp_id);
        await audit(env, user, 'tutup', 'job', id, 'Pekerjaan ditutup');
        await audit(env, user, 'selesai', 'opportunity', j.opp_id, `Pekerjaan ${j.number} selesai`); break;
      }
      default: bad('Tindakan tidak dikenal');
    }
    try { await INT.setelahAksiJob(env, user, j, b.action, b, note); } catch (e) { console.error('kabar natara', e); }
    return json({ ok: true });
  }
  notFound();
}

// ---------------- finance ----------------
const OPEX_LEGACY = { salary: 'Gaji Head BU', staff: 'Gaji tim lainnya', rumsy: 'Cicilan Rumsy', rumany: 'Cicilan Rumany', other: 'Biaya tetap lainnya' };
async function opexItems(env) {
  const v = await getSetting(env, 'opex', []);
  if (Array.isArray(v)) return v;
  // format lama (objek tetap) → daftar bebas
  return Object.entries(v || {}).filter(([, a]) => num(a) > 0).map(([k, a]) => ({ name: OPEX_LEGACY[k] || k, amount: num(a) }));
}
async function financeSummary(env) {
  const opex = await opexItems(env);
  const monthly = opex.reduce((s, it) => s + num(it.amount), 0);
  const ym = today().slice(0, 7);
  const sumKind = async (kind, month) => (await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE kind=?${month ? ` AND substr(entry_date,1,7)='${ym}'` : ''}`, kind)).s;
  const marginMin = await getSetting(env, 'margin_min', 15);
  const assumption = await getSetting(env, 'margin_assumption', 20);
  const receivable = (await one(env, `SELECT COALESCE(SUM(j.contract_value - COALESCE((SELECT SUM(amount) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='kas_masuk'),0)),0) s FROM jobs j WHERE j.status='Ditagih'`)).s;
  const cashInMonth = await sumKind('kas_masuk', true);
  const partnerPaidMonth = await sumKind('bayar_mitra', true);
  const opexMonth = await sumKind('opex', true);
  return {
    opex, monthlyNeed: monthly, marginMin, marginAssumption: assumption,
    minRevenue: assumption ? monthly / (assumption / 100) : 0,
    month: ym, cashInMonth, partnerPaidMonth, opexMonth,
    netMonth: cashInMonth - partnerPaidMonth - opexMonth,
    coverage: monthly ? ((cashInMonth - partnerPaidMonth) / monthly) * 100 : 0,
    totalCashIn: await sumKind('kas_masuk'), totalPartnerPaid: await sumKind('bayar_mitra'),
    receivable: Math.max(0, receivable),
  };
}
async function financeRoute(req, env, user, seg, m) {
  if (seg[1] === 'summary' && m === 'GET') { need(user, 'financeView'); return json(await financeSummary(env)); }
  if (seg[1] === 'entries' && m === 'GET') { need(user, 'financeView'); return json(await all(env, `SELECT f.*,j.number AS job_number,o.project,u.name AS by_name FROM finance_entries f LEFT JOIN jobs j ON j.id=f.job_id LEFT JOIN opportunities o ON o.id=j.opp_id LEFT JOIN users u ON u.id=f.created_by ORDER BY COALESCE(f.entry_date,f.created_at) DESC, f.id DESC LIMIT 500`)); }
  if (seg[1] === 'entries' && m === 'POST') {
    need(user, 'finance');
    const b = await body(req);
    const kind = b.kind;
    if (!['tagihan', 'kas_masuk', 'bayar_mitra', 'opex'].includes(kind)) bad('Jenis transaksi tidak valid');
    const amount = num(b.amount);
    if (amount <= 0) bad('Nominal harus lebih dari 0');
    const date = str(b.entry_date, 20) || today();
    let job = null;
    if (kind !== 'opex') {
      job = await one(env, `SELECT * FROM jobs WHERE id=?`, Number(b.job_id));
      if (!job) bad('Pilih pekerjaan');
      if (kind === 'tagihan' && !['BAST', 'Ditagih'].includes(job.status)) bad('Tagihan diterbitkan setelah BAST');
      if (kind === 'kas_masuk' && !['Ditagih'].includes(job.status)) bad('Kas masuk dicatat untuk pekerjaan yang sudah ditagih');
    }
    const number = kind === 'tagihan' ? await nextNumber(env, 'INV') : str(b.number, 60);
    const r = await run(env, `INSERT INTO finance_entries(kind,job_id,number,category,amount,entry_date,due_date,status,note,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      kind, job ? job.id : null, number, str(b.category, 80), amount, date, str(b.due_date, 20), kind === 'tagihan' ? 'Terbit' : null, str(b.note), user.id);
    const labels = { tagihan: 'Tagihan', kas_masuk: 'Kas masuk', bayar_mitra: 'Pembayaran mitra', opex: 'OPEX' };
    if (job) {
      if (kind === 'tagihan' && job.status === 'BAST') await run(env, `UPDATE jobs SET status='Ditagih', updated_at=datetime('now') WHERE id=?`, job.id);
      if (kind === 'kas_masuk') {
        const rec = (await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE job_id=? AND kind='kas_masuk'`, job.id)).s;
        if (rec >= job.contract_value - 1) await run(env, `UPDATE jobs SET status='Lunas', updated_at=datetime('now') WHERE id=?`, job.id);
      }
      await audit(env, user, kind, 'job', job.id, `${labels[kind]} ${number ? number + ' ' : ''}Rp${Math.round(amount).toLocaleString('id-ID')}`);
    } else await audit(env, user, kind, 'finance', r.meta.last_row_id, `${labels[kind]} ${str(b.category) || ''} Rp${Math.round(amount).toLocaleString('id-ID')}`);
    return json({ id: r.meta.last_row_id, number });
  }
  if (seg[1] === 'entries' && seg[2] && m === 'DELETE') {
    need(user, 'finance');
    const f = await one(env, `SELECT * FROM finance_entries WHERE id=?`, Number(seg[2]));
    if (!f) notFound();
    if (f.kind === 'tagihan' || f.kind === 'kas_masuk') bad('Tagihan dan kas masuk tidak dapat dihapus; catat koreksi dengan keterangan');
    await run(env, `DELETE FROM finance_entries WHERE id=?`, f.id);
    await audit(env, user, 'hapus_transaksi', f.job_id ? 'job' : 'finance', f.job_id || f.id, `${f.kind} Rp${f.amount} dihapus`);
    return json({ ok: true });
  }
  if (seg[1] === 'opex' && m === 'PUT') {
    need(user, 'opexEdit');
    const b = await body(req);
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).map((it) => ({ name: str(it.name, 80), amount: num(it.amount) })).filter((it) => it.name);
    await setSetting(env, 'opex', items);
    if (b.margin_assumption !== undefined) await setSetting(env, 'margin_assumption', num(b.margin_assumption));
    await audit(env, user, 'ubah_opex', 'finance', 0, 'Asumsi OPEX/margin diperbarui');
    return json({ ok: true });
  }
  notFound();
}

// ---------------- public submissions review ----------------
async function applicationRoute(req, env, user, seg, m) {
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') { need(user, 'applicationsView'); return json(await all(env, `SELECT a.*,u.name AS reviewer FROM partner_applications a LEFT JOIN users u ON u.id=a.reviewed_by ORDER BY CASE status WHEN 'Baru' THEN 0 WHEN 'Ditinjau' THEN 1 ELSE 2 END, a.id DESC`)); }
  const a = await one(env, `SELECT * FROM partner_applications WHERE id=?`, id);
  if (!a) notFound();
  if (!seg[2] && m === 'GET') { need(user, 'applicationsView'); return json({ application: a, attachments: await attachmentsOf(env, 'application', id), log: await logOf(env, 'application', id) }); }
  if (seg[2] === 'action' && m === 'POST') {
    need(user, 'applications');
    const b = await body(req); const note = str(b.note);
    if (['Diterima', 'Ditolak'].includes(a.status)) bad('Pendaftaran sudah diproses');
    if (b.action === 'review') await run(env, `UPDATE partner_applications SET status='Ditinjau', review_note=COALESCE(?,review_note), reviewed_by=? WHERE id=?`, note, user.id, id);
    else if (b.action === 'reject') { if (!note) bad('Tulis alasan penolakan'); await run(env, `UPDATE partner_applications SET status='Ditolak', review_note=?, reviewed_by=? WHERE id=?`, note, user.id, id); }
    else if (b.action === 'accept') {
      const code = await ticket(env, 'MT');
      const r = await run(env, `INSERT INTO partners(code,name,category,capacity,location,contact_person,phone,email,notes,application_id,created_by,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'Verifikasi')`,
        code, a.company, a.categories, a.capacity, [a.address, a.city].filter(Boolean).join(', '), a.contact_person, a.phone, a.email, [a.experience, a.equipment && 'Peralatan: ' + a.equipment, a.legal_docs && 'Legalitas: ' + a.legal_docs, a.portfolio_url && 'Portofolio: ' + a.portfolio_url].filter(Boolean).join('\n'), id, user.id);
      const pid = r.meta.last_row_id;
      await run(env, `UPDATE attachments SET entity='partner', entity_id=? WHERE entity='application' AND entity_id=?`, pid, id);
      await run(env, `UPDATE partner_applications SET status='Diterima', review_note=?, reviewed_by=?, partner_id=? WHERE id=?`, note, user.id, pid, id);
      await audit(env, user, 'buat', 'partner', pid, `Dari pendaftaran ${a.ticket} — masuk tahap verifikasi`);
      await audit(env, user, 'accept', 'application', id, 'Diterima sebagai calon mitra');
      return json({ ok: true, partner_id: pid });
    } else bad('Tindakan tidak dikenal');
    await audit(env, user, b.action, 'application', id, note);
    return json({ ok: true });
  }
  notFound();
}
async function inquiryRoute(req, env, user, seg, m) {
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') { need(user, 'inquiriesView'); return json(await all(env, `SELECT i.*,u.name AS reviewer FROM client_inquiries i LEFT JOIN users u ON u.id=i.reviewed_by ORDER BY CASE status WHEN 'Baru' THEN 0 WHEN 'Ditinjau' THEN 1 ELSE 2 END, i.id DESC`)); }
  const q = await one(env, `SELECT * FROM client_inquiries WHERE id=?`, id);
  if (!q) notFound();
  if (!seg[2] && m === 'GET') { need(user, 'inquiriesView'); return json({ inquiry: q, attachments: await attachmentsOf(env, 'inquiry', id), log: await logOf(env, 'inquiry', id) }); }
  if (seg[2] === 'action' && m === 'POST') {
    need(user, 'inquiries');
    const b = await body(req); const note = str(b.note);
    if (['Diterima', 'Ditolak'].includes(q.status)) bad('Permintaan sudah diproses');
    if (b.action === 'review') await run(env, `UPDATE client_inquiries SET status='Ditinjau', review_note=COALESCE(?,review_note), reviewed_by=? WHERE id=?`, note, user.id, id);
    else if (b.action === 'reject') { if (!note) bad('Tulis alasan'); await run(env, `UPDATE client_inquiries SET status='Ditolak', review_note=?, reviewed_by=? WHERE id=?`, note, user.id, id); }
    else if (b.action === 'accept') {
      const code = await ticket(env, 'PLG');
      const cat = (q.categories || '').split(', ')[0] || 'Lainnya';
      const src = q.company_type === 'Kontraktor' ? 'Kontraktor eksternal' : 'Pelanggan langsung';
      const r = await run(env, `INSERT INTO opportunities(code,project,category,scope,source,client_name,value,start_date,docs_available,pic,notes,stage,inquiry_id,submitted_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,'Diajukan',?,?)`,
        code, q.project_name, cat, [q.scope, q.volume && 'Volume: ' + q.volume, q.project_location && 'Lokasi: ' + q.project_location].filter(Boolean).join(' · '), src, q.company, num(String(q.budget || '').replace(/\D/g, '')), q.target_start, q.docs_available,
        `${q.contact_person} (${q.phone})`, [q.categories && 'Kategori: ' + q.categories, q.message, `Tiket ${q.ticket}`].filter(Boolean).join('\n'), id, user.id);
      const oid = r.meta.last_row_id;
      await run(env, `UPDATE attachments SET entity='opportunity', entity_id=? WHERE entity='inquiry' AND entity_id=?`, oid, id);
      await run(env, `UPDATE client_inquiries SET status='Diterima', review_note=?, reviewed_by=?, opp_id=? WHERE id=?`, note, user.id, oid, id);
      await audit(env, user, 'buat', 'opportunity', oid, `Dari permintaan kerja sama ${q.ticket}`);
      await audit(env, user, 'accept', 'inquiry', id, 'Diteruskan menjadi peluang');
      return json({ ok: true, opp_id: oid });
    } else bad('Tindakan tidak dikenal');
    await audit(env, user, b.action, 'inquiry', id, note);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- attachments ----------------
const ENTITY_ACCESS = {
  opportunity: async (env, user, id) => { await getOpp(env, user, id); },
  partner: async (env, user) => { if (user.role === 'pic_natara') forbid(); },
  job: async (env, user) => { if (user.role === 'pic_natara') forbid(); },
  application: async (env, user) => need(user, 'applicationsView'),
  inquiry: async (env, user) => need(user, 'inquiriesView'),
  site: async (env, user) => need(user, 'settings'),
  lead: async (env, user, id) => { const l = await one(env, `SELECT kind FROM leads WHERE id=?`, id); if (!l || !LEAD_VIEW[l.kind].includes(user.role)) forbid(); },
  herfee: async (env, user) => { if (!HERFEE_VIEW.includes(user.role)) forbid(); },
  finance: async (env, user) => need(user, 'financeView'),
  material: async (env, user) => { if (!['super_admin', 'head_bu', 'produksi', 'admin_tajama', 'finance', 'manajemen', 'komersial'].includes(user.role)) forbid(); },
};
async function attachmentRoute(req, env, user, seg, m) {
  if (m === 'POST' && !seg[1]) {
    if (user.role === 'manajemen') forbid();
    const fd = await req.formData();
    const entity = String(fd.get('entity')), eid = Number(fd.get('entity_id'));
    if (!ENTITY_ACCESS[entity] || !eid) bad('Data tujuan tidak valid');
    await ENTITY_ACCESS[entity](env, user, eid);
    const ids = [];
    for (const f of fd.getAll('files')) { const x = await saveFile(env, f, entity, eid, str(fd.get('label'), 100), user.id); if (x) ids.push(x); }
    if (entity === 'job' && fd.get('client_visible') === '1' && ['super_admin', 'head_bu', 'produksi'].includes(user.role)) for (const x of ids) await setVisible(env, 'file', x, true);
    if (!ids.length) bad('Pilih file');
    await audit(env, user, 'unggah', entity, eid, `${ids.length} file diunggah${fd.get('label') ? ' (' + fd.get('label') + ')' : ''}`);
    return json({ ok: true, ids });
  }
  if (seg[1] && ['PUT', 'DELETE', 'POST'].includes(m)) {
    const a = await one(env, `SELECT * FROM attachments WHERE id=?`, Number(seg[1]));
    if (!a) notFound();
    await ENTITY_ACCESS[a.entity](env, user, a.entity_id);
    if (a.uploaded_by !== user.id && !['super_admin', 'head_bu'].includes(user.role)) forbid('Hanya pengunggah, Head BU, atau Super Admin yang dapat mengubah file ini');
    if (a.entity === 'opportunity' && user.role === 'pic_natara') {
      const o = await one(env, `SELECT stage FROM opportunities WHERE id=?`, a.entity_id);
      if (!['Diajukan', 'Perlu info'].includes(o.stage)) forbid('Lampiran paket tidak dapat diubah setelah paket diproses');
    }
    if (m === 'PUT') {
      const b = await body(req);
      const label = b.label !== undefined ? str(b.label, 100) : a.label;
      let name = b.name !== undefined ? str(b.name, 150) : a.name;
      if (!name) bad('Nama file wajib diisi');
      const ext = (a.name.match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0];
      if (ext && !name.toLowerCase().endsWith(ext.toLowerCase())) name += ext; // jaga ekstensi file
      await run(env, `UPDATE attachments SET label=?, name=? WHERE id=?`, label, name, a.id);
      await audit(env, user, 'ubah_file', a.entity, a.entity_id, `File "${a.name}" diubah${name !== a.name ? ` → "${name}"` : ''}${label !== a.label ? ` (keterangan: ${label || '-'})` : ''}`);
      return json({ ok: true, name });
    }
    if (m === 'POST' && seg[2] === 'replace') {
      const fd = await req.formData();
      const f = fd.get('file');
      if (!f || typeof f === 'string' || !f.size) bad('Pilih file pengganti');
      if (f.size > MAX_FILE) bad(`File "${f.name}" melebihi 10 MB`);
      const mime = f.type || 'application/octet-stream';
      if (!ALLOWED_MIME.test(mime)) bad(`Jenis file "${f.name}" tidak didukung`);
      if (a.entity === 'site' && !/^image\/(jpeg|png|webp)$/.test(mime)) bad('Gunakan JPG, PNG, atau WebP');
      const key = `${a.entity}/${a.entity_id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${(f.name || 'file').replace(/[^\w.\-]+/g, '_').slice(-80)}`;
      if (env.FILES) await env.FILES.put(key, f.stream(), { httpMetadata: { contentType: mime } });
      else if (env.FILES_KV) await env.FILES_KV.put(key, await f.arrayBuffer());
      else bad('Penyimpanan file belum dikonfigurasi');
      if (env.FILES) await env.FILES.delete(a.r2_key); else if (env.FILES_KV) await env.FILES_KV.delete(a.r2_key);
      await run(env, `UPDATE attachments SET r2_key=?, name=?, mime=?, size=?, created_at=datetime('now') WHERE id=?`, key, f.name, mime, f.size, a.id);
      await audit(env, user, 'ganti_file', a.entity, a.entity_id, `File "${a.name}" diganti dengan "${f.name}"`);
      return json({ ok: true });
    }
    if (m !== 'DELETE') notFound();
    if (env.FILES) await env.FILES.delete(a.r2_key); else if (env.FILES_KV) await env.FILES_KV.delete(a.r2_key);
    await run(env, `DELETE FROM attachments WHERE id=?`, a.id);
    await run(env, `DELETE FROM client_visible WHERE kind='file' AND ref_id=?`, a.id);
    await audit(env, user, 'hapus_file', a.entity, a.entity_id, a.name);
    return json({ ok: true });
  }
  notFound();
}
async function fileRoute(req, env, user, seg, m) {
  const a = await one(env, `SELECT * FROM attachments WHERE id=?`, Number(seg[1]));
  if (!a) notFound();
  await ENTITY_ACCESS[a.entity](env, user, a.entity_id);
  const obj = env.FILES ? await env.FILES.get(a.r2_key) : env.FILES_KV ? await env.FILES_KV.get(a.r2_key, { type: 'stream' }) : null;
  if (!obj) notFound('File tidak ditemukan di penyimpanan');
  return new Response(env.FILES ? obj.body : obj, { headers: { 'content-type': a.mime || 'application/octet-stream', 'content-disposition': `inline; filename="${(a.name || 'file').replace(/"/g, '')}"`, 'cache-control': 'private, max-age=300' } });
}

// ---------------- tasks ----------------
async function taskRoute(req, env, user, seg, m) {
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') {
    const scope = has(user, 'tasksAssign') ? '' : `WHERE t.assignee_id=${user.id} OR t.created_by=${user.id}`;
    return json(await all(env, `SELECT t.*,a.name AS assignee,c.name AS creator FROM tasks t LEFT JOIN users a ON a.id=t.assignee_id LEFT JOIN users c ON c.id=t.created_by ${scope} ORDER BY t.done, t.due_date IS NULL, t.due_date, t.id DESC`));
  }
  if (!id && m === 'POST') {
    const b = await body(req);
    if (!str(b.title)) bad('Judul tugas wajib diisi');
    const assignee = has(user, 'tasksAssign') && b.assignee_id ? Number(b.assignee_id) : user.id;
    const r = await run(env, `INSERT INTO tasks(title,assignee_id,due_date,note,created_by) VALUES(?,?,?,?,?)`, str(b.title, 300), assignee, str(b.due_date, 20), str(b.note), user.id);
    return json({ id: r.meta.last_row_id });
  }
  const t = await one(env, `SELECT * FROM tasks WHERE id=?`, id);
  if (!t) notFound();
  if (t.assignee_id !== user.id && t.created_by !== user.id && !has(user, 'tasksAssign')) forbid();
  if (m === 'PUT') {
    const b = await body(req);
    await run(env, `UPDATE tasks SET done=? WHERE id=?`, b.done ? 1 : 0, id);
    return json({ ok: true });
  }
  if (m === 'DELETE') {
    if (t.created_by !== user.id && !has(user, 'tasksAssign')) forbid();
    await run(env, `DELETE FROM tasks WHERE id=?`, id);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- KPI ----------------
// Indikator per role. auto = dihitung dari aktivitas di sistem; manual = diisi penilai (Head BU / Super Admin).
const KPI_DEFS = {
  head_bu: [
    { key: 'forecast', name: 'Forecast & roadmap kemandirian', target: 1, weight: 30, unit: 'dokumen', manual: true },
    { key: 'h_qualified', name: 'Peluang lolos kualifikasi (tim)', target: 5, weight: 25, unit: 'paket', auto: 'Peluang yang dikualifikasi dalam periode' },
    { key: 'h_ready', name: 'Mitra siap komersial', target: 3, weight: 20, unit: 'mitra', auto: 'Jumlah mitra berstatus Siap komersial' },
    { key: 'milestone', name: 'Milestone pembangunan unit', target: 90, weight: 15, unit: '%', manual: true },
    { key: 'devices', name: 'Perangkat penjualan siap', target: 4, weight: 10, unit: 'perangkat', manual: true },
  ],
  komersial: [
    { key: 'k_qualify', name: 'Peluang dikualifikasi', target: 5, weight: 20, unit: 'paket', auto: 'Peluang yang Anda kualifikasi' },
    { key: 'k_sent', name: 'Penawaran terkirim ke klien', target: 3, weight: 25, unit: 'penawaran', auto: 'Penawaran yang Anda tandai terkirim' },
    { key: 'k_won', name: 'Penawaran menang (SPK)', target: 1, weight: 25, unit: 'SPK', auto: 'Penawaran yang Anda catat menang' },
    { key: 'k_margin', name: 'Rata-rata margin penawaran disetujui', target: 15, weight: 15, unit: '%', auto: 'Penawaran Anda yang disetujui Head BU' },
    { key: 'k_response', name: 'Permintaan kerja sama ditanggapi ≤ 2 hari', target: 100, weight: 15, unit: '%', auto: 'Dari permintaan yang Anda proses' },
  ],
  pic_natara: [
    { key: 'p_submit', name: 'Paket pekerjaan diajukan', target: 4, weight: 40, unit: 'paket', auto: 'Paket yang Anda kirim dalam periode' },
    { key: 'p_qualified', name: 'Paket lolos kualifikasi', target: 2, weight: 30, unit: 'paket', auto: 'Dari paket yang Anda kirim dalam periode' },
    { key: 'p_quality', name: 'Kelengkapan & ketepatan data paket', target: 100, weight: 30, unit: '%', manual: true },
  ],
  produksi: [
    { key: 'q_ontime', name: 'Pekerjaan BAST tepat waktu', target: 100, weight: 30, unit: '%', auto: 'BAST ≤ target selesai' },
    { key: 'q_firstpass', name: 'QC lolos tanpa revisi', target: 90, weight: 30, unit: '%', auto: 'Pekerjaan yang lolos QC pada pemeriksaan pertama' },
    { key: 'q_updates', name: 'Update progres produksi', target: 8, weight: 20, unit: 'update', auto: 'Update progres yang Anda catat' },
    { key: 'q_apps', name: 'Pendaftaran mitra diproses', target: 3, weight: 20, unit: 'pendaftaran', auto: 'Pendaftaran yang Anda terima/tolak' },
  ],
  finance: [
    { key: 'f_invoice', name: 'Tagihan terbit ≤ 3 hari setelah BAST', target: 100, weight: 30, unit: '%', auto: 'Tagihan yang Anda terbitkan' },
    { key: 'f_collect', name: 'Penerimaan kas atas tagihan', target: 90, weight: 30, unit: '%', auto: 'Kas diterima ÷ nilai tagihan terbit dalam periode' },
    { key: 'f_partner', name: 'Pembayaran mitra tepat waktu', target: 100, weight: 20, unit: '%', manual: true },
    { key: 'f_report', name: 'Laporan keuangan bulanan', target: 1, weight: 20, unit: 'laporan', manual: true },
  ],
};
const KPI_VIEW_ALL = ['super_admin', 'head_bu', 'manajemen'];
const KPI_EDIT = ['super_admin', 'head_bu'];
async function kpiDefs(env, role) {
  const cfg = await getSetting(env, 'kpi_config', {});
  return (KPI_DEFS[role] || []).map((d) => { const o = (cfg[role] || {})[d.key] || {}; return { ...d, target: o.target ?? d.target, weight: o.weight ?? d.weight }; });
}
async function kpiCompute(env, u, period) {
  const P = period;
  const inP = `substr(created_at,1,7)='${P}'`;
  const cnt = async (sql, ...b) => (await one(env, sql, ...b)).c || 0;
  const audits = (action, entity) => cnt(`SELECT COUNT(*) c FROM audit_log WHERE user_id=? AND action=? AND entity=? AND ${inP}`, u.id, action, entity);
  const ratio = (a, b) => (b ? (a / b) * 100 : null);
  const v = {};
  if (u.role === 'head_bu') {
    v.h_qualified = await cnt(`SELECT COUNT(*) c FROM audit_log WHERE action='qualify' AND entity='opportunity' AND ${inP}`);
    v.h_ready = await cnt(`SELECT COUNT(*) c FROM partners WHERE status='Siap komersial'`);
  }
  if (u.role === 'komersial') {
    v.k_qualify = await audits('qualify', 'opportunity');
    v.k_sent = await audits('kirim', 'opportunity');
    v.k_won = await audits('menang', 'opportunity');
    const m = await one(env, `SELECT AVG(margin_pct) a, COUNT(*) c FROM quotes WHERE created_by=? AND status IN ('Disetujui','Terkirim','Menang') AND substr(updated_at,1,7)=?`, u.id, P);
    v.k_margin = m.c ? m.a : null;
    const rs = await all(env, `SELECT l.entity_id, MIN(l.created_at) t, i.created_at c FROM audit_log l JOIN client_inquiries i ON i.id=l.entity_id WHERE l.user_id=? AND l.entity='inquiry' AND l.action IN ('accept','reject','review') AND substr(l.created_at,1,7)=? GROUP BY l.entity_id`, u.id, P);
    v.k_response = ratio(rs.filter((r) => (new Date(r.t + 'Z') - new Date(r.c + 'Z')) <= 2 * 864e5).length, rs.length);
  }
  if (u.role === 'pic_natara') {
    v.p_submit = await cnt(`SELECT COUNT(*) c FROM opportunities WHERE submitted_by=? AND ${inP}`, u.id);
    v.p_qualified = await cnt(`SELECT COUNT(*) c FROM opportunities WHERE submitted_by=? AND ${inP} AND stage IN ('Menunggu Go/No-Go','Penawaran','Menang/SPK','Selesai','No-Go','Kalah')`, u.id);
  }
  if (u.role === 'produksi') {
    const b = await all(env, `SELECT l.created_at t, j.due_date d FROM audit_log l JOIN jobs j ON j.id=l.entity_id WHERE l.user_id=? AND l.action='bast' AND l.entity='job' AND substr(l.created_at,1,7)=?`, u.id, P);
    v.q_ontime = ratio(b.filter((x) => !x.d || x.t.slice(0, 10) <= x.d).length, b.length);
    const q = await all(env, `SELECT job_id, SUM(CASE WHEN result='Revisi' THEN 1 ELSE 0 END) rev, SUM(CASE WHEN result='Lolos' THEN 1 ELSE 0 END) ok FROM job_updates WHERE kind='qc' AND job_id IN (SELECT DISTINCT job_id FROM job_updates WHERE kind='qc' AND created_by=? AND ${inP}) GROUP BY job_id`, u.id);
    const done = q.filter((x) => x.ok > 0);
    v.q_firstpass = ratio(done.filter((x) => x.rev === 0).length, done.length);
    v.q_updates = await cnt(`SELECT COUNT(*) c FROM job_updates WHERE kind='progres' AND created_by=? AND ${inP}`, u.id);
    v.q_apps = await cnt(`SELECT COUNT(*) c FROM audit_log WHERE user_id=? AND entity='application' AND action IN ('accept','reject') AND ${inP}`, u.id);
  }
  if (u.role === 'finance') {
    const t = await all(env, `SELECT f.job_id, f.created_at t, (SELECT MIN(created_at) FROM audit_log a WHERE a.entity='job' AND a.entity_id=f.job_id AND a.action='bast') b FROM finance_entries f WHERE f.kind='tagihan' AND f.created_by=? AND substr(f.created_at,1,7)=?`, u.id, P);
    v.f_invoice = ratio(t.filter((x) => !x.b || new Date(x.t + 'Z') - new Date(x.b + 'Z') <= 3 * 864e5).length, t.length);
    const bill = await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE kind='tagihan' AND substr(COALESCE(entry_date,created_at),1,7)=?`, P);
    const got = await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE kind='kas_masuk' AND job_id IN (SELECT job_id FROM finance_entries WHERE kind='tagihan' AND substr(COALESCE(entry_date,created_at),1,7)=?)`, P);
    v.f_collect = bill.s ? Math.min(100, (got.s / bill.s) * 100) : null;
  }
  return v;
}
async function kpiFor(env, u, period) {
  const defs = await kpiDefs(env, u.role);
  const auto = await kpiCompute(env, u, period);
  const manual = await getSetting(env, `kpi_manual:${u.id}:${period}`, null) || (u.role === 'head_bu' ? await getSetting(env, 'kpi_manual', {}) : {});
  let score = 0, wsum = 0;
  const rows = defs.map((d) => {
    const value = d.manual ? (manual[d.key] ?? null) : (auto[d.key] ?? null);
    const pct = value === null || value === undefined ? null : Math.min(100, Math.max(0, (num(value) / d.target) * 100));
    if (pct !== null) { score += pct * d.weight; wsum += d.weight; }
    return { ...d, value: value === null || value === undefined ? null : Math.round(num(value) * 10) / 10, pct };
  });
  return { rows, score: wsum ? score / wsum : null, measured: wsum };
}
const periodOf = (s) => (/^\d{4}-\d{2}$/.test(s || '') ? s : today().slice(0, 7));
async function kpiRoute(req, env, user, seg, m, url) {
  const period = periodOf(url.searchParams.get('period'));
  if (seg[1] === 'config') {
    if (m === 'GET') { if (!KPI_EDIT.includes(user.role)) forbid(); const out = {}; for (const r of Object.keys(KPI_DEFS)) out[r] = await kpiDefs(env, r); return json(out); }
    if (m === 'PUT') {
      if (!KPI_EDIT.includes(user.role)) forbid();
      const b = await body(req); const cfg = {};
      for (const r of Object.keys(KPI_DEFS)) {
        const rows = b[r] || {}; cfg[r] = {}; let tot = 0;
        for (const d of KPI_DEFS[r]) { const x = rows[d.key] || {}; const t = num(x.target) || d.target, w = num(x.weight); cfg[r][d.key] = { target: t, weight: w }; tot += w; }
        if (Math.round(tot) !== 100) bad(`Total bobot KPI ${ROLES[r]} harus 100% (sekarang ${tot}%)`);
      }
      await setSetting(env, 'kpi_config', cfg);
      await audit(env, user, 'ubah_kpi_config', 'kpi', 0, 'Target & bobot KPI diperbarui');
      return json({ ok: true });
    }
  }
  if (seg[1] === 'team' && m === 'GET') {
    if (!KPI_VIEW_ALL.includes(user.role)) forbid();
    const users = await all(env, `SELECT id,name,role FROM users WHERE active=1 AND role IN (${Object.keys(KPI_DEFS).map((r) => `'${r}'`).join(',')}) ORDER BY role, name`);
    const out = [];
    for (const u of users) { const k = await kpiFor(env, u, period); out.push({ id: u.id, name: u.name, role: u.role, roleLabel: ROLES[u.role], score: k.score, measured: k.measured }); }
    return json({ period, users: out });
  }
  if (seg[1] === 'manual' && m === 'PUT') {
    if (!KPI_EDIT.includes(user.role)) forbid('Nilai manual diisi oleh Head BU / Super Admin');
    const b = await body(req);
    const u = await one(env, `SELECT id,name,role FROM users WHERE id=?`, Number(b.user_id));
    if (!u || !KPI_DEFS[u.role]) bad('Pengguna tidak memiliki KPI');
    const p = periodOf(b.period); const vals = {};
    for (const d of KPI_DEFS[u.role]) if (d.manual && b.values?.[d.key] !== undefined && b.values[d.key] !== '') vals[d.key] = num(b.values[d.key]);
    await setSetting(env, `kpi_manual:${u.id}:${p}`, vals);
    await audit(env, user, 'ubah_kpi', 'kpi', u.id, `${u.name} ${p}: ${JSON.stringify(vals)}`);
    return json({ ok: true });
  }
  if (!seg[1] && m === 'GET') {
    const uid = Number(url.searchParams.get('user')) || user.id;
    if (uid !== user.id && !KPI_VIEW_ALL.includes(user.role)) forbid();
    const u = await one(env, `SELECT id,name,role FROM users WHERE id=?`, uid);
    if (!u) notFound();
    if (!KPI_DEFS[u.role]) return json({ user: { ...u, roleLabel: ROLES[u.role] }, period, rows: [], score: null, none: true });
    const k = await kpiFor(env, u, period);
    return json({ user: { ...u, roleLabel: ROLES[u.role] }, period, ...k, canEditManual: KPI_EDIT.includes(user.role) });
  }
  notFound();
}

// ---------------- settings ----------------
async function settingsRoute(req, env, user, seg, m) {
  if (m === 'GET') {
    const imgs = await all(env, `SELECT label, MAX(id) id FROM attachments WHERE entity='site' GROUP BY label`);
    return json({ profile: { ...DEFAULT_PROFILE, ...(await getSetting(env, 'public_profile', {})) }, marginMin: await getSetting(env, 'margin_min', 15), images: Object.fromEntries(imgs.map((x) => [x.label, x.id])), imageSlots: SITE_IMAGES });
  }
  if (m === 'PUT') {
    need(user, 'settings');
    const b = await body(req);
    const old = await getSetting(env, 'public_profile', {});
    const p = {}; Object.keys(DEFAULT_PROFILE).forEach((k) => (p[k] = b.profile && k in b.profile ? str(b.profile[k], 2000) || '' : old[k] ?? DEFAULT_PROFILE[k]));
    await setSetting(env, 'public_profile', p);
    if (b.marginMin !== undefined) await setSetting(env, 'margin_min', Math.max(0, Math.min(100, num(b.marginMin))));
    await audit(env, user, 'ubah_pengaturan', 'settings', 0, 'Profil umum / batas margin diperbarui');
    return json({ ok: true });
  }
  notFound();
}

// ---------------- users ----------------
async function createUser(env, b) {
  const username = str(b.username, 40), name = str(b.name, 100), role = b.role;
  if (!username || !/^[a-zA-Z0-9._-]{3,40}$/.test(username)) bad('Username 3–40 karakter (huruf, angka, titik, garis)');
  if (!name) bad('Nama wajib diisi');
  if (!ROLES[role]) bad('Role tidak valid');
  if (String(b.password || '').length < 8) bad('Password minimal 8 karakter');
  if (await one(env, `SELECT id FROM users WHERE username=? COLLATE NOCASE`, username)) bad('Username sudah dipakai');
  const h = await hashPassword(String(b.password));
  const r = await run(env, `INSERT INTO users(username,name,role,email,phone,pass_hash,salt) VALUES(?,?,?,?,?,?,?)`, username, name, role, str(b.email, 120), str(b.phone, 30), h.hash, h.salt);
  return r.meta.last_row_id;
}
async function userRoute(req, env, user, seg, m) {
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') {
    // daftar ringkas untuk penugasan boleh dilihat semua; detail hanya admin
    const rows = await all(env, `SELECT id,username,name,role,email,phone,active,created_at FROM users ORDER BY active DESC, name`);
    return json(has(user, 'users') ? rows : rows.filter((r) => r.active).map((r) => ({ id: r.id, name: r.name, role: r.role })));
  }
  need(user, 'users');
  if (!id && m === 'POST') {
    const b = await body(req);
    const nid = await createUser(env, b);
    await audit(env, user, 'buat_user', 'users', nid, `${b.username} (${ROLES[b.role]})`);
    return json({ id: nid });
  }
  if (id && m === 'PUT') {
    const b = await body(req);
    const u = await one(env, `SELECT * FROM users WHERE id=?`, id);
    if (!u) notFound();
    if (!ROLES[b.role]) bad('Role tidak valid');
    if (id === user.id && (b.role !== 'super_admin' || !b.active)) bad('Anda tidak dapat menurunkan/menonaktifkan akun sendiri');
    await run(env, `UPDATE users SET name=?, role=?, email=?, phone=?, active=? WHERE id=?`, str(b.name, 100) || u.name, b.role, str(b.email, 120), str(b.phone, 30), b.active ? 1 : 0, id);
    if (b.password) {
      if (String(b.password).length < 8) bad('Password minimal 8 karakter');
      const h = await hashPassword(String(b.password));
      await run(env, `UPDATE users SET pass_hash=?, salt=? WHERE id=?`, h.hash, h.salt, id);
      await run(env, `DELETE FROM sessions WHERE user_id=?`, id);
    }
    if (!b.active) await run(env, `DELETE FROM sessions WHERE user_id=?`, id);
    await audit(env, user, 'ubah_user', 'users', id, `${u.username}: ${ROLES[b.role]}${b.active ? '' : ' (nonaktif)'}${b.password ? ', password direset' : ''}`);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- import / export ----------------
async function importLegacy(req, env, user) {
  need(user, 'users');
  const d = await body(req);
  if (!Array.isArray(d.opportunities) || !Array.isArray(d.partners)) bad('Struktur file cadangan tidak sesuai');
  const map = { 'Belum ditawarkan': 'Diajukan', 'Proses penawaran': 'Penawaran', Negosiasi: 'Penawaran', 'Menang/SPK': 'Menang/SPK', 'Sudah dikontrak vendor lain': 'Sudah dikontrak vendor lain', Selesai: 'Selesai' };
  let no = 0, np = 0;
  for (const o of d.opportunities) {
    if (!o.project) continue;
    const code = await ticket(env, 'PLG');
    const stage = o.qualified && (map[o.status] || 'Diajukan') === 'Diajukan' ? 'Menunggu Go/No-Go' : map[o.status] || 'Diajukan';
    await run(env, `INSERT INTO opportunities(code,project,category,scope,source,value,margin_est,start_date,pic,notes,stage,submitted_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      code, str(o.project), str(o.category), str(o.scope), str(o.source), num(o.value), num(o.margin), str(o.start, 20), str(o.pic), [str(o.notes), `Impor dari versi lokal (status lama: ${o.status || '-'})`].filter(Boolean).join('\n'), stage, user.id);
    no++;
  }
  for (const p of d.partners) {
    if (!p.name) continue;
    const code = await ticket(env, 'MT');
    const status = ['Prospek', 'Verifikasi', 'Tidak aktif'].includes(p.status) ? p.status : p.status === 'Siap komersial' ? 'Verifikasi' : 'Prospek';
    await run(env, `INSERT INTO partners(code,name,category,capacity,contact_person,notes,status,created_by) VALUES(?,?,?,?,?,?,?,?)`, code, str(p.name), str(p.category), str(p.capacity), str(p.contact), [str(p.notes), p.status === 'Siap komersial' ? 'Status lama "Siap komersial" — lengkapi checklist verifikasi lalu tetapkan ulang.' : null].filter(Boolean).join('\n'), status, user.id);
    np++;
  }
  if (d.finance) {
    await setSetting(env, 'opex', Object.entries(OPEX_LEGACY).filter(([k]) => num(d.finance[k]) > 0).map(([k, n]) => ({ name: n, amount: num(d.finance[k]) })));
    if (d.finance.margin) await setSetting(env, 'margin_assumption', num(d.finance.margin));
  }
  if (d.kpi) await setSetting(env, 'kpi_manual', { forecast: num(d.kpi.forecast), milestone: num(d.kpi.milestone), devices: num(d.kpi.devices) });
  await audit(env, user, 'impor', 'settings', 0, `Impor cadangan lokal: ${no} peluang, ${np} mitra`);
  return json({ ok: true, opportunities: no, partners: np });
}
async function exportAll(env, user) {
  if (!['super_admin', 'head_bu'].includes(user.role)) forbid();
  const tables = ['opportunities', 'quotes', 'partners', 'jobs', 'job_updates', 'job_links', 'client_visible', 'finance_entries', 'partner_applications', 'client_inquiries', 'leads', 'herfee_items', 'attachments', 'tasks', 'settings', 'audit_log'];
  const out = { exported_at: new Date().toISOString(), by: user.username };
  for (const t of tables) out[t] = await all(env, `SELECT * FROM ${t}`);
  out.users = await all(env, `SELECT id,username,name,role,email,phone,active,created_at FROM users`);
  await audit(env, user, 'ekspor', 'settings', 0, 'Ekspor cadangan JSON');
  return new Response(JSON.stringify(out, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="Backup_TAJAMA_${today()}.json"` } });
}

// ======================================================================
// Formulir kolaborasi (halaman umum): mitra | investor | produk | proyek
const SITE_IMAGES = { hero: 'Gambar utama (hero)', space: 'Visual kawasan / Folded Wing', herfee: 'Foto HERFEE' };
const JENIS_MAP = { Interior: 'Interior & Furniture', Furniture: 'Interior & Furniture', 'Sofa & Upholstery': 'Sofa & Upholstery', 'Aluminium & Kaca': 'Aluminium & Kaca', Stainless: 'Stainless', 'Welding / Canopy': 'Welding & Canopy', 'Custom / Lainnya': 'Lainnya' };
const INVEST_INTEREST = ['Ekspansi manufaktur', 'Product line', 'Equipment / machinery', 'Gallery / experience', 'Strategic partnership'];
function splitContact(c) {
  const v = String(c || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { email: v.toLowerCase(), phone: '' };
  const d = v.replace(/[^\d+]/g, '');
  if (d.replace(/\D/g, '').length >= 9) return { phone: v, email: null };
  bad('Kontak harus berupa nomor telepon/WhatsApp atau email yang valid');
}
async function publicCollab(req, env) {
  const ip = req.headers.get('cf-connecting-ip') || 'x';
  await rateLimit(env, 'form:' + ip, num(env.FORM_LIMIT) || 6, 3600);
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('multipart/form-data')) bad('Format pengiriman tidak valid');
  const fd = await req.formData();
  if (fd.get('website')) return json({ ok: true, ticket: 'OK' });
  if (!fd.get('t0') || Date.now() - num(fd.get('t0')) < 4000) bad('Mohon isi formulir dengan lengkap terlebih dahulu');
  const g = (k, max = 500) => str(fd.get(k), max);
  const type = String(fd.get('type'));
  const name = g('name', 100);
  if (!name) bad('Nama wajib diisi');
  const contact = g('contact', 120);
  if (!contact) bad('Kontak wajib diisi');
  const c = splitContact(contact);
  const files = fd.getAll('files').filter((f) => typeof f !== 'string' && f.size);
  if (files.length > 5) bad('Maksimal 5 lampiran');
  for (const f of files) { if (f.size > MAX_FILE) bad(`File "${f.name}" melebihi 10 MB`); if (!ALLOWED_MIME.test(f.type || '')) bad(`Jenis file "${f.name}" tidak didukung`); }
  let tk, id, entity = null;
  if (type === 'mitra') {
    const spec = g('specialization', 300);
    if (!g('company', 150) && !name) bad('Isi nama workshop / perusahaan');
    if (!spec) bad('Isi spesialisasi');
    tk = await ticket(env, 'MTR');
    const r = await run(env, `INSERT INTO partner_applications(ticket,company,contact_person,phone,email,city,categories,capacity,message) VALUES(?,?,?,?,?,?,?,?,?)`,
      tk, g('company', 150) || name, name, c.phone, c.email, g('city', 80), spec, g('capacity', 1000), g('message', 2000));
    id = r.meta.last_row_id; entity = 'application';
  } else if (type === 'proyek') {
    const jenis = JENIS_MAP[g('need_type', 50)] ? g('need_type', 50) : 'Custom / Lainnya';
    const story = g('story', 3000);
    if (!story) bad('Ceritakan kebutuhan Anda');
    tk = await ticket(env, 'KRJ');
    const r = await run(env, `INSERT INTO client_inquiries(ticket,company,contact_person,phone,email,company_type,project_name,project_location,categories,scope,budget) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      tk, g('company', 150) || name, name, c.phone, c.email, g('company') ? 'Perusahaan' : 'Perorangan', g('project_name', 200) || `${jenis} — ${name}`, g('location', 200), JENIS_MAP[jenis], story, g('budget', 100));
    id = r.meta.last_row_id; entity = 'inquiry';
  } else if (type === 'investor') {
    const interest = INVEST_INTEREST.includes(g('interest', 60)) ? g('interest', 60) : INVEST_INTEREST[0];
    tk = await ticket(env, 'IVS');
    const r = await run(env, `INSERT INTO leads(kind,ticket,name,org,contact,interest,note) VALUES('investor',?,?,?,?,?,?)`, tk, name, g('org', 150), contact, interest, g('note', 2000));
    id = r.meta.last_row_id; entity = 'lead';
  } else if (type === 'produk') {
    if (!g('idea', 2000)) bad('Ceritakan ide produk / kolaborasi');
    tk = await ticket(env, 'KOL');
    const r = await run(env, `INSERT INTO leads(kind,ticket,name,org,contact,field,assets,idea) VALUES('produk',?,?,?,?,?,?,?)`, tk, name, g('org', 150), contact, g('field', 200), g('assets', 1000), g('idea', 2000));
    id = r.meta.last_row_id; entity = 'lead';
  } else bad('Jenis formulir tidak dikenal');
  for (const f of files) await saveFile(env, f, entity, id, 'Lampiran formulir', null);
  await audit(env, null, 'form_masuk', entity, id, `Formulir umum ${tk}`);
  return json({ ok: true, ticket: tk });
}

// ---------------- leads (investor & kolaborasi produk) ----------------
const LEAD_VIEW = { investor: ['super_admin', 'head_bu', 'manajemen'], produk: ['super_admin', 'head_bu', 'manajemen', 'komersial', 'produksi'] };
const LEAD_EDIT = { investor: ['super_admin', 'head_bu'], produk: ['super_admin', 'head_bu', 'komersial'] };
async function leadRoute(req, env, user, seg, m) {
  const kinds = Object.keys(LEAD_VIEW).filter((k) => LEAD_VIEW[k].includes(user.role));
  if (!kinds.length) forbid();
  const id = seg[1] ? Number(seg[1]) : null;
  if (!id && m === 'GET') return json(await all(env, `SELECT l.*,u.name AS reviewer FROM leads l LEFT JOIN users u ON u.id=l.reviewed_by WHERE kind IN (${kinds.map((k) => `'${k}'`).join(',')}) ORDER BY CASE status WHEN 'Baru' THEN 0 WHEN 'Ditinjau' THEN 1 WHEN 'Ditindaklanjuti' THEN 2 ELSE 3 END, l.id DESC`));
  const l = await one(env, `SELECT * FROM leads WHERE id=?`, id);
  if (!l || !kinds.includes(l.kind)) notFound();
  if (!seg[2] && m === 'GET') return json({ lead: l, attachments: await attachmentsOf(env, 'lead', id), log: await logOf(env, 'lead', id), canEdit: LEAD_EDIT[l.kind].includes(user.role) });
  if (seg[2] === 'action' && m === 'POST') {
    if (!LEAD_EDIT[l.kind].includes(user.role)) forbid();
    const b = await body(req);
    const to = { review: 'Ditinjau', follow: 'Ditindaklanjuti', close: 'Ditutup' }[b.action];
    if (!to) bad('Tindakan tidak dikenal');
    const note = str(b.note);
    if (to === 'Ditutup' && !note) bad('Tulis alasan / hasil akhir');
    await run(env, `UPDATE leads SET status=?, review_note=COALESCE(?,review_note), reviewed_by=? WHERE id=?`, to, note, user.id, id);
    await audit(env, user, b.action, 'lead', id, `Status → ${to}${note ? ' — ' + note : ''}`);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- HERFEE Launch Operations ----------------
const HERFEE_VIEW = ['super_admin', 'head_bu', 'herfee', 'manajemen'];
const HERFEE_EDIT = ['super_admin', 'head_bu', 'herfee'];
const HERFEE_SIGN = ['super_admin', 'head_bu'];
const HF_GATES = [
  ['G0', 'Brand & Feasibility', 'W1–2', 'Keputusan positioning, logo dan kebutuhan bisnis; audit awal izin & fungsi.'],
  ['G1', 'Technical Freeze', 'W3–5', 'DED, struktur folded wing, layout, keselamatan dan utilitas disetujui.'],
  ['G2', 'Build & Procurement', 'W6–10', 'Area bar, kelistrikan, plumbing, equipment dan tanaman terpasang.'],
  ['G3', 'Menu & SOP Lab', 'W9–12', 'Recipe, HPP, tasting, SOP, POS, inventory dan training.'],
  ['G4', 'Soft Opening', 'W13–14', 'Uji tamu terbatas, complaint, ketepatan waktu dan pengalaman.'],
  ['G5', 'Public Launch', 'W15–16', 'Hanya jika semua critical gate aman dan lulus.'],
];
const HF_TASKS = [
  ['T01', 'Penyelarasan konsep TAJAMA × HERFEE', 'G0', 'W1', 'Sponsor / Brand Owner', 'Tinggi'],
  ['T02', 'Verifikasi ruang lingkup PBG dan perubahan desain', 'G0', 'W2', 'Engineering & Facility', 'Kritis'],
  ['T03', 'Audit kebutuhan operasional & layout customer journey', 'G0', 'W2', 'Launch Manager', 'Tinggi'],
  ['T04', 'Pemeriksaan risiko merek/desain & domain', 'G0', 'W2', 'Media & Community', 'Tinggi'],
  ['T05', 'Final DED koneksi folded wing & galeri', 'G1', 'W4', 'Engineering & Facility', 'Kritis'],
  ['T06', 'Review struktur & sign-off ahli', 'G1', 'W5', 'Engineering & Facility', 'Kritis'],
  ['T07', 'Rancang jalur evakuasi, sanitasi & drainase', 'G1', 'W5', 'Engineering & Facility', 'Kritis'],
  ['T08', 'Final BOQ, RAB, vendor & cashflow', 'G1', 'W5', 'Finance / Procurement', 'Tinggi'],
  ['T09', 'Procurement mesin kopi, grinder, slow juicer', 'G2', 'W8', 'Finance / Procurement', 'Tinggi'],
  ['T10', 'Bangun MEP bar, pantry, drainase, wastafel', 'G2', 'W9', 'Engineering & Facility', 'Kritis'],
  ['T11', 'Instalasi planting, hidroponik & akuaponik', 'G2', 'W10', 'Engineering & Facility', 'Sedang'],
  ['T12', 'Uji beban, utility & safety commissioning', 'G2', 'W10', 'Engineering & Facility', 'Kritis'],
  ['T13', 'Uji 8 resep dan blind tasting', 'G3', 'W11', 'Beverage / Lab', 'Tinggi'],
  ['T14', 'Buat recipe card, costing dan alergen', 'G3', 'W11', 'Beverage / Lab', 'Kritis'],
  ['T15', 'SOP kebersihan, penyimpanan & QC', 'G3', 'W12', 'Beverage / Lab', 'Kritis'],
  ['T16', 'Rekrut, latih dan simulasi shift bar', 'G3', 'W12', 'Beverage / Lab', 'Tinggi'],
  ['T17', 'Siapkan brand social kit + 12 konten', 'G3', 'W12', 'Media & Community', 'Sedang'],
  ['T18', 'Uji pembayaran, POS dan stok', 'G4', 'W13', 'Finance / Procurement', 'Tinggi'],
  ['T19', 'Lakukan soft opening terbatas', 'G4', 'W13', 'Launch Manager', 'Tinggi'],
  ['T20', 'Audit keluhan, QC dan service time', 'G4', 'W14', 'Beverage / Lab', 'Kritis'],
  ['T21', 'Simulasikan community gathering', 'G4', 'W14', 'Media & Community', 'Sedang'],
  ['T22', 'Final sign-off izin, safety, SOP dan branding', 'G5', 'W15', 'Sponsor / Brand Owner', 'Kritis'],
  ['T23', 'Persiapkan kalender komunitas 90 hari', 'G5', 'W15', 'Media & Community', 'Sedang'],
  ['T24', 'Publikasi launch dan monitoring 7 hari', 'G5', 'W16', 'Launch Manager', 'Tinggi'],
];
const HF_VALIDATIONS = [
  ['V01', 'Izin & legal', 'Kritis', 'Kesesuaian izin kegiatan usaha, PBG/perubahan dan dokumen terkait telah diverifikasi.'],
  ['V02', 'DED & Struktur', 'Kritis', 'Folded wing, kolom, sambungan dan pedestal disetujui penanggung jawab teknis.'],
  ['V03', 'Fire & Egress', 'Kritis', 'Akses evakuasi, APAR, kelistrikan, ventilasi, beban dan kapasitas aman.'],
  ['V04', 'Food safety', 'Kritis', 'Air bersih, limbah, hygiene, storage, suhu dan alergen telah lolos audit.'],
  ['V05', 'Recipe QC', 'Kritis', 'Recipe card, batch test, sensory dan costing disetujui Lab Manager.'],
  ['V06', 'People & Training', 'Tinggi', 'Barista/operasional memenuhi kompetensi dan simulasi shift.'],
  ['V07', 'POS & Inventory', 'Tinggi', 'Pembayaran, stock opname, supplier fallback siap.'],
  ['V08', 'Community Readiness', 'Sedang', 'Aturan ruang, keselamatan tamu dan agenda percobaan jelas.'],
  ['V09', 'Media Readiness', 'Sedang', 'Konten, caption, permissions, logo dan fakta tervalidasi.'],
  ['V10', 'Brand Rights', 'Tinggi', 'Pencarian merek serta legal review kemiripan logo dilaksanakan.'],
];
const HF_KPIS = [
  ['K01', 'Pra-buka', 'Gate kritis disahkan', '>=', 100, '%', 'Gate critical pass / total critical gates × 100', 'Manual: hanya gate lulus formal, tidak cukup progres pekerjaan.'],
  ['K02', 'Pra-buka', 'Resep lolos blind test', '>=', 80, '%', 'Resep lolos / seluruh resep diuji × 100', 'Target pilot; standar rasa harus ditetapkan sebelum uji.'],
  ['K03', 'Pra-buka', 'SOP kritis disahkan', '>=', 100, '%', 'SOP critical approved / seluruh SOP critical × 100', 'Food safety, pembersihan, penyimpanan dan incident response.'],
  ['K04', 'Pra-buka', 'Konten launch siap', '>=', 12, 'post', 'Jumlah konten final siap unggah dalam 30 hari', 'Tiap konten melalui review brand dan fakta.'],
  ['K05', 'Operasional', 'Pelanggan repeat 90 hari', '>=', 25, '%', 'Pelanggan unik repeat / pelanggan eligible × 100', 'Dihitung setelah 90 hari; target hipotesis.'],
  ['K06', 'Operasional', 'Drink QC pass rate', '>=', 95, '%', 'Sampel order lolos QC / order diuji × 100', 'Audit harian dan dicatat oleh Lab Manager.'],
  ['K07', 'Operasional', 'Order selesai ≤8 menit', '>=', 80, '%', 'Order tepat SLA / total order terukur × 100', 'Mulai order confirmed hingga handoff.'],
  ['K08', 'Operasional', 'Aktivasi komunitas', '>=', 2, 'acara/bln', 'Acara komunitas benar-benar terlaksana / bulan', 'Dokumentasi, attendance, hasil.'],
  ['K09', 'Operasional', 'Beverage COGS', '<=', 35, '%', 'HPP beverage terjual / revenue beverage × 100', 'Target awal, revisi setelah HPP dan harga menu final.'],
];
async function herfeeState(env) {
  const rows = await all(env, `SELECT h.kind,h.key,h.data,h.updated_at,u.name AS by_name FROM herfee_items h LEFT JOIN users u ON u.id=h.updated_by`);
  const ov = {}; rows.forEach((r) => { try { ov[r.kind + ':' + r.key] = { ...JSON.parse(r.data), updated_at: r.updated_at, updated_by_name: r.by_name }; } catch {} });
  const o = (k, key) => ov[k + ':' + key] || {};
  return {
    gates: HF_GATES.map(([id, name, week, desc]) => ({ id, name, week, desc, status: 'Rencana', evidence: '', ...o('gate', id) })),
    tasks: HF_TASKS.map(([id, title, gate, week, manager, priority]) => ({ id, title, gate, week, manager, priority, status: 'Belum mulai', note: '', pic_id: null, ...o('task', id) })),
    validations: HF_VALIDATIONS.map(([id, area, level, desc]) => ({ id, area, level, desc, passed: false, evidence: '', ...o('validation', id) })),
    kpis: HF_KPIS.map(([id, phase, name, cmp, target, unit, formula, note]) => ({ id, phase, name, cmp, target, unit, formula, note, actual: null, ...o('kpi', id) })),
  };
}
async function herfeeRoute(req, env, user, seg, m) {
  if (!HERFEE_VIEW.includes(user.role)) forbid();
  if (!seg[1] && m === 'GET') {
    const st = await herfeeState(env);
    return json({ ...st, canEdit: HERFEE_EDIT.includes(user.role), canSign: HERFEE_SIGN.includes(user.role), attachments: await attachmentsOf(env, 'herfee', 1), log: await logOf(env, 'herfee', 1) });
  }
  if (m === 'PUT' && seg[1] && seg[2]) {
    if (!HERFEE_EDIT.includes(user.role)) forbid();
    const kind = seg[1], key = String(seg[2]).toUpperCase();
    const st = await herfeeState(env);
    const list = { gate: st.gates, task: st.tasks, validation: st.validations, kpi: st.kpis }[kind];
    if (!list) notFound();
    const cur = list.find((x) => x.id === key);
    if (!cur) notFound();
    const b = await body(req);
    const keep = (o) => { const out = {}; for (const k of Object.keys(o)) if (o[k] !== undefined) out[k] = o[k]; return out; };
    let data, label;
    if (kind === 'gate') {
      const status = b.status ?? cur.status;
      if (!['Rencana', 'Berjalan', 'Tertahan', 'Lulus'].includes(status)) bad('Status gate tidak valid');
      if (status === 'Lulus' && cur.status !== 'Lulus' && !HERFEE_SIGN.includes(user.role)) forbid('Gate hanya dapat disahkan (Lulus) oleh Head BU / Super Admin');
      const evidence = b.evidence !== undefined ? str(b.evidence, 2000) || '' : cur.evidence;
      if (status === 'Lulus' && !evidence) bad('Isi bukti sign-off sebelum gate dinyatakan Lulus');
      data = { status, evidence }; label = `Gate ${key} → ${status}`;
    } else if (kind === 'task') {
      const status = b.status ?? cur.status;
      if (!['Belum mulai', 'Berjalan', 'Tertahan', 'Selesai'].includes(status)) bad('Status tugas tidak valid');
      let pic = b.pic_id !== undefined ? (b.pic_id ? Number(b.pic_id) : null) : cur.pic_id;
      if (pic && !(await one(env, `SELECT id FROM users WHERE id=? AND active=1`, pic))) bad('PIC tidak valid');
      data = { status, note: b.note !== undefined ? str(b.note, 2000) || '' : cur.note, pic_id: pic }; label = `Tugas ${key} → ${status}`;
    } else if (kind === 'validation') {
      const evidence = b.evidence !== undefined ? str(b.evidence, 2000) || '' : cur.evidence;
      const passed = b.passed !== undefined ? !!b.passed : cur.passed;
      if (passed && !cur.passed && !HERFEE_SIGN.includes(user.role)) forbid('Validasi hanya dapat disahkan oleh Head BU / Super Admin');
      if (passed && !evidence) bad('Isi bukti verifikasi sebelum disahkan');
      data = { evidence, passed }; label = `Validasi ${cur.area} → ${passed ? 'Lulus' : 'Belum lulus'}`;
    } else {
      const actual = b.actual === '' || b.actual === null ? null : b.actual !== undefined ? num(b.actual) : cur.actual;
      data = { actual, evidence: b.evidence !== undefined ? str(b.evidence, 1000) || '' : cur.evidence || '' }; label = `KPI ${cur.name} aktual = ${actual ?? 'kosong'}`;
    }
    await run(env, `INSERT INTO herfee_items(kind,key,data,updated_by,updated_at) VALUES(?,?,?,?,datetime('now')) ON CONFLICT(kind,key) DO UPDATE SET data=excluded.data, updated_by=excluded.updated_by, updated_at=excluded.updated_at`, kind, key, JSON.stringify(keep(data)), user.id);
    await audit(env, user, 'herfee_' + kind, 'herfee', 1, label);
    return json({ ok: true });
  }
  notFound();
}

// ---------------- integrasi MAW Group (Natara / Bangun Nusa) ----------------
const INT = makeIntegrasi({ one, all, run, json, bad, forbid, notFound, num, str, audit, nextNumber, ticket, ensureJobLink, saveFile, body, today, has, HttpError, cekHapusJob: (env, jid) => TU.cekHapusJob(env, jid) });
const SIP = makeSipatuo({ hashPassword, safeEqual, audit, sessionCookie, ringkasHerfee: (env) => HB.ringkas(env), ringkasKeuangan: ringkasKeuanganMaw });
// Keuangan TAJAMA untuk dasbor Direksi MAW Group OS (tanpa rincian OPEX).
async function ringkasKeuanganMaw(env) {
  const f = await financeSummary(env);
  const opexTotal = (await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE kind='opex'`)).s;
  const kontrak = await one(env, `SELECT COALESCE(SUM(contract_value),0) s FROM jobs WHERE status NOT IN ('Selesai','Lunas','Batal')`);
  const pipeline = await one(env, `SELECT COALESCE(SUM(value),0) s FROM opportunities WHERE stage NOT IN ('Menang/SPK','Selesai','Kalah','No-Go','Menang','Sudah dikontrak vendor lain')`);
  return { bulan: f.month, kasMasukBulan: f.cashInMonth, bayarMitraBulan: f.partnerPaidMonth, opexBulan: f.opexMonth, bersihBulan: f.netMonth,
    kasMasuk: f.totalCashIn, bayarMitra: f.totalPartnerPaid, opex: opexTotal, piutang: f.receivable, kontrakBerjalan: kontrak.s, pipeline: pipeline.s, kebutuhanBulanan: f.monthlyNeed, ...((await TU.ringkas(env)) || {}) };
}
const TU = makeTagihanUnit({ one, all, run, json, bad, forbid, notFound, num, str, audit, saveFile, body, today });
const DA = makeDaarp({ one, all, run, json, bad, forbid, notFound, str, audit, body, ticket });
const HB = makeHerfeeBisnis({ one, all, run, json, bad, forbid, notFound, str, audit, body, ticket, today, VIEW: HERFEE_VIEW, EDIT: HERFEE_EDIT, gateTotal: HF_GATES.length, taskTotal: HF_TASKS.length });
