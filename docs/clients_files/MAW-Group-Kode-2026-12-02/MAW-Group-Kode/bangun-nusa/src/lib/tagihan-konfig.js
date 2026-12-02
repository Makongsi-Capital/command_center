// Konfigurasi modul tagihan antar unit untuk website Bangun Nusa.
// Tagihan dibuat dari halaman Tagihan internal (tombol "Tagihkan ke unit"); saat unit membayar,
// tagihan internal ikut ditandai lunas (dan kembali "belum" bila bukti ditolak).
import { esc, html, layoutInternal, pesanFlash } from './html.js';
import { rupiah, waktu, tanggalWita } from './util.js';
import { bolehBN } from './akses.js';
const unitUrl = (kode) => async (env) => (await env.DB.prepare('SELECT app_url FROM units WHERE kode = ?').bind(kode).first())?.app_url || '';
const mitra = (kode, nama) => ({ nama, url: unitUrl(kode), kunci: (env) => env[`KUNCI_${kode}`], binding: `UNIT_${kode}` });
export const K = {
  saya: 'BN', namaSaya: 'Bangun Nusa', namaUnit: 'Bangun Nusa', logoUrl: '/logo/bn.webp', base: '/bn',
  mitra: { NK: mitra('NK', 'Natara (KENDALI)'), TJM: mitra('TJM', 'TAJAMA'), ATI: mitra('ATI', 'ATI') },
  bolehLihat: (u) => bolehBN(u, 'tagihan'),
  bolehKelola: (u) => bolehBN(u, 'tagihan'),
  html, layout: layoutInternal, pesanFlash, esc, rupiah, waktu, tanggalWita,
  async setelahDibayar(env, t) {
    if (t.ref_jenis !== 'invoice' || !t.ref_lokal) return;
    await env.DB.prepare("UPDATE internal_invoices SET status='lunas', dibayar_waktu=datetime('now'), catatan_bayar=? WHERE nomor=? AND status='belum'")
      .bind(`Dibayar ${t.unit} lewat ${t.nomor} (${t.bayar_tanggal}, ${rupiah(t.bayar_nominal)})${t.catatan_bayar ? ` — ${t.catatan_bayar}` : ''}`.slice(0, 200), t.ref_lokal).run();
  },
  async setelahDibalik(env, t) {
    if (t.ref_jenis !== 'invoice' || !t.ref_lokal) return;
    await env.DB.prepare("UPDATE internal_invoices SET status='belum', dibayar_waktu=NULL, dibayar_oleh=NULL, catatan_bayar='' WHERE nomor=?").bind(t.ref_lokal).run();
  },
};
