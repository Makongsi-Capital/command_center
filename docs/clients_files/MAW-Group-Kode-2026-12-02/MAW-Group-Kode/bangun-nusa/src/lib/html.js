// Helper HTML Bangun Nusa: escape, respons, layout publik & internal (tema bersama MAW Group).
import { esc, KEAMANAN, halamanApp, halamanPublik, halamanMasuk } from './tema.js';
import { bolehBN } from './akses.js';

export { esc, ikon } from './tema.js';

export const nl2p = (teks) =>
  String(teks ?? '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

export function html(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { ...KEAMANAN, ...headers } });
}

export function redirect(lokasi, headers = {}) {
  return new Response(null, { status: 303, headers: { Location: lokasi, ...headers } });
}

export const CFG = { nama: 'Bangun Nusa', singkat: 'BN', sub: 'Material Supply', accent: '#A4372A', accentSoft: '#F6E6E2', beranda: '/bn', logo: { k: 'bn', latar: '#fff', kata: true } };

// kontak: daftar baris HTML yang sudah di-escape; nav: [[href, label]] dari profil.
export function layoutPublik({ judul, isi, kontak = [], nav = [['/#kontak', 'Kontak']], deskripsi = '', tentang = '' }) {
  return halamanPublik({ cfg: CFG, judul, isi, nav, cta: ['/#kontak', 'Hubungi kami'],
    deskripsi: deskripsi || 'Bangun Nusa — toko material bangunan, bagian dari MAW Group.',
    footer: { tentang: tentang || 'Toko material bangunan · bagian dari MAW Group.', kontak } });
}

export const layoutMasuk = (judul, isi) => halamanMasuk({ cfg: CFG, judul, isi, kiri: { eyebrow: 'Bangun Nusa · Material Supply', judul: 'Material tepat waktu,<br><span>stok selalu tercatat.</span>', teks: 'Kasir, order unit, pengiriman, stok, dan tagihan dalam satu tempat.' } });

export function layoutInternal({ judul, isi, user, aktif = '' }) {
  const b = (a) => bolehBN(user, a);
  const menu = [
    ['Overview', [['/bn', 'Ringkasan', 'grid'], ...(b('kasir') ? [['/bn/kasir', 'Kasir', 'cart']] : [])]],
    ['Penjualan', b('lihat') ? [['/bn/penjualan', 'Penjualan umum', 'receipt'], ['/bn/order', 'Order unit', 'swap'], ['/bn/pengiriman', 'Pengiriman', 'truck']] : []],
    ['Gudang & Keuangan', b('lihat') ? [['/bn/katalog', 'Katalog', 'tag'], ['/bn/stok', 'Stok', 'box'], ['/bn/pembelian', 'Pembelian', 'clip'], ['/bn/tagihan', 'Tagihan internal', 'receipt'], ...(b('tagihan') ? [['/bn/keuangan', `Keuangan & tagihan unit${user.tuPerlu ? ` <b style="margin-left:auto;background:#C0651C;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px">${user.tuPerlu}</b>` : ''}`, 'wallet']] : [])] : []],
    ['Sistem', [...(user.superAdmin || user.role === 'Admin Penjualan' ? [['/bn/profil', 'Profil perusahaan', 'home']] : []), ...(user.superAdmin ? [['/bn/pengguna', 'Pengguna', 'users'], ['/bn/pengaturan', 'Pengaturan', 'gear']] : [])]],
  ];
  return halamanApp({ cfg: CFG, judul, crumb: 'Bangun Nusa', isi, user, aktif, menu, peran: user.role, akun: '/bn/akun' });
}

export function pesanFlash(url) {
  const ok = url.searchParams.get('ok');
  const err = url.searchParams.get('err');
  if (ok) return `<div class="alert ok">${esc(ok)}</div>`;
  if (err) return `<div class="alert err">${esc(err)}</div>`;
  return '';
}
