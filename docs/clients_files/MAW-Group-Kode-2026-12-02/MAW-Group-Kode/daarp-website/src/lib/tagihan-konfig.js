// Konfigurasi modul tagihan antar unit untuk website DAARP.
import { esc, html, layoutInternal, pesanFlash } from './html.js';
import { rupiah, waktu, tanggalWita } from './util.js';
import { boleh, lihatKeuangan } from './akses.js';
export const K = {
  saya: 'DAARP', awalan: 'RS', namaSaya: 'Ruaka Studio', namaUnit: 'Ruaka Studio', logoUrl: '/logo/ruaka.webp', base: '/daarp',
  mitra: {
    NK: { nama: 'Natara (KENDALI)', url: (env) => env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev', kunci: (env) => env.KUNCI_NK, binding: 'UNIT_NK' },
    TJM: { nama: 'TAJAMA', url: (env) => env.TAJAMA_URL || 'https://tajama-website.tajama.workers.dev', kunci: (env) => env.KUNCI_TJM, binding: null },
  },
  bolehLihat: (u) => lihatKeuangan(u),
  bolehKelola: (u) => boleh(u, 'keuangan'),
  html, layout: layoutInternal, pesanFlash, esc, rupiah, waktu, tanggalWita,
};
