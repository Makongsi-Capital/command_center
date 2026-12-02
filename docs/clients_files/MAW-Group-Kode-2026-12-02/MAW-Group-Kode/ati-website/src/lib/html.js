// Helper HTML Akademi Tukang Indonesia: escape, respons, layout publik & internal (tema bersama MAW Group).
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

export const CFG = { nama: 'Akademi Tukang Indonesia', singkat: 'ATI', sub: 'Workforce Development', accent: '#B85A16', accentSoft: '#F8EADD', beranda: '/ati', logo: { k: 'ati', latar: '#fff', kata: false } };

// kontak: daftar baris HTML yang sudah di-escape; nav: [[href, label]] dari profil.
export function layoutPublik({ judul, isi, kontak = [], nav = [['/#kontak', 'Kontak']], deskripsi = '', tentang = '' }) {
  return halamanPublik({ cfg: CFG, judul, isi, nav, cta: ['/#kontak', 'Hubungi kami'],
    deskripsi: deskripsi || 'Akademi Tukang Indonesia — bagian dari MAW Group.',
    footer: { tentang: tentang || 'Akademi Tukang Indonesia · bagian dari MAW Group.', kontak } });
}

export const layoutMasuk = (judul, isi) => halamanMasuk({ cfg: CFG, judul, isi, kiri: { eyebrow: 'ATI · Workforce Development', judul: 'Tukang terlatih,<br><span>proyek lebih terjamin.</span>', teks: 'Data tukang, asesmen, pelatihan, dan penyaluran dalam satu tempat.' } });

export function layoutInternal({ judul, isi, user, aktif = '' }) {
  const menu = [
    ['Overview', [['/ati', 'Dashboard', 'grid']]],
    ['Tenaga kerja', [['/ati/tukang', 'Data tukang', 'users'], ['/ati/permintaan', 'Permintaan tukang', 'clip'], ['/ati/asesmen', 'Asesmen', 'star'], ['/ati/pelatihan', 'Pelatihan', 'book']]],
    ['Lapangan', [['/ati/masalah', 'Masalah lapangan', 'alert'], ['/ati/material', 'Request material', 'truck']]],
    ['Keuangan', user.superAdmin || ['Finance', 'Manajemen', 'Admin ATI'].includes(user.role) ? [['/ati/keuangan', `Keuangan & tagihan${user.tuPerlu ? ` <b style="margin-left:auto;background:#C0651C;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px">${user.tuPerlu}</b>` : ''}`, 'wallet']] : []],
    ['Sistem', [...(user.superAdmin || ['Admin ATI'].includes(user.role) ? [['/ati/profil', 'Profil perusahaan', 'home']] : []), ...(user.superAdmin ? [['/ati/pengguna', 'Pengguna', 'users'], ['/ati/pengaturan', 'Pengaturan', 'gear']] : [])]],
  ];
  return halamanApp({ cfg: CFG, judul, crumb: CFG.nama, isi, user, aktif, menu, peran: user.role, akun: '/ati/akun' });
}

export function pesanFlash(url) {
  const ok = url.searchParams.get('ok');
  const err = url.searchParams.get('err');
  if (ok) return `<div class="alert ok">${esc(ok)}</div>`;
  if (err) return `<div class="alert err">${esc(err)}</div>`;
  return '';
}

export const pill = (s) => `<span class="pill ${esc(String(s || '').toLowerCase().replace(/\s+/g, '_'))}">${esc(s || '-')}</span>`;
export const ke = (path, jenis, pesan) => redirect(`${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}`);
