// Website DAARP Architect — Cloudflare Worker + D1 + R2.
// Proyek desain & tahapan, daftar gambar & revisi, permintaan gambar dari Natara (KENDALI) & TAJAMA, serah terima gambar.
import { logoRespon } from './lib/logo.js';
import { terimaApi as tuApi, rute as tuRute, prosesOutbox as tuOutbox, skripRespon, hitungPerlu as tuPerlu } from './lib/tagihan-unit.js';
import { K as KEU } from './lib/tagihan-konfig.js';
import { html, redirect } from './lib/html.js';
import { userDariSesi } from './lib/auth.js';
import { boleh } from './lib/akses.js';
import { bacaMasuk, jsonRes, prosesOutbox } from './lib/antarunit.js';
import * as akun from './pages/akun.js';
import * as proyek from './pages/proyek.js';
import * as permintaan from './pages/permintaan.js';
import * as st from './pages/serahterima.js';
import * as dasbor from './pages/dasbor.js';

const tidakAda = () => html('<!doctype html><meta charset="utf-8"><title>Tidak ditemukan</title><p style="font-family:system-ui;padding:40px">Halaman tidak ditemukan. <a href="/">Ke beranda</a></p>', 404);
const dilarang = () => html('<!doctype html><meta charset="utf-8"><title>Dilarang</title><p style="font-family:system-ui;padding:40px">Anda tidak punya akses ke halaman ini. <a href="/daarp">Kembali</a></p>', 403);
const originAman = (request, url) => { const o = request.headers.get('Origin'); return !o || o === url.origin; };

async function api(request, env, p) {
  if (p === '/api/sipatuo/verify-login') return akun.verifyLogin(env, request);
  if (p === '/api/sipatuo/ringkasan') return akun.ringkasan(env, request);
  if (p === '/api/tagihan-unit') return tuApi(env, request, KEU);
  const m = p.match(/^\/api\/unit\/gambar(?:\/(status|tanggapan|batal|ubah|hapus))?$/);
  if (m) {
    const r = await bacaMasuk(env, request);
    if (!r.ok) return r.res;
    return permintaan.api(env, r.unit, m[1] || '', r.body || {});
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
  let r;
  // Unduhan gambar oleh penerima serah terima (tautan acak, tanpa login)
  if (m === 'GET' && (r = p.match(/^\/berkas\/([0-9a-f]{48})(?:\/[^/]*)?$/))) return (await proyek.berkasPublik(env, r[1])) || tidakAda();

  if (!(p === '/daarp' || p.startsWith('/daarp/'))) return tidakAda();
  const user = await userDariSesi(env, request);
  if (!user) return redirect('/login');
  if (KEU.bolehLihat(user)) { try { user.tuPerlu = (await tuPerlu(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10))).total; } catch { /* abaikan */ } }
  const G = m === 'GET', P = m === 'POST', bo = (a) => boleh(user, a);

  if (G && p === '/daarp') return dasbor.dashboard(env, user, url);
  if ((r = await tuRute(env, user, request, url, p, KEU))) return r;
  if (p === '/daarp/akun') return P ? akun.gantiPassword(env, user, request) : akun.halamanAkun(user, url);
  if (G && (r = p.match(/^\/daarp\/berkas\/(\d+)$/))) return (await proyek.berkasInternal(env, user, Number(r[1]))) || tidakAda();

  // Proyek, tahapan, gambar
  if (G && p === '/daarp/proyek') return proyek.daftar(env, user, url);
  if (p === '/daarp/proyek/baru') { if (!bo('proyek')) return dilarang(); return P ? proyek.simpan(env, user, null, request) : proyek.form(env, user, null, url); }
  if ((r = p.match(/^\/daarp\/proyek\/(\d+)$/))) { if (G) return (await proyek.detail(env, user, Number(r[1]), url)) || tidakAda(); return bo('proyek') ? (await proyek.simpan(env, user, Number(r[1]), request)) || tidakAda() : dilarang(); }
  if (G && (r = p.match(/^\/daarp\/proyek\/(\d+)\/ubah$/))) return bo('proyek') ? (await proyek.form(env, user, Number(r[1]), url)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/tahap\/(\d+)$/))) return bo('proyek') ? (await proyek.simpanTahap(env, user, Number(r[1]), Number(r[2]), request)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/keuangan$/))) return bo('keuangan') ? (await proyek.simpanKeuangan(env, user, Number(r[1]), request)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/bayar$/))) return bo('keuangan') ? (await proyek.tambahBayar(env, user, Number(r[1]), request)) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/bayar\/(\d+)\/hapus$/))) return bo('keuangan') ? (await proyek.hapusBayar(env, user, Number(r[1]), Number(r[2]))) || tidakAda() : dilarang();
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/gambar$/))) return bo('gambar') ? proyek.tambahGambar(env, user, Number(r[1]), request) : dilarang();
  if ((r = p.match(/^\/daarp\/proyek\/(\d+)\/gambar\/(\d+)$/))) { if (G) return (await proyek.detailGambar(env, user, Number(r[1]), Number(r[2]), url)) || tidakAda(); return bo('gambar') ? (await proyek.simpanGambar(env, user, Number(r[1]), Number(r[2]), request)) || tidakAda() : dilarang(); }
  if (P && (r = p.match(/^\/daarp\/proyek\/(\d+)\/gambar\/(\d+)\/revisi$/))) return bo('gambar') ? (await proyek.unggahRevisi(env, user, Number(r[1]), Number(r[2]), request)) || tidakAda() : dilarang();

  // Permintaan gambar dari unit
  if (G && p === '/daarp/permintaan') return permintaan.daftar(env, user, url);
  if (G && (r = p.match(/^\/daarp\/permintaan\/(\d+)$/))) return (await permintaan.detail(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/daarp\/permintaan\/(\d+)\/(terima|tolak)$/))) return bo('permintaan') ? permintaan[r[2]](env, user, Number(r[1]), request) : dilarang();

  // Serah terima
  if (G && p === '/daarp/serah-terima') return st.daftar(env, user, url);
  if (p === '/daarp/serah-terima/baru') { if (!bo('kirim')) return dilarang(); return P ? st.kirim(env, user, request) : st.form(env, user, url); }
  if (G && (r = p.match(/^\/daarp\/serah-terima\/(\d+)$/))) return (await st.detail(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/daarp\/serah-terima\/(\d+)\/(ubah|hapus)$/))) { if (!bo('kirim')) return dilarang(); return (await (r[2] === 'ubah' ? st.ubah(env, user, Number(r[1]), request) : st.hapus(env, user, Number(r[1])))) || tidakAda(); }

  // Kepala Studio
  if (p === '/daarp/profil') { if (!akun.bolehProfil(user)) return dilarang(); return request.method === 'POST' ? akun.simpanProfilPerusahaan(env, user, request) : akun.halamanProfilPerusahaan(env, user, url); }
  if (p.startsWith('/daarp/pengguna') || p.startsWith('/daarp/pengaturan')) {
    if (!user.superAdmin) return dilarang();
    if (p === '/daarp/pengguna') return P ? akun.tambahPengguna(env, user, request) : akun.daftarPengguna(env, user, url);
    if ((r = p.match(/^\/daarp\/pengguna\/(\d+)$/))) return (P ? await akun.simpanPengguna(env, user, Number(r[1]), request) : await akun.formPengguna(env, user, Number(r[1]), url)) || tidakAda();
    if (P && (r = p.match(/^\/daarp\/pengguna\/(\d+)\/password$/))) return (await akun.aturPassword(env, user, Number(r[1]), request)) || tidakAda();
    if (p === '/daarp/pengaturan') return P ? akun.simpanPengaturan(env, user, request) : akun.halamanPengaturan(env, user, url);
  }
  return tidakAda();
}

// Akun Cloudflare gratis dibatasi 5 cron (sudah terpakai) → outbox & bersih-bersih dijalankan saat website dipakai.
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
      if (new URL(request.url).pathname.startsWith('/api/')) return jsonRes({ ok: false, message: 'Terjadi kesalahan di website Ruaka Studio.' }, 500);
      return html('<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:40px">Terjadi kesalahan. Silakan coba lagi.</p>', 500);
    }
  },
  async scheduled(event, env) { await prosesOutbox(env, 50); },
};
