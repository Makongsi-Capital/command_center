// Website ATI (Akademi Tukang Indonesia) — Cloudflare Worker + D1.
// Pemilik data tukang, level, nilai skill, asesmen, pelatihan, masalah lapangan, permintaan tukang dari unit,
// dan request material ATI ke Bangun Nusa. KENDALI menyimpan salinan tukang untuk absensi & upah.
import { logoRespon } from './lib/logo.js';
import { terimaApi as tuApi, rute as tuRute, prosesOutbox as tuOutbox, skripRespon, hitungPerlu as tuPerlu } from './lib/tagihan-unit.js';
import { K as KEU } from './lib/tagihan-konfig.js';
import { html, redirect } from './lib/html.js';
import { userDariSesi } from './lib/auth.js';
import { boleh } from './lib/akses.js';
import { bacaMasuk, jsonRes, prosesOutbox } from './lib/antarunit.js';
import * as akun from './pages/akun.js';
import * as tukang from './pages/tukang.js';
import * as nilai from './pages/nilai.js';
import * as permintaan from './pages/permintaan.js';
import * as masalah from './pages/masalah.js';
import * as material from './pages/material.js';
import * as dasbor from './pages/dasbor.js';

const tidakAda = () => html('<!doctype html><meta charset="utf-8"><title>Tidak ditemukan</title><p style="font-family:system-ui;padding:40px">Halaman tidak ditemukan. <a href="/">Ke beranda</a></p>', 404);
const dilarang = () => html('<!doctype html><meta charset="utf-8"><title>Dilarang</title><p style="font-family:system-ui;padding:40px">Anda tidak punya akses ke halaman ini. <a href="/ati">Kembali</a></p>', 403);
const originAman = (request, url) => { const o = request.headers.get('Origin'); return !o || o === url.origin; };

async function api(request, env, p) {
  if (p === '/api/sipatuo/verify-login') return akun.verifyLogin(env, request);
  if (p === '/api/sipatuo/ringkasan') return akun.ringkasan(env, request);
  if (p === '/api/sipatuo/laporan-pelatihan') return akun.tanggapiLaporan(env, request);
  if (p === '/api/tagihan-unit') return tuApi(env, request, KEU);
  if (p === '/api/bangun-nusa/status') return material.bnStatus(env, request);
  const m = p.match(/^\/api\/unit\/permintaan(?:\/(status|selesai|batal|ubah|hapus))?$/);
  if (m) {
    const r = await bacaMasuk(env, request, 'NK');
    if (!r.ok) return r.res;
    return permintaan.api(env, m[1] || '', r.body || {});
  }
  return jsonRes({ ok: false, message: 'Tidak ditemukan.' }, 404);
}

async function router(request, env) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (p.startsWith('/logo/')) { const lg = logoRespon(p); if (lg) return lg; }
  if (p === '/tu.js') return skripRespon();
  const m = request.method;

  if (p.startsWith('/api/')) {
    if (m !== 'POST') return jsonRes({ ok: false, message: 'Gunakan POST.' }, 405);
    return api(request, env, p);
  }
  if (m === 'POST' && !originAman(request, url)) return html('Origin tidak valid', 403);

  if (m === 'GET' && p === '/') return dasbor.beranda(env);
  if (p === '/login') return m === 'POST' ? akun.prosesLogin(env, request) : akun.formLogin(env, url);
  if (p === '/setup') return (m === 'POST' ? await akun.prosesSetup(env, request) : await akun.formSetup(env, url)) || tidakAda();
  if (m === 'GET' && p === '/sso') return akun.sso(env, url);
  if (m === 'POST' && p === '/logout') return akun.logout(env, request);
  if (m === 'GET' && p === '/health') return new Response('ok');

  if (!(p === '/ati' || p.startsWith('/ati/'))) return tidakAda();
  const user = await userDariSesi(env, request);
  if (!user) return redirect('/login');
  if (KEU.bolehLihat(user)) { try { user.tuPerlu = (await tuPerlu(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10))).total; } catch { /* abaikan */ } }
  const G = m === 'GET', P = m === 'POST', bo = (a) => boleh(user, a);
  let r;

  if (G && p === '/ati') return dasbor.dashboard(env, user, url);
  if ((r = await tuRute(env, user, request, url, p, KEU))) return r;
  if (p === '/ati/akun') return P ? akun.gantiPassword(env, user, request) : akun.halamanAkun(user, url);

  // Tukang
  if (G && p === '/ati/tukang') return tukang.daftar(env, user, url);
  if (p === '/ati/tukang/baru') { if (!bo('tukang')) return dilarang(); return P ? tukang.simpan(env, user, null, request) : tukang.form(env, user, null, url); }
  if ((r = p.match(/^\/ati\/tukang\/(\d+)$/))) { if (G) return (await tukang.detail(env, user, Number(r[1]), url)) || tidakAda(); if (!bo('tukang')) return dilarang(); return (await tukang.simpan(env, user, Number(r[1]), request)) || tidakAda(); }
  if (P && (r = p.match(/^\/ati\/tukang\/(\d+)\/hapus$/))) return bo('tukang') ? (await tukang.hapus(env, user, Number(r[1]))) || tidakAda() : dilarang();
  if (G && (r = p.match(/^\/ati\/tukang\/(\d+)\/ubah$/))) return bo('tukang') ? (await tukang.form(env, user, Number(r[1]), url)) || tidakAda() : dilarang();

  // Asesmen & pelatihan
  if (G && p === '/ati/asesmen') return nilai.daftarAsesmen(env, user, url);
  if (p === '/ati/asesmen/baru') { if (!bo('nilai')) return dilarang(); return P ? nilai.simpanAsesmen(env, user, request) : nilai.formAsesmen(env, user, url); }
  if (G && p === '/ati/pelatihan') return nilai.daftarPelatihan(env, user, url);
  if (P && p === '/ati/pelatihan/baru') return bo('pelatihan') ? nilai.simpanPelatihan(env, user, null, request) : dilarang();
  if ((r = p.match(/^\/ati\/pelatihan\/(\d+)$/))) { if (G) return (await nilai.detailPelatihan(env, user, Number(r[1]), url)) || tidakAda(); return bo('pelatihan') ? (await nilai.simpanPelatihan(env, user, Number(r[1]), request)) || tidakAda() : dilarang(); }
  if (P && (r = p.match(/^\/ati\/pelatihan\/(\d+)\/peserta$/))) return bo('pelatihan') ? (await nilai.tambahPeserta(env, user, Number(r[1]), request)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/ati\/pelatihan\/(\d+)\/laporan$/))) return bo('pelatihan') ? (await nilai.simpanLaporanPelatihan(env, user, Number(r[1]), request)) || tidakAda() : dilarang();
  if (G && (r = p.match(/^\/ati\/pelatihan\/(\d+)\/laporan\/cetak$/))) return (await nilai.cetakLaporanPelatihan(env, Number(r[1]))) || tidakAda();
  if (P && (r = p.match(/^\/ati\/pelatihan\/(\d+)\/hasil$/))) return bo('pelatihan') ? (await nilai.simpanHasil(env, user, Number(r[1]), request)) || tidakAda() : dilarang();

  // Permintaan tukang
  if (G && p === '/ati/permintaan') return permintaan.daftar(env, user, url);
  if (G && (r = p.match(/^\/ati\/permintaan\/(\d+)$/))) return (await permintaan.detail(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/ati\/permintaan\/(\d+)\/(aksi|tugaskan|tarik)$/))) { if (!bo('salurkan')) return dilarang(); return (await permintaan[r[2]](env, user, Number(r[1]), request)) || tidakAda(); }

  // Masalah lapangan
  if (G && p === '/ati/masalah') return masalah.daftar(env, user, url);
  if (P && p === '/ati/masalah/baru') return bo('masalah') ? masalah.simpan(env, user, request) : dilarang();
  if (G && (r = p.match(/^\/ati\/masalah\/(\d+)$/))) return (await masalah.detail(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/ati\/masalah\/(\d+)\/status$/))) return (await masalah.ubahStatus(env, user, Number(r[1]), request)) || tidakAda();
  if (P && (r = p.match(/^\/ati\/masalah\/(\d+)\/evaluasi$/))) return bo('evaluasi') ? (await masalah.evaluasi(env, user, Number(r[1]), request)) || tidakAda() : dilarang();

  // Request material
  if (G && p === '/ati/material') return material.daftar(env, user, url);
  if (p === '/ati/material/baru') { if (!bo('mrBuat')) return dilarang(); return P ? material.simpan(env, user, null, request) : material.form(env, user, null, url); }
  if ((r = p.match(/^\/ati\/material\/(\d+)$/))) { if (G) return (await material.detail(env, user, Number(r[1]), url)) || tidakAda(); return bo('mrBuat') ? material.simpan(env, user, Number(r[1]), request) : dilarang(); }
  if (G && (r = p.match(/^\/ati\/material\/(\d+)\/ubah$/))) return bo('mrBuat') ? (await material.form(env, user, Number(r[1]), url)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/ati\/material\/(\d+)\/(aksi|nego|terima)$/))) return (await material[r[2]](env, user, Number(r[1]), request)) || tidakAda();

  // Kepala ATI
  if (p === '/ati/profil') { if (!akun.bolehProfil(user)) return dilarang(); return request.method === 'POST' ? akun.simpanProfilPerusahaan(env, user, request) : akun.halamanProfilPerusahaan(env, user, url); }
  if (p.startsWith('/ati/pengguna') || p.startsWith('/ati/pengaturan') || p === '/ati/impor') {
    if (!user.superAdmin) return dilarang();
    if (p === '/ati/pengguna') return P ? akun.tambahPengguna(env, user, request) : akun.daftarPengguna(env, user, url);
    if ((r = p.match(/^\/ati\/pengguna\/(\d+)$/))) return (P ? await akun.simpanPengguna(env, user, Number(r[1]), request) : await akun.formPengguna(env, user, Number(r[1]), url)) || tidakAda();
    if (P && (r = p.match(/^\/ati\/pengguna\/(\d+)\/password$/))) return (await akun.aturPassword(env, user, Number(r[1]), request)) || tidakAda();
    if (p === '/ati/pengaturan') return P ? akun.simpanPengaturan(env, user, request) : akun.halamanPengaturan(env, user, url);
    if (P && p === '/ati/pengaturan/skill') return akun.simpanSkill(env, user, request);
    if (p === '/ati/impor') return P ? dasbor.prosesImpor(env, user) : dasbor.formImpor(env, user, url);
  }
  return tidakAda();
}

// Akun Cloudflare gratis dibatasi 5 cron → kiriman tertunda (outbox) & bersih-bersih dijalankan
// sambil lalu saat website dipakai, paling sering sekali per menit per instance.
let terakhirOutbox = 0, terakhirBersih = 0;
async function rawat(env) {
  const now = Date.now();
  if (now - terakhirOutbox > 60_000) { terakhirOutbox = now; try { await prosesOutbox(env, 20); await tuOutbox(env, KEU); } catch (e) { console.error('outbox', e?.message); } }
  if (now - terakhirBersih > 6 * 3600_000) {
    terakhirBersih = now;
    try {
      await env.DB.prepare('DELETE FROM sessions WHERE kedaluwarsa < ?').bind(new Date().toISOString()).run();
      await env.DB.prepare('DELETE FROM sso_jti WHERE exp < ?').bind(Math.floor(now / 1000) - 3600).run();
    } catch (e) { console.error('bersih gagal', e?.message); }
  }
}

export default {
  async fetch(request, env, ctx) {
    try {
      ctx?.waitUntil?.(rawat(env));
      return await router(request, env);
    } catch (e) {
      console.error('galat', JSON.stringify({ path: new URL(request.url).pathname, pesan: e?.message, stack: String(e?.stack || '').slice(0, 600) }));
      if (new URL(request.url).pathname.startsWith('/api/')) return jsonRes({ ok: false, message: 'Terjadi kesalahan di website ATI.' }, 500);
      return html('<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:40px">Terjadi kesalahan. Silakan coba lagi.</p>', 500);
    }
  },
  // Bila kelak akun memakai Workers Paid, cron dapat ditambahkan lagi di wrangler.toml.
  async scheduled(event, env) { await prosesOutbox(env, 50); },
};
