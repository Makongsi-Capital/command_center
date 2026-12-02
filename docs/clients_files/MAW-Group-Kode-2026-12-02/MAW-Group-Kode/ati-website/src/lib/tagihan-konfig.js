// Konfigurasi modul tagihan antar unit untuk website ATI.
import { esc, html, layoutInternal, pesanFlash } from './html.js';
import { rupiah, waktu, tanggalWita } from './util.js';
export const K = {
  saya: 'ATI', namaSaya: 'website ATI', namaUnit: 'Akademi Tukang Indonesia', logoUrl: '/logo/ati.webp', base: '/ati',
  mitra: {
    NK: { nama: 'Natara (KENDALI)', url: (env) => env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev', kunci: (env) => env.KUNCI_NK, binding: 'UNIT_NK' },
    BN: { nama: 'Bangun Nusa', url: (env) => env.BANGUN_NUSA_URL || 'https://bangun-nusa.natarakonstruksi.workers.dev', kunci: (env) => env.BANGUN_NUSA_KEY, binding: 'UNIT_BN' },
  },
  bolehLihat: (u) => !!u && (u.superAdmin || ['Finance', 'Manajemen', 'Admin ATI'].includes(u.role)),
  bolehKelola: (u) => !!u && (u.superAdmin || ['Finance', 'Admin ATI'].includes(u.role)),
  html, layout: layoutInternal, pesanFlash, esc, rupiah, waktu, tanggalWita,
};
