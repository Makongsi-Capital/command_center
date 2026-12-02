// Helper HTML MAW Group OS: escape, respons, layout publik & internal (memakai tema bersama).
import { esc, KEAMANAN, halamanApp, halamanPublik, halamanMasuk } from './tema.js';

export { esc, ikon } from './tema.js';

export const nl2p = (teks) =>
  String(teks ?? '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

export function html(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { ...KEAMANAN, ...headers } });
}

export function redirect(lokasi, headers = {}) {
  return new Response(null, { status: 303, headers: { Location: lokasi, ...headers } });
}

export const CFG = { nama: 'MAW Group', singkat: 'M', sub: 'Operating System', accent: '#1F4E58', accentSoft: '#E1EBE8', beranda: '/portal', grup: true, logo: { k: 'maw', latar: '#fff', kata: true } };

export const NAV_PUBLIK = [['/#unit', 'Unit Bisnis'], ['/#ekosistem', 'Ekosistem'], ['/#tentang', 'Tentang'], ['/kontak', 'Kontak']];

export function layoutPublik({ judul, isi, kontak = '', deskripsi }) {
  return halamanPublik({ cfg: CFG, judul, isi, nav: NAV_PUBLIK, cta: ['/kontak', 'Hubungi kami'],
    deskripsi: deskripsi || 'MAW Group — ekosistem usaha desain, konstruksi, material, manufaktur, dan tenaga kerja terampil di Makassar.',
    footer: { tentang: 'Ekosistem usaha yang saling terhubung: desain, konstruksi, material, manufaktur, dan tenaga kerja terampil.', kontak: kontak ? [esc(kontak)] : [] } });
}

export const layoutMasuk = (judul, isi) => halamanMasuk({ cfg: CFG, judul, isi });

// Menu internal: Direksi/Super Admin melihat holding (keuangan grup sebagai dasbor utama).
export function layoutInternal({ judul, isi, user, aktif = '' }) {
  const semua = user.superAdmin || user.direksi;
  const menu = semua ? [
    ['Overview', [['/portal', 'Command Center', 'grid', 'cc'], ['/holding/unit', 'Business Units', 'layers', 'unit']]],
    ['Finance', [['/holding/keuangan', 'Keuangan Grup', 'wallet', 'keu'], ['/holding/antar-unit', 'Transaksi Antar Unit', 'swap', 'antar']]],
    ['Business', [['/holding/proyek', 'Proyek & Pekerjaan', 'folder', 'proyek'], ['/holding/laporan-pelatihan', 'Laporan Pelatihan', 'book', 'latih'], ['/portal/pesan', 'Pesan Masuk', 'inbox', 'pesan']]],
    ['People & System', user.superAdmin ? [['/admin/users', 'Pengguna', 'users', 'admin'], ['/admin/unit', 'Unit & Konten', 'gear', 'unitadm']] : []],
  ] : [
    ['Workspace', [['/portal', 'Beranda', 'home', 'cc'], ['/portal/pesan', 'Pesan Masuk', 'inbox', 'pesan']]],
  ];
  const peran = semua ? (user.superAdmin ? 'Super Admin' : 'Direksi') : user.roles.map((r) => r.role).filter((v, i, a) => a.indexOf(v) === i).join(', ');
  return halamanApp({ cfg: CFG, judul, crumb: 'Workspace', isi, user, aktif, menu, peran, akun: '/portal/akun', kembaliMaw: false, statusTeks: semua ? 'Data langsung dari unit' : '' });
}

export function pesanFlash(url) {
  const ok = url.searchParams.get('ok');
  const err = url.searchParams.get('err');
  if (ok) return `<div class="alert ok">${esc(ok)}</div>`;
  if (err) return `<div class="alert err">${esc(err)}</div>`;
  return '';
}
