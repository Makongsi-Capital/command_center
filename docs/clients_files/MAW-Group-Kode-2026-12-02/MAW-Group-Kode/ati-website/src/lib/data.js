// Helper data bersama: baca form, query, profil tukang untuk dikirim ke KENDALI.
import { kabari } from './antarunit.js';

export const teks = (f, n, max = 200) => String(f.get(n) ?? '').trim().slice(0, max);
export const angkaF = (f, n) => { const v = String(f.get(n) ?? '').replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.'); return v === '' ? null : Number(v); };
export const tgl = (f, n) => { const v = String(f.get(n) ?? '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
export const semua = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results || [];
export const satu = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).first();
export const jalan = (env, sql, ...b) => env.DB.prepare(sql).bind(...b).run();
export const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export async function skillAktif(env) {
  return (await semua(env, 'SELECT nama FROM skills WHERE aktif = 1 ORDER BY urutan, nama')).map((x) => x.nama);
}

export async function atiIdBaru(env) {
  const r = await env.DB.prepare(`INSERT INTO counters (jenis, periode, terakhir) VALUES ('TKG', 'all', 1)
     ON CONFLICT (jenis, periode) DO UPDATE SET terakhir = terakhir + 1 RETURNING terakhir`).first();
  return `ATI-${String(r.terakhir).padStart(4, '0')}`;
}

// Profil tukang yang dibagikan ke KENDALI (untuk laporan harian & penggajian di Natara).
export async function profilTukang(env, id) {
  const t = await satu(env, 'SELECT * FROM tukang WHERE id = ?', id);
  if (!t) return null;
  const sk = await semua(env, 'SELECT skill, nilai FROM tukang_skill WHERE tukang_id = ? ORDER BY nilai DESC', id);
  return { atiId: t.ati_id, kendaliId: t.kendali_id || '', nama: t.nama, noHp: t.no_hp, umur: t.umur, domisili: t.domisili, jenisTenaga: t.jenis_tenaga, level: t.level,
    skills: sk.map((s) => ({ skill: s.skill, nilai: s.nilai })), tarifHarian: t.tarif_harian, tarifLembur: t.tarif_lembur, ketersediaan: t.ketersediaan, status: t.status, tglMasuk: t.tgl_masuk, tglKeluar: t.tgl_keluar };
}
export async function sinkronTukang(env, ids) {
  const list = [];
  for (const id of ids) { const p = await profilTukang(env, id); if (p) list.push(p); }
  if (list.length) await kabari(env, 'NK', '/api/ati/tukang', { tukang: list });
}

// Penempatan aktif tiap tukang: Map(tukang_id → [{proyek, permintaan_id}])
export async function penempatanAktif(env) {
  const rows = await semua(env, `SELECT g.tukang_id, p.proyek, p.id AS permintaan_id FROM penugasan g JOIN permintaan p ON p.id = g.permintaan_id WHERE g.status = 'Ditugaskan'`);
  const m = new Map();
  for (const r of rows) { if (!m.has(r.tukang_id)) m.set(r.tukang_id, []); m.get(r.tukang_id).push(r); }
  return m;
}
