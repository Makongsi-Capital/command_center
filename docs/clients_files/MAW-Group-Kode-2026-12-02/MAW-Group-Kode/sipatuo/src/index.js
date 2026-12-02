// MAW Group OS (dulu MAW Group) — pintu login & dashboard holding (Cloudflare Worker)
import { logoRespon } from './lib/logo.js';
import { html, redirect, layoutMasuk } from './lib/html.js';
import { userDariSesi } from './lib/auth.js';
import * as portal from './pages/portal.js';
import * as admin from './pages/admin.js';
import * as holding from './pages/holding.js';
import * as publik from './pages/public.js';

const tidakAda = () => html(layoutMasuk('Tidak ditemukan', '<span class="eyebrow dot">404</span><h1>Halaman tidak ditemukan</h1><p>Alamat yang Anda buka tidak tersedia.</p><a class="btn" href="/">Ke beranda</a>'), 404);
const dilarang = () => html(layoutMasuk('Tidak ada akses', '<span class="eyebrow dot">403</span><h1>Tidak ada akses</h1><p>Akun Anda tidak punya akses ke halaman ini.</p><a class="btn" href="/portal">Ke portal</a>'), 403);

// POST hanya diterima dari origin yang sama (perlindungan CSRF tambahan selain SameSite)
function originAman(request, url) {
  const origin = request.headers.get('Origin');
  return !origin || origin === url.origin;
}

async function router(request, env) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (p.startsWith('/logo/')) { const lg = logoRespon(p); if (lg) return lg; }
  const m = request.method;

  if (m === 'POST' && !originAman(request, url)) return html('Origin tidak valid', 403);

  // ---------- Publik ----------
  // Halaman publik hanya berisi profil grup & unit serta formulir kontak — tidak ada data internal.
  if (m === 'GET' && p === '/') return publik.beranda(env);
  if (p === '/kontak') return m === 'POST' ? publik.kirimKontak(env, request) : publik.halamanKontak(env, url);
  if (p === '/login') return m === 'POST' ? portal.prosesLogin(env, request) : portal.formLogin(env, url);
  if (p === '/setup') return (m === 'POST' ? await portal.prosesSetup(env, request) : await portal.formSetup(env, url)) || tidakAda();
  if (m === 'POST' && p === '/logout') return portal.logout(env, request);
  if (m === 'GET' && p === '/health') return new Response('ok');

  // ---------- Internal ----------
  if (['/portal', '/admin', '/masuk', '/holding'].some((x) => p === x || p.startsWith(x + '/'))) {
    const user = await userDariSesi(env, request);
    if (!user) return redirect('/login');

    const semua = user.superAdmin || user.direksi;
    if (m === 'GET' && p === '/portal') return semua ? holding.commandCenter(env, user, url) : portal.berandaPortal(env, user, url);
    if (p.startsWith('/holding')) {
      if (!semua) return dilarang();
      if (m === 'GET' && p === '/holding/unit') return holding.businessUnits(env, user, url);
      if (m === 'GET' && p === '/holding/keuangan') return holding.keuanganGrup(env, user, url);
      if (m === 'GET' && p === '/holding/proyek') return holding.proyekNatara(env, user, url);
      if (m === 'GET' && p === '/holding/antar-unit') return holding.antarUnit(env, user, url);
      if (m === 'GET' && p === '/holding/laporan-pelatihan') return holding.laporanPelatihan(env, user, url);
      { const lp = p.match(/^\/holding\/laporan-pelatihan\/(\d+)(\/cetak)?$/);
        if (lp && m === 'GET' && lp[2]) return holding.cetakLaporanPelatihan(env, user, url, Number(lp[1]));
        if (lp && m === 'POST' && !lp[2]) return holding.tanggapiLaporanPelatihan(env, user, url, Number(lp[1]), request); }
      if (m === 'GET' && p === '/holding/laporan') return holding.laporan(env, user, url);
      if (m === 'GET' && p === '/holding/laporan.xlsx') return holding.laporanXlsx(env, user, url);
      return tidakAda();
    }
    if (m === 'GET' && p === '/portal/pesan') return portal.pesanMasuk(env, user, url);
    let r = p.match(/^\/portal\/pesan\/(\d+)$/);
    if (m === 'POST' && r) return (await portal.ubahPesan(env, user, Number(r[1]), request)) || dilarang();
    if (p === '/portal/akun') return m === 'POST' ? portal.gantiPassword(env, user, request) : portal.halamanAkun(user, url);

    let k = p.match(/^\/masuk\/([A-Z]+)$/);
    if (m === 'GET' && k) return (await portal.masukUnit(env, user, k[1])) || tidakAda();

    if (p.startsWith('/admin')) {
      if (!user.superAdmin) return dilarang();
      if (m === 'GET' && p === '/admin/users') return admin.daftarUser(env, user, url);
      if (p === '/admin/users/impor') return m === 'POST' ? admin.prosesImpor(env, user, request) : admin.formImpor(user, url);
      if (p === '/admin/users/baru') return m === 'POST' ? admin.simpanUserBaru(env, user, request) : admin.formUserBaru(user, url);
      if ((r = p.match(/^\/admin\/users\/(\d+)$/))) return (m === 'POST' ? await admin.simpanUser(env, user, Number(r[1]), request) : await admin.formUser(env, user, Number(r[1]), url)) || tidakAda();
      if (m === 'POST' && (r = p.match(/^\/admin\/users\/(\d+)\/reset$/))) return admin.resetPassword(env, user, Number(r[1]), request);
      if (m === 'POST' && (r = p.match(/^\/admin\/users\/(\d+)\/role$/))) return admin.tambahRole(env, user, Number(r[1]), request);
      if (m === 'POST' && (r = p.match(/^\/admin\/users\/(\d+)\/role-hapus$/))) return admin.hapusRole(env, user, Number(r[1]), request);
      if (m === 'GET' && p === '/admin/unit') return admin.halamanUnit(env, user, url);
      if (m === 'POST' && (r = p.match(/^\/admin\/unit\/([A-Z]+)$/))) return (await admin.simpanUnit(env, user, r[1], request)) || tidakAda();
      if (m === 'POST' && p === '/admin/konten') return admin.simpanKonten(env, user, request);
    }
    return tidakAda();
  }

  // Halaman profil unit: /natara, /bangun-nusa, dst. (hanya unit yang ditampilkan publik)
  const s = p.match(/^\/([a-z0-9-]{2,40})$/);
  if (m === 'GET' && s) return (await publik.halamanUnit(env, s[1], url)) || tidakAda();

  return tidakAda();
}

export default {
  async fetch(request, env) {
    try {
      return await router(request, env);
    } catch (e) {
      console.error('galat', JSON.stringify({ path: new URL(request.url).pathname, pesan: e?.message, sebab: e?.cause?.message, stack: String(e?.stack || '').slice(0, 600) }));
      return html('<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:40px">Terjadi kesalahan. Silakan coba lagi.</p>', 500);
    }
  },
  // Bersihkan sesi kedaluwarsa setiap hari
  async scheduled(_event, env) {
    await env.DB.prepare('DELETE FROM sessions WHERE kedaluwarsa < ?').bind(new Date().toISOString()).run();
  },
};
