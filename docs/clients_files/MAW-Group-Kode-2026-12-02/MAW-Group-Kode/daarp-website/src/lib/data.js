// Helper data bersama: baca form, query, progres proyek, dan kabar status ke unit (KENDALI / TAJAMA).
import { kabari } from './antarunit.js';

export const teks = (f, n, max = 200) => String(f.get(n) ?? '').trim().slice(0, max);
export const tgl = (f, n) => { const v = String(f.get(n) ?? '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
export const semua = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results || [];
export const satu = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).first();
export const jalan = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).run();
export const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
export const urlAman = (v) => { const s = String(v || '').trim().slice(0, 500); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };

// Progres proyek = jumlah bobot tahap Selesai + setengah bobot tahap Berjalan.
export async function progres(env, proyekId) {
  const t = await semua(env, 'SELECT nama, bobot, status FROM tahap WHERE proyek_id = ? ORDER BY urutan', proyekId);
  const total = t.reduce((s, x) => s + x.bobot, 0) || 1;
  const nilai = t.reduce((s, x) => s + (x.status === 'Selesai' ? x.bobot : x.status === 'Berjalan' ? x.bobot / 2 : 0), 0);
  const sekarang = t.find((x) => x.status === 'Berjalan') || t.find((x) => x.status === 'Belum') || t[t.length - 1];
  return { persen: Math.round((nilai / total) * 100), tahap: sekarang ? sekarang.nama : '-' };
}

// Alamat unduh berkas untuk penerima serah terima (token acak, tanpa login).
export const urlBerkas = (env, b) => `${String(env.DAARP_URL || '').replace(/\/+$/, '')}/berkas/${b.token}/${encodeURIComponent(b.nama)}`;

export async function isiSerahTerima(env, st) {
  const items = json(st.items, []);
  return { nomor: st.nomor, status: st.status, catatan: st.catatan, dikirim: st.dikirim, tanggapan: st.tanggapan, ditanggapiOleh: st.ditanggapi_oleh, ditanggapi: st.ditanggapi,
    gambar: items.map((i) => ({ nomor: i.nomor, judul: i.judul, disiplin: i.disiplin, revisi: i.revisi, url: i.url })) };
}

// Status lengkap satu permintaan untuk unit pemohon. versi = penanda urutan (unit mengabaikan kabar yang lebih lama).
export async function statusPermintaan(env, p, extra = {}) {
  const pr = p.proyek_id ? await satu(env, 'SELECT id, kode, nama, target, status FROM proyek WHERE id = ?', p.proyek_id) : null;
  const pg = pr ? await progres(env, pr.id) : null;
  const st = await semua(env, 'SELECT * FROM serah_terima WHERE permintaan_id = ? AND status != ? ORDER BY id', p.id, 'Draft');
  return { v: 1, versi: Date.now(), ref: p.ref, nomor: p.nomor, status: p.status, keterangan: p.keterangan,
    proyek: pr ? { kode: pr.kode, nama: pr.nama, target: pr.target, status: pr.status, progres: pg.persen, tahap: pg.tahap } : null,
    serahTerima: await Promise.all(st.map((s) => isiSerahTerima(env, s))), ...extra };
}

export async function kabarUnit(env, p, jenis, pesan) {
  if (!['NK', 'TJM'].includes(p.unit_kode)) return;
  await kabari(env, p.unit_kode, '/api/daarp/status', await statusPermintaan(env, p, { jenis, pesan }));
}

// Kabari semua permintaan yang terkait satu proyek (mis. saat tahap berubah).
export async function kabarProyek(env, proyekId, jenis, pesan) {
  for (const p of await semua(env, "SELECT * FROM permintaan WHERE proyek_id = ? AND status IN ('Diproses','Dikirim','Revisi diminta')", proyekId)) await kabarUnit(env, p, jenis, pesan);
}
