// Utilitas: format rupiah & angka, waktu WITA, penomoran dokumen, parsing input.

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WITA_MS = 8 * 3600 * 1000;

const ribuan = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function rupiah(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '-Rp ' : 'Rp ') + ribuan(String(Math.abs(v)));
}

export function angka(q) {
  const v = Number(q) || 0;
  const [bulat, desimal] = String(Math.round(v * 1000) / 1000).split('.');
  return ribuan(bulat) + (desimal ? ',' + desimal : '');
}

// "65.000" / "65,000" / "Rp 65.000" → 65000 (rupiah bulat)
export function parseRupiah(s) {
  const d = String(s ?? '').replace(/[^\d]/g, '');
  return d ? Number(d) : NaN;
}

// "1,5" / "1.5" / "2" → angka; "1.000" (ribuan) → 1000
export function parseQty(s) {
  let t = String(s ?? '').trim().replace(/\s/g, '');
  if (!t) return NaN;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}

export const sekarangWita = () => new Date(Date.now() + WITA_MS);

// '2026-11-18 06:21:04' (UTC, dari SQLite) → '18 Nov 2026 14.21' (WITA)
export function waktu(utc, denganJam = true) {
  if (!utc) return '—';
  const d = new Date(String(utc).replace(' ', 'T') + (String(utc).endsWith('Z') ? '' : 'Z'));
  if (isNaN(d)) return String(utc);
  const w = new Date(d.getTime() + WITA_MS);
  const tgl = `${w.getUTCDate()} ${BULAN[w.getUTCMonth()].slice(0, 3)} ${w.getUTCFullYear()}`;
  return denganJam ? `${tgl} ${String(w.getUTCHours()).padStart(2, '0')}.${String(w.getUTCMinutes()).padStart(2, '0')}` : tgl;
}

export const tanggalWita = () => sekarangWita().toISOString().slice(0, 10);
export const namaBulan = (periode) => {
  const [y, m] = String(periode).split('-').map(Number);
  return m ? `${BULAN[m - 1]} ${y}` : periode;
};

// Nomor dokumen berurutan per bulan (WITA): 001/REQ-BN/XI/2026
export async function nomorBaru(env, kode) {
  const w = sekarangWita();
  const periode = w.toISOString().slice(0, 7);
  const r = await env.DB.prepare(
    `INSERT INTO counters (jenis, periode, terakhir) VALUES (?, ?, 1)
     ON CONFLICT (jenis, periode) DO UPDATE SET terakhir = terakhir + 1 RETURNING terakhir`
  ).bind(kode, periode).first();
  return `${String(r.terakhir).padStart(3, '0')}/${kode}/${ROMAWI[w.getUTCMonth()]}/${w.getUTCFullYear()}`;
}

export const tambahHari = (tanggal, hari) => {
  const d = new Date(tanggal + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
};

export const stokKurang = (e) => /CHECK constraint failed/i.test(String(e && e.message));
