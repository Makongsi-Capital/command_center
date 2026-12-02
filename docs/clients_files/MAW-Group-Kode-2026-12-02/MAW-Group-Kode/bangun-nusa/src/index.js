// Bangun Nusa — website toko material grup (Cloudflare Worker + D1).
import { logoRespon } from './lib/logo.js';
import { terimaApi as tuApi, rute as tuRute, prosesOutbox as tuOutbox, skripRespon, hitungPerlu as tuPerlu } from './lib/tagihan-unit.js';
import { K as KEU } from './lib/tagihan-konfig.js';
import { html, redirect } from './lib/html.js';
import { userDariSesi } from './lib/auth.js';
import { bolehBN } from './lib/akses.js';
import { bacaPermintaanUnit, jsonRes, prosesOutbox } from './lib/unit-api.js';
import * as publik from './pages/publik.js';
import * as akun from './pages/akun.js';
import * as toko from './pages/toko.js';
import * as order from './pages/order.js';
import * as tagihan from './pages/tagihan.js';

const tidakAda = () => html('<!doctype html><meta charset="utf-8"><title>Tidak ditemukan</title><p style="font-family:system-ui;padding:40px">Halaman tidak ditemukan. <a href="/">Ke beranda</a></p>', 404);
const dilarang = () => html('<!doctype html><meta charset="utf-8"><title>Dilarang</title><p style="font-family:system-ui;padding:40px">Anda tidak punya akses ke halaman ini. <a href="/bn">Kembali</a></p>', 403);

function originAman(request, url) {
  const origin = request.headers.get('Origin');
  return !origin || origin === url.origin;
}

async function api(request, env, ctx, p) {
  if (p === '/api/sipatuo/verify-login') return akun.verifyLogin(env, request);
  if (p === '/api/sipatuo/ringkasan') return akun.ringkasan(env, request);
  if (p === '/api/katalog') return order.apiKatalog(env);
  if (p === '/api/tagihan-unit') return tuApi(env, request, KEU);
  const r = await bacaPermintaanUnit(env, request);
  if (!r.ok) return jsonRes({ ok: false, message: r.pesan }, r.status);
  if (p === '/api/unit/katalog') return order.apiKatalog(env);
  if (p === '/api/unit/order') return order.apiOrderBaru(env, r.unit, r.body);
  if (p === '/api/unit/order/status') return order.apiStatus(env, r.unit, r.body);
  if (p === '/api/unit/order/batal') return order.apiBatal(env, ctx, r.unit, r.body);
  if (p === '/api/unit/order/ubah') return order.apiUbah(env, ctx, r.unit, r.body);
  if (p === '/api/unit/order/hapus') return order.apiHapus(env, ctx, r.unit, r.body);
  if (p === '/api/unit/order/nego') return order.apiNego(env, ctx, r.unit, r.body);
  if (p === '/api/unit/order/terima') return order.apiTerima(env, ctx, r.unit, r.body);
  return jsonRes({ ok: false, message: 'Tidak ditemukan.' }, 404);
}

async function router(request, env, ctx) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (p.startsWith('/logo/')) { const lg = logoRespon(p); if (lg) return lg; }
  if (p === '/tu.js') return skripRespon();
  const m = request.method;

  if (p.startsWith('/api/')) {
    if (m === 'GET' && p === '/api/katalog') return order.apiKatalog(env);
    if (m !== 'POST') return jsonRes({ ok: false, message: 'Gunakan POST.' }, 405);
    return api(request, env, ctx, p);
  }
  if (m === 'POST' && !originAman(request, url)) return html('Origin tidak valid', 403);

  // ---------- Publik ----------
  if (m === 'GET' && p === '/') return publik.beranda(env, url);
  if (p === '/login') return m === 'POST' ? akun.prosesLogin(env, request) : akun.formLogin(env, url);
  if (p === '/setup') return (m === 'POST' ? await akun.prosesSetup(env, request) : await akun.formSetup(env, url)) || tidakAda();
  if (m === 'GET' && p === '/sso') return akun.sso(env, url);
  if (m === 'POST' && p === '/logout') return akun.logout(env, request);
  if (m === 'GET' && p === '/health') return new Response('ok');

  // ---------- Internal ----------
  if (!(p === '/bn' || p.startsWith('/bn/'))) return tidakAda();
  const user = await userDariSesi(env, request);
  if (!user) return redirect('/login');
  if (KEU.bolehLihat(user)) { try { user.tuPerlu = (await tuPerlu(env, new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10))).total; } catch { /* abaikan */ } }
  const boleh = (aksi) => bolehBN(user, aksi);
  const G = m === 'GET', P = m === 'POST';
  let r;

  if (G && p === '/bn') return toko.ringkasan(env, user, url);
  if ((r = await tuRute(env, user, request, url, p, KEU))) return r;
  if (p === '/bn/akun') return P ? akun.gantiPassword(env, user, request) : akun.halamanAkun(user, url);

  // Order unit & pengiriman
  if (G && p === '/bn/order') return order.daftar(env, user, url);
  if (G && p === '/bn/pengiriman') return order.daftarPengiriman(env, user, url);
  if (G && (r = p.match(/^\/bn\/order\/(\d+)$/))) return (await order.detail(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/bn\/order\/(\d+)\/putus$/))) return (await order.putus(env, ctx, user, Number(r[1]), request)) || dilarang();
  if (P && (r = p.match(/^\/bn\/order\/(\d+)\/siapkan$/))) return (await order.siapkan(env, ctx, user, Number(r[1]), request)) || dilarang();
  if (P && (r = p.match(/^\/bn\/order\/(\d+)\/kirim\/(\d+)$/))) return (await order.berangkat(env, ctx, user, Number(r[1]), Number(r[2]), request)) || dilarang();
  if (P && (r = p.match(/^\/bn\/order\/(\d+)\/sampai\/(\d+)$/))) return (await order.sampai(env, ctx, user, Number(r[1]), Number(r[2]), request)) || dilarang();
  if (P && (r = p.match(/^\/bn\/order\/(\d+)\/tutup$/))) return (await order.tutupManual(env, ctx, user, Number(r[1]), request)) || dilarang();
  if (G && (r = p.match(/^\/bn\/order\/(\d+)\/surat-jalan\/(\d+)$/))) return (await order.suratJalan(env, user, Number(r[1]), Number(r[2]))) || tidakAda();

  // Toko
  if (G && p === '/bn/katalog') return toko.katalog(env, user, url);
  if ((r = p.match(/^\/bn\/katalog\/(baru|\d+)$/))) {
    if (!boleh('katalog')) return dilarang();
    const id = r[1] === 'baru' ? null : Number(r[1]);
    return (P ? await toko.simpanMaterial(env, user, id, request) : await toko.formMaterial(env, user, id, url)) || tidakAda();
  }
  if (p === '/bn/impor') {
    if (!boleh('katalog')) return dilarang();
    return P ? toko.prosesImpor(env, user, request, url) : toko.formImpor(user, url);
  }
  if (G && p === '/bn/stok') return toko.stok(env, user, url);
  if (P && p === '/bn/stok/opname') return boleh('gudang') ? toko.simpanOpname(env, user, request) : dilarang();
  if (p === '/bn/pembelian') {
    if (P) return boleh('gudang') ? toko.simpanPembelian(env, user, request) : dilarang();
    return toko.pembelian(env, user, url);
  }
  if (p === '/bn/kasir') {
    if (!boleh('kasir')) return dilarang();
    return P ? toko.simpanKasir(env, user, request) : toko.kasir(env, user, url);
  }
  if (G && p === '/bn/penjualan') return toko.daftarPenjualan(env, user, url);
  if (G && (r = p.match(/^\/bn\/penjualan\/(\d+)\/nota$/))) return (await toko.nota(env, user, Number(r[1]))) || tidakAda();

  // Tagihan
  if (G && p === '/bn/tagihan') return tagihan.daftar(env, user, url);
  if (P && p === '/bn/tagihan/pengaturan') return (await tagihan.simpanPengaturan(env, user, request)) || dilarang();
  if (P && p === '/bn/tagihan/rekap') return (await tagihan.rekap(env, user, request)) || dilarang();
  if (G && (r = p.match(/^\/bn\/tagihan\/(\d+)$/))) return (await tagihan.lihat(env, user, Number(r[1]), url)) || tidakAda();
  if (P && (r = p.match(/^\/bn\/tagihan\/(\d+)\/lunas$/))) return (await tagihan.tandaiLunas(env, user, Number(r[1]), request)) || dilarang();

  // Kepala Toko
  if (p === '/bn/profil') { if (!akun.bolehProfil(user)) return dilarang(); return request.method === 'POST' ? akun.simpanProfilPerusahaan(env, user, request) : akun.halamanProfilPerusahaan(env, user, url); }
  if (p.startsWith('/bn/pengguna') || p.startsWith('/bn/pengaturan')) {
    if (!user.superAdmin) return dilarang();
    if (p === '/bn/pengguna') return P ? akun.tambahPengguna(env, user, request) : akun.daftarPengguna(env, user, url);
    if ((r = p.match(/^\/bn\/pengguna\/(\d+)$/))) return (P ? await akun.simpanPengguna(env, user, Number(r[1]), request) : await akun.formPengguna(env, user, Number(r[1]), url)) || tidakAda();
    if (P && (r = p.match(/^\/bn\/pengguna\/(\d+)\/password$/))) return (await akun.aturPassword(env, user, Number(r[1]), request)) || tidakAda();
    if (p === '/bn/pengaturan') return P ? akun.simpanPengaturan(env, user, request) : akun.halamanPengaturan(env, user, url);
    if (P && p === '/bn/pengaturan/unit') return akun.simpanUnit(env, user, request);
  }
  return tidakAda();
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await router(request, env, ctx);
    } catch (e) {
      console.error('galat', JSON.stringify({ path: new URL(request.url).pathname, pesan: e?.message, sebab: e?.cause?.message, stack: String(e?.stack || '').slice(0, 600) }));
      if (new URL(request.url).pathname.startsWith('/api/')) return jsonRes({ ok: false, message: 'Terjadi kesalahan di Bangun Nusa.' }, 500);
      return html('<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:40px">Terjadi kesalahan. Silakan coba lagi.</p>', 500);
    }
  },
  // Tiap 15 menit: kirim ulang pemberitahuan yang gagal. Sekali sehari: bersihkan sesi & tiket SSO lama.
  async scheduled(event, env) {
    await prosesOutbox(env, 50);
    try { await tuOutbox(env, KEU, 30); } catch (e) { console.error('tu outbox', e?.message); }
    if (event.cron === '0 19 * * *') {
      try {
        await env.DB.prepare('DELETE FROM sessions WHERE kedaluwarsa < ?').bind(new Date().toISOString()).run();
        await env.DB.prepare('DELETE FROM sso_jti WHERE exp < ?').bind(Math.floor(Date.now() / 1000) - 3600).run();
      } catch (e) { console.error('bersih gagal', e?.message); }
    }
  },
};
