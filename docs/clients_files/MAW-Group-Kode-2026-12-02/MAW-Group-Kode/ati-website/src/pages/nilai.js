// Asesmen (mutu 40%, produktivitas 25%, disiplin 15%, K3 10%, kerja sama 10%) & pelatihan.
// Asesmen dengan keahlian tertentu memperbarui nilai skill tukang; peserta pelatihan yang LULUS menaikkan nilai skill pelatihan.
import { esc, pill, ke } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh, grade, skorAsesmen } from '../lib/akses.js';
import { teks, angkaF, tgl, semua, satu, jalan, skillAktif, sinkronTukang } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { tanggalWita } from '../lib/util.js';
import { pastikanLaporan, ambilLaporan, statistikPeserta, kartuLaporan, simpanLaporan, dataLengkap, htmlCetakLaporan } from '../lib/laporan-pelatihan.js';

const KRIT = [['mutu', 'Mutu pekerjaan (40%)'], ['produktivitas', 'Produktivitas (25%)'], ['disiplin', 'Disiplin (15%)'], ['k3', 'K3 / keselamatan (10%)'], ['kerjasama', 'Kerja sama (10%)']];
const opsiTukang = async (env, pilih) => (await semua(env, "SELECT id, nama, ati_id FROM tukang WHERE status = 'AKTIF' ORDER BY nama")).map((t) => `<option value="${t.id}" ${Number(pilih) === t.id ? 'selected' : ''}>${esc(t.nama)} · ${esc(t.ati_id)}</option>`).join('');
const opsi = (list, pilih) => list.map((x) => `<option ${x === pilih ? 'selected' : ''}>${esc(x)}</option>`).join('');

// Nilai skill dari asesmen: rata-rata 3 asesmen terakhir untuk keahlian tsb.
async function perbaruiSkillDariAsesmen(env, tukangId, skill) {
  if (!skill) return;
  const r = await satu(env, 'SELECT ROUND(AVG(skor)) AS n FROM (SELECT skor FROM asesmen WHERE tukang_id = ? AND skill = ? ORDER BY tanggal DESC, id DESC LIMIT 3)', tukangId, skill);
  if (r?.n == null) return;
  await jalan(env, `INSERT INTO tukang_skill (tukang_id, skill, nilai, sumber) VALUES (?, ?, ?, 'asesmen') ON CONFLICT(tukang_id, skill) DO UPDATE SET nilai = excluded.nilai, sumber = 'asesmen', diubah = datetime('now')`, tukangId, skill, Math.min(100, Math.max(0, r.n)));
}

export async function daftarAsesmen(env, user, url) {
  const rows = await semua(env, 'SELECT a.*, t.nama, t.ati_id FROM asesmen a JOIN tukang t ON t.id = a.tukang_id ORDER BY a.tanggal DESC, a.id DESC LIMIT 300');
  const top = await semua(env, `SELECT t.id, t.nama, t.level, ROUND(AVG(a.skor),1) AS skor FROM asesmen a JOIN tukang t ON t.id = a.tukang_id WHERE t.status = 'AKTIF' AND a.tanggal >= date('now','-180 days') GROUP BY t.id ORDER BY skor DESC LIMIT 10`);
  const isi = `${boleh(user, 'nilai') ? '<p><a class="btn sm" href="/ati/asesmen/baru">+ Asesmen</a></p>' : ''}
  <div class="two"><div><table><tr><th>Tanggal</th><th>Tukang</th><th>Keahlian / proyek</th><th>Skor</th><th>Penilai</th></tr>${rows.map((a) => `<tr><td>${esc(a.tanggal)}</td><td><a href="/ati/tukang/${a.tukang_id}">${esc(a.nama)}</a><div class="small muted">${esc(a.ati_id)}</div></td><td class="small">${esc(a.skill || '-')}<div class="muted">${esc(a.proyek || '')}</div></td><td><b>${Math.round(a.skor)}</b> ${pill(grade(a.skor))}</td><td class="small">${esc(a.penilai)}${a.catatan ? `<div class="muted">${esc(a.catatan)}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada asesmen.</td></tr>'}</table></div>
  <div class="card"><h3>10 terbaik (6 bulan)</h3><table>${top.map((t, i) => `<tr><td>${i + 1}</td><td><a href="/ati/tukang/${t.id}">${esc(t.nama)}</a> ${pill(t.level)}</td><td><b>${t.skor}</b></td></tr>`).join('') || '<tr><td class="muted">Belum ada data.</td></tr>'}</table>
  <p class="small muted">Grade: MASTER &gt; 90 · SENIOR 80–90 · MANDIRI 70–79 · PEMBINAAN &lt; 70.</p></div></div>`;
  return halaman(user, 'Asesmen', isi, url, '/ati/asesmen');
}

export async function formAsesmen(env, user, url) {
  const skills = await skillAktif(env);
  const isi = `<p><a href="/ati/asesmen">← Asesmen</a></p><form method="post" action="/ati/asesmen/baru" class="card" style="max-width:640px">
    <div class="f"><label>Tukang</label><select name="tukang_id" required><option value="">— pilih —</option>${await opsiTukang(env, url.searchParams.get('tukang'))}</select></div>
    <div class="two"><div class="f"><label>Tanggal</label><input type="date" name="tanggal" value="${tanggalWita()}" required></div><div class="f"><label>Keahlian yang dinilai</label><select name="skill"><option value="">— umum —</option>${opsi(skills, '')}</select></div></div>
    <div class="f"><label>Proyek / tempat</label><input name="proyek" maxlength="150"></div>
    <p class="small muted">Beri nilai 1 (kurang) – 5 (sangat baik). Skor 0–100 dihitung otomatis. Bila keahlian dipilih, nilai keahlian tukang = rata-rata 3 asesmen terakhir keahlian tsb.</p>
    ${KRIT.map(([k, l]) => `<div class="f"><label>${l}</label><select name="${k}" required>${[5, 4, 3, 2, 1].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`).join('')}
    <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="1000"></textarea></div><button class="btn">Simpan asesmen</button></form>`;
  return halaman(user, 'Asesmen baru', isi, url, '/ati/asesmen');
}

export async function simpanAsesmen(env, user, request) {
  const f = await request.formData();
  const tukangId = Number(f.get('tukang_id'));
  const t = await satu(env, 'SELECT id FROM tukang WHERE id = ?', tukangId);
  if (!t) return ke('/ati/asesmen/baru', 'err', 'Pilih tukang.');
  const a = {};
  for (const [k] of KRIT) { const n = Number(f.get(k)); if (!(n >= 1 && n <= 5)) return ke('/ati/asesmen/baru', 'err', 'Nilai kriteria 1–5.'); a[k] = n; }
  const skor = Math.round(skorAsesmen(a) * 10) / 10;
  const skill = teks(f, 'skill', 60);
  await jalan(env, 'INSERT INTO asesmen (tukang_id, tanggal, proyek, skill, mutu, produktivitas, disiplin, k3, kerjasama, skor, penilai, catatan, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    tukangId, tgl(f, 'tanggal') || tanggalWita(), teks(f, 'proyek', 150), skill, a.mutu, a.produktivitas, a.disiplin, a.k3, a.kerjasama, skor, user.nama, teks(f, 'catatan', 1000), user.id);
  await perbaruiSkillDariAsesmen(env, tukangId, skill);
  await catat(env, user.id, 'asesmen', `${tukangId} ${skill} ${skor}`);
  if (skill) await sinkronTukang(env, [tukangId]);
  return ke(`/ati/tukang/${tukangId}`, 'ok', `Asesmen tersimpan · skor ${skor} (${grade(skor)}).`);
}

// ---------------- Pelatihan ----------------
const STATUS_P = ['RENCANA', 'BERJALAN', 'SELESAI'];
const HASIL = ['TERDAFTAR', 'LULUS', 'REMEDIAL', 'TIDAK LULUS'];

export async function daftarPelatihan(env, user, url) {
  await pastikanLaporan(env);
  const rows = await semua(env, `SELECT p.*, (SELECT status FROM pelatihan_laporan l WHERE l.pelatihan_id = p.id) AS lap, (SELECT COUNT(*) FROM pelatihan_peserta x WHERE x.pelatihan_id = p.id) AS peserta, (SELECT COUNT(*) FROM pelatihan_peserta x WHERE x.pelatihan_id = p.id AND x.hasil = 'LULUS') AS lulus FROM pelatihan p ORDER BY COALESCE(p.mulai, p.dibuat) DESC LIMIT 200`);
  const skills = await skillAktif(env);
  const isi = `<div class="two"><div><table><tr><th>Pelatihan</th><th>Jadwal</th><th>Peserta</th><th>Status</th></tr>${rows.map((p) => `<tr><td><a href="/ati/pelatihan/${p.id}"><b>${esc(p.nama)}</b></a><div class="small muted">${esc(p.skill || '-')} · ${esc(p.instruktur || '')} · ${esc(p.lokasi || '')}</div></td><td class="small">${esc(p.mulai || '-')}${p.selesai ? ' – ' + esc(p.selesai) : ''}</td><td>${p.peserta} <span class="small muted">(${p.lulus} lulus)</span></td><td>${pill(p.status)}${p.lap ? `<div class="small muted" style="margin-top:4px">Laporan: ${{ DRAF: 'draf', DIKIRIM: 'terkirim', DIBACA: 'dibaca Direksi' }[p.lap] || p.lap}</div>` : (p.status === 'SELESAI' ? '<div class="small" style="margin-top:4px;color:#9b2c1f">Laporan belum dibuat</div>' : '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada pelatihan.</td></tr>'}</table></div>
  ${boleh(user, 'pelatihan') ? `<div class="card"><h3>Pelatihan baru</h3><form method="post" action="/ati/pelatihan/baru"><div class="f"><label>Nama pelatihan</label><input name="nama" required maxlength="150"></div>
  <div class="f"><label>Keahlian</label><select name="skill"><option value="">— umum —</option>${opsi(skills, '')}</select></div><div class="two"><div class="f"><label>Mulai</label><input type="date" name="mulai"></div><div class="f"><label>Selesai</label><input type="date" name="selesai"></div></div>
  <div class="two"><div class="f"><label>Instruktur</label><input name="instruktur" maxlength="100" value="${esc(user.nama)}"></div><div class="f"><label>Lokasi</label><input name="lokasi" maxlength="150" placeholder="mis. BLK Makassar"></div></div>
  <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="1000"></textarea></div><button class="btn">Buat</button></form></div>` : ''}</div>`;
  return halaman(user, 'Pelatihan', isi, url, '/ati/pelatihan');
}

export async function simpanPelatihan(env, user, id, request) {
  const f = await request.formData();
  const nama = teks(f, 'nama', 150);
  if (!nama) return ke(id ? `/ati/pelatihan/${id}` : '/ati/pelatihan', 'err', 'Nama pelatihan wajib.');
  const v = [nama, teks(f, 'skill', 60), tgl(f, 'mulai'), tgl(f, 'selesai'), teks(f, 'instruktur', 100), teks(f, 'lokasi', 150), STATUS_P.includes(String(f.get('status'))) ? String(f.get('status')) : 'RENCANA', teks(f, 'catatan', 1000)];
  if (!id) id = (await jalan(env, 'INSERT INTO pelatihan (nama, skill, mulai, selesai, instruktur, lokasi, status, catatan) VALUES (?,?,?,?,?,?,?,?)', ...v)).meta.last_row_id;
  else await jalan(env, 'UPDATE pelatihan SET nama=?, skill=?, mulai=?, selesai=?, instruktur=?, lokasi=?, status=?, catatan=? WHERE id = ?', ...v, id);
  await catat(env, user.id, 'simpan_pelatihan', `${id} ${nama}`);
  return ke(`/ati/pelatihan/${id}`, 'ok', 'Pelatihan tersimpan.');
}

export async function detailPelatihan(env, user, id, url) {
  const p = await satu(env, 'SELECT * FROM pelatihan WHERE id = ?', id);
  if (!p) return null;
  const peserta = await semua(env, 'SELECT x.*, t.nama, t.ati_id, t.level FROM pelatihan_peserta x JOIN tukang t ON t.id = x.tukang_id WHERE x.pelatihan_id = ? ORDER BY t.nama', id);
  const ubah = boleh(user, 'pelatihan');
  const skills = await skillAktif(env);
  const isi = `<p><a href="/ati/pelatihan">← Pelatihan</a></p><div class="two"><div class="card"><h3>${esc(p.nama)} ${pill(p.status)}</h3>
  ${ubah ? `<form method="post" action="/ati/pelatihan/${id}"><div class="f"><label>Nama</label><input name="nama" value="${esc(p.nama)}" required maxlength="150"></div>
  <div class="two"><div class="f"><label>Keahlian</label><select name="skill"><option value="">— umum —</option>${opsi([...new Set([...skills, p.skill].filter(Boolean))], p.skill)}</select></div><div class="f"><label>Status</label><select name="status">${opsi(STATUS_P, p.status)}</select></div></div>
  <div class="two"><div class="f"><label>Mulai</label><input type="date" name="mulai" value="${esc(p.mulai || '')}"></div><div class="f"><label>Selesai</label><input type="date" name="selesai" value="${esc(p.selesai || '')}"></div></div>
  <div class="two"><div class="f"><label>Instruktur</label><input name="instruktur" value="${esc(p.instruktur)}"></div><div class="f"><label>Lokasi</label><input name="lokasi" value="${esc(p.lokasi)}"></div></div>
  <div class="f"><label>Catatan</label><textarea name="catatan">${esc(p.catatan)}</textarea></div><button class="btn sm">Simpan</button></form>` : `<p class="small">${esc(p.skill || '-')} · ${esc(p.mulai || '')} – ${esc(p.selesai || '')} · ${esc(p.instruktur)} · ${esc(p.lokasi)}</p><p class="small">${esc(p.catatan)}</p>`}</div>
  <div class="card"><h3>Peserta (${peserta.length})</h3>${ubah ? `<form method="post" action="/ati/pelatihan/${id}/peserta" class="row"><select name="tukang_id" required style="flex:1"><option value="">— tambah peserta —</option>${await opsiTukang(env)}</select><button class="btn sm">Tambah</button></form>` : ''}
  <p class="small muted">Peserta LULUS dengan nilai: nilai keahlian <b>${esc(p.skill || '-')}</b> tukang dinaikkan ke nilai ini bila lebih tinggi.</p>
  <table>${peserta.map((x) => `<tr><td><a href="/ati/tukang/${x.tukang_id}">${esc(x.nama)}</a><div class="small muted">${esc(x.ati_id)} · ${esc(x.level)}</div></td><td>${ubah ? `<form method="post" action="/ati/pelatihan/${id}/hasil" class="row" style="gap:6px"><input type="hidden" name="tukang_id" value="${x.tukang_id}"><select name="hasil" style="width:auto">${opsi(HASIL, x.hasil)}</select><input name="nilai" value="${x.nilai ?? ''}" placeholder="nilai" style="width:70px" inputmode="numeric"><input name="sertifikat" value="${esc(x.sertifikat)}" placeholder="no. sertifikat" style="width:130px"><button class="btn sm sec">Simpan</button></form>` : `${pill(x.hasil)} ${x.nilai ?? ''}`}</td></tr>`).join('') || '<tr><td class="muted">Belum ada peserta.</td></tr>'}</table></div></div>`;
  const lapCard = kartuLaporan(p, await ambilLaporan(env, id), await statistikPeserta(env, id), ubah);
  return halaman(user, p.nama, isi + lapCard, url, '/ati/pelatihan');
}

export async function simpanLaporanPelatihan(env, user, id, request) {
  if (!(await satu(env, 'SELECT id FROM pelatihan WHERE id = ?', id))) return null;
  const r = await simpanLaporan(env, user, id, await request.formData());
  if (r.ok) await catat(env, user.id, 'laporan_pelatihan', `${id} ${r.pesan}`);
  return ke(`/ati/pelatihan/${id}`, r.ok ? 'ok' : 'err', r.pesan);
}

export async function cetakLaporanPelatihan(env, id) {
  const d = await dataLengkap(env, id);
  if (!d) return null;
  return new Response(htmlCetakLaporan(d), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}

export async function tambahPeserta(env, user, id, request) {
  const f = await request.formData();
  const tid = Number(f.get('tukang_id'));
  if (!(await satu(env, 'SELECT id FROM pelatihan WHERE id = ?', id)) || !(await satu(env, 'SELECT id FROM tukang WHERE id = ?', tid))) return ke(`/ati/pelatihan/${id}`, 'err', 'Data tidak valid.');
  await jalan(env, 'INSERT OR IGNORE INTO pelatihan_peserta (pelatihan_id, tukang_id) VALUES (?, ?)', id, tid);
  return ke(`/ati/pelatihan/${id}`, 'ok', 'Peserta ditambahkan.');
}

export async function simpanHasil(env, user, id, request) {
  const f = await request.formData();
  const tid = Number(f.get('tukang_id'));
  const p = await satu(env, 'SELECT * FROM pelatihan WHERE id = ?', id);
  if (!p) return null;
  const hasil = HASIL.includes(String(f.get('hasil'))) ? String(f.get('hasil')) : 'TERDAFTAR';
  const n = String(f.get('nilai') || '').trim() === '' ? null : Math.round(Number(f.get('nilai')));
  if (n != null && !(n >= 0 && n <= 100)) return ke(`/ati/pelatihan/${id}`, 'err', 'Nilai 0–100.');
  await jalan(env, 'UPDATE pelatihan_peserta SET hasil = ?, nilai = ?, sertifikat = ? WHERE pelatihan_id = ? AND tukang_id = ?', hasil, n, teks(f, 'sertifikat', 60), id, tid);
  if (hasil === 'LULUS' && n != null && p.skill) {
    await jalan(env, `INSERT INTO tukang_skill (tukang_id, skill, nilai, sumber) VALUES (?, ?, ?, 'pelatihan') ON CONFLICT(tukang_id, skill) DO UPDATE SET nilai = MAX(tukang_skill.nilai, excluded.nilai), sumber = CASE WHEN excluded.nilai > tukang_skill.nilai THEN 'pelatihan' ELSE tukang_skill.sumber END, diubah = datetime('now')`, tid, p.skill, n);
    await sinkronTukang(env, [tid]);
  }
  await catat(env, user.id, 'hasil_pelatihan', `${id}/${tid} ${hasil} ${n ?? ''}`);
  return ke(`/ati/pelatihan/${id}`, 'ok', 'Hasil peserta tersimpan.');
}
