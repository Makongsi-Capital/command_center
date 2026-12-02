// Helper HTML DAARP Architect: escape, respons, layout publik & internal (tema bersama MAW Group).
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

export const CFG = { nama: 'Ruaka Studio', singkat: 'RS', sub: 'Design & Planning', accent: '#2F4A55', accentSoft: '#E3EAEC', beranda: '/daarp', logo: { k: 'ruaka', latar: '#fff', kata: true } };

// kontak: daftar baris HTML yang sudah di-escape; nav: [[href, label]] dari profil.
export function layoutPublik({ judul, isi, kontak = [], nav = [['/#kontak', 'Kontak']], deskripsi = '', tentang = '' }) {
  return halamanPublik({ cfg: CFG, judul, isi, nav, cta: ['/#kontak', 'Hubungi kami'],
    deskripsi: deskripsi || 'Ruaka Studio — bagian dari MAW Group.',
    footer: { tentang: tentang || 'Ruaka Studio · bagian dari MAW Group.', kontak } });
}

export const layoutMasuk = (judul, isi) => halamanMasuk({ cfg: CFG, judul, isi, kiri: { eyebrow: 'Ruaka Studio · Design & Planning', judul: 'Dari konsep<br><span>sampai gambar kerja.</span>', teks: 'Proyek desain, tahapan, revisi gambar, dan serah terima dalam satu tempat.' } });

export function layoutInternal({ judul, isi, user, aktif = '' }) {
  const menu = [
    ['Overview', [['/daarp', 'Dashboard', 'grid']]],
    ['Studio', [['/daarp/proyek', 'Proyek desain', 'folder'], ['/daarp/permintaan', 'Permintaan gambar', 'inbox'], ['/daarp/serah-terima', 'Serah terima', 'send']]],
    ['Keuangan', user.superAdmin || ['Admin Studio', 'Manajemen'].includes(user.role) ? [['/daarp/keuangan', `Keuangan & tagihan${user.tuPerlu ? ` <b style="margin-left:auto;background:#C0651C;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px">${user.tuPerlu}</b>` : ''}`, 'wallet']] : []],
    ['Sistem', [...(user.superAdmin || ['Admin Studio'].includes(user.role) ? [['/daarp/profil', 'Profil perusahaan', 'home']] : []), ...(user.superAdmin ? [['/daarp/pengguna', 'Pengguna', 'users'], ['/daarp/pengaturan', 'Pengaturan', 'gear']] : [])]],
  ];
  return halamanApp({ cfg: CFG, judul, crumb: CFG.nama, isi, user, aktif, menu, peran: user.role, akun: '/daarp/akun' });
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
