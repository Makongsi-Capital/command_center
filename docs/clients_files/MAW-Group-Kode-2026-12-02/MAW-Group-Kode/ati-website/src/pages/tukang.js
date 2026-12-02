// Data tukang: daftar, profil, nilai per skill (0–100), level, penempatan, kehadiran (dari KENDALI).
import { esc, pill, ke } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh, LEVELS, JENIS, KETERSEDIAAN, STATUS_TUKANG, grade, saranLevel } from '../lib/akses.js';
import { teks, angkaF, tgl, semua, satu, jalan, skillAktif, atiIdBaru, sinkronTukang, penempatanAktif } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { rupiah, angka, waktu } from '../lib/util.js';
import { panggil, kabari } from '../lib/antarunit.js';

const opsi = (list, pilih) => list.map((x) => `<option ${x === pilih ? 'selected' : ''}>${esc(x)}</option>`).join('');
const nilaiBar = (n) => `<div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar" style="flex:1;min-width:60px"><i style="width:${Math.max(0, Math.min(100, n))}%"></i></div><b class="small">${n}</b></div>`;

export async function daftar(env, user, url) {
  const s = url.searchParams;
  const q = (s.get('q') || '').trim(), skill = s.get('skill') || '', level = s.get('level') || '', status = s.get('status') || 'AKTIF', tempat = s.get('tempat') || '';
  const where = [], bind = [];
  if (q) { where.push('(t.nama LIKE ? OR t.ati_id LIKE ? OR t.domisili LIKE ?)'); bind.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (level) { where.push('t.level = ?'); bind.push(level); }
  if (status) { where.push('t.status = ?'); bind.push(status); }
  if (skill) { where.push('EXISTS (SELECT 1 FROM tukang_skill k WHERE k.tukang_id = t.id AND k.skill = ?)'); bind.push(skill); }
  const rows = await semua(env, `SELECT t.*, (SELECT ROUND(AVG(nilai)) FROM tukang_skill k WHERE k.tukang_id = t.id) AS rata,
      ${skill ? '(SELECT nilai FROM tukang_skill k WHERE k.tukang_id = t.id AND k.skill = ?)' : 'NULL'} AS nilai_skill,
      (SELECT GROUP_CONCAT(skill || ':' || nilai, '|') FROM (SELECT skill, nilai FROM tukang_skill k WHERE k.tukang_id = t.id ORDER BY nilai DESC LIMIT 3)) AS top
    FROM tukang t ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${skill ? 'nilai_skill DESC,' : ''} t.nama LIMIT 500`, ...(skill ? [skill] : []), ...bind);
  const tempatMap = await penempatanAktif(env);
  const list = rows.filter((t) => !tempat || (tempat === 'tersedia' ? !tempatMap.has(t.id) && t.ketersediaan !== 'TIDAK TERSEDIA' : tempatMap.has(t.id)));
  const skills = await skillAktif(env);
  const isi = `<form class="row" style="margin-bottom:14px"><input name="q" value="${esc(q)}" placeholder="Cari nama / ATI ID / domisili" style="max-width:260px">
    <select name="skill" style="max-width:200px"><option value="">Semua keahlian</option>${opsi(skills, skill)}</select>
    <select name="level" style="max-width:140px"><option value="">Semua level</option>${opsi(LEVELS, level)}</select>
    <select name="status" style="max-width:140px"><option value="">Semua status</option>${opsi(STATUS_TUKANG, status)}</select>
    <select name="tempat" style="max-width:160px"><option value="">Semua penempatan</option><option value="tersedia" ${tempat === 'tersedia' ? 'selected' : ''}>Tersedia</option><option value="ditugaskan" ${tempat === 'ditugaskan' ? 'selected' : ''}>Sedang ditugaskan</option></select>
    <button class="btn sm sec">Saring</button>${boleh(user, 'tukang') ? '<span class="sp" style="flex:1"></span><a class="btn sm" href="/ati/tukang/baru">+ Tukang</a>' : ''}</form>
    <p class="small muted">${list.length} tukang</p>
    <table><tr><th>ATI ID / Nama</th><th>Jenis / Level</th><th>Keahlian (nilai)</th>${skill ? `<th>${esc(skill)}</th>` : ''}<th>Penempatan</th><th>Tarif harian</th><th>Status</th></tr>
    ${list.map((t) => { const tp = tempatMap.get(t.id); return `<tr><td><a href="/ati/tukang/${t.id}"><b>${esc(t.nama)}</b></a><div class="small muted">${esc(t.ati_id)} · ${esc(t.domisili || '-')}</div></td>
      <td>${esc(t.jenis_tenaga)}<div>${pill(t.level)}</div></td><td class="small">${(t.top || '').split('|').filter(Boolean).map((x) => { const [k, n] = x.split(':'); return `${esc(k)} <b>${n}</b>`; }).join('<br>') || '<span class="muted">belum dinilai</span>'}</td>
      ${skill ? `<td>${t.nilai_skill == null ? '-' : nilaiBar(t.nilai_skill)}</td>` : ''}
      <td class="small">${tp ? tp.map((x) => `<a href="/ati/permintaan/${x.permintaan_id}">${esc(x.proyek)}</a>`).join('<br>') : t.ketersediaan === 'TIDAK TERSEDIA' ? '<span class="muted">Tidak tersedia</span>' : '<span style="color:var(--accent)">Tersedia</span>'}</td>
      <td class="small">${t.tarif_harian ? rupiah(t.tarif_harian) : '-'}</td><td>${pill(t.status)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Belum ada data tukang.</td></tr>'}</table>`;
  return halaman(user, 'Data tukang', isi, url, '/ati/tukang');
}

export async function form(env, user, id, url) {
  const t = id ? await satu(env, 'SELECT * FROM tukang WHERE id = ?', id) : { level: 'Pemula', jenis_tenaga: 'TUKANG', ketersediaan: 'HARIAN', status: 'AKTIF' };
  if (!t) return null;
  const skills = await skillAktif(env);
  const nilai = id ? Object.fromEntries((await semua(env, 'SELECT skill, nilai FROM tukang_skill WHERE tukang_id = ?', id)).map((x) => [x.skill, x.nilai])) : {};
  const semuaSkill = [...new Set([...skills, ...Object.keys(nilai)])];
  const f = (n, l, v, extra = '') => `<div class="f"><label>${l}</label><input name="${n}" value="${esc(v ?? '')}" ${extra}></div>`;
  const isi = `<p><a href="${id ? '/ati/tukang/' + id : '/ati/tukang'}">← Kembali</a></p><form method="post" action="/ati/tukang/${id || 'baru'}"><div class="two"><div class="card"><h3>Identitas</h3>
    ${id ? `<p class="small muted">ATI ID <b>${esc(t.ati_id)}</b></p>` : '<p class="small muted">ATI ID dibuat otomatis.</p>'}
    ${f('nama', 'Nama lengkap', t.nama, 'required maxlength="120"')}<div class="two">${f('no_hp', 'No. HP', t.no_hp, 'maxlength="30"')}${f('umur', 'Umur', t.umur, 'inputmode="numeric"')}</div>
    ${f('domisili', 'Domisili', t.domisili, 'maxlength="120"')}
    <div class="two"><div class="f"><label>Jenis tenaga</label><select name="jenis_tenaga">${opsi(JENIS, t.jenis_tenaga)}</select></div><div class="f"><label>Level</label><select name="level">${opsi(LEVELS, t.level)}</select></div></div>
    <div class="two"><div class="f"><label>Ketersediaan</label><select name="ketersediaan">${opsi(KETERSEDIAAN, t.ketersediaan)}</select></div><div class="f"><label>Status</label><select name="status">${opsi(STATUS_TUKANG, t.status)}</select></div></div>
    <div class="two">${f('tarif_harian', 'Tarif harian (Rp)', t.tarif_harian || '', 'inputmode="numeric"')}${f('tarif_lembur', 'Tarif lembur / jam (Rp)', t.tarif_lembur || '', 'inputmode="numeric"')}</div>
    <div class="two"><div class="f"><label>Tanggal masuk</label><input type="date" name="tgl_masuk" value="${esc(t.tgl_masuk || '')}"></div><div class="f"><label>Tanggal keluar</label><input type="date" name="tgl_keluar" value="${esc(t.tgl_keluar || '')}"></div></div>
    ${f('pengalaman_tahun', 'Pengalaman (tahun)', t.pengalaman_tahun ?? '', 'inputmode="decimal"')}
    <div class="f"><label>Riwayat kerja</label><textarea name="riwayat_kerja" maxlength="2000">${esc(t.riwayat_kerja || '')}</textarea></div>
    ${f('portofolio', 'Link portofolio / foto kerja', t.portofolio, 'maxlength="300"')}
    <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="2000">${esc(t.catatan || '')}</textarea></div></div>
    <div class="card"><h3>Nilai keahlian (0–100)</h3><p class="small muted">Kosongkan bila tidak menguasai. Nilai juga diperbarui otomatis dari asesmen & pelatihan.</p>
    <table>${semuaSkill.map((k) => `<tr><td>${esc(k)}</td><td style="width:110px"><input name="skill:${esc(k)}" value="${nilai[k] ?? ''}" inputmode="numeric" placeholder="-"></td></tr>`).join('')}</table></div></div>
    <button class="btn">Simpan</button></form>`;
  return halaman(user, id ? `Ubah tukang · ${t.nama}` : 'Tukang baru', isi, url, '/ati/tukang');
}

export async function simpan(env, user, id, request) {
  const f = await request.formData();
  const back = `/ati/tukang/${id || 'baru'}/ubah`;
  const nama = teks(f, 'nama', 120);
  if (!nama) return ke(id ? back : '/ati/tukang/baru', 'err', 'Nama wajib diisi.');
  const pilih = (n, list, d) => (list.includes(String(f.get(n))) ? String(f.get(n)) : d);
  const v = {
    nama, no_hp: teks(f, 'no_hp', 30), umur: angkaF(f, 'umur'), domisili: teks(f, 'domisili', 120), jenis_tenaga: pilih('jenis_tenaga', JENIS, 'TUKANG'), level: pilih('level', LEVELS, 'Pemula'),
    ketersediaan: pilih('ketersediaan', KETERSEDIAAN, 'HARIAN'), status: pilih('status', STATUS_TUKANG, 'AKTIF'), tarif_harian: Math.max(0, Math.round(angkaF(f, 'tarif_harian') || 0)), tarif_lembur: Math.max(0, Math.round(angkaF(f, 'tarif_lembur') || 0)),
    pengalaman_tahun: angkaF(f, 'pengalaman_tahun'), riwayat_kerja: teks(f, 'riwayat_kerja', 2000), portofolio: teks(f, 'portofolio', 300), tgl_masuk: tgl(f, 'tgl_masuk'), tgl_keluar: tgl(f, 'tgl_keluar'), catatan: teks(f, 'catatan', 2000),
  };
  const nilai = [];
  for (const [k, val] of f.entries()) if (k.startsWith('skill:')) { const s = String(val).trim(); if (s === '') nilai.push([k.slice(6), null]); else { const n = Math.round(Number(s.replace(',', '.'))); if (!(n >= 0 && n <= 100)) return ke(back, 'err', `Nilai ${k.slice(6)} harus 0–100.`); nilai.push([k.slice(6), n]); } }
  const kolom = Object.keys(v);
  if (!id) {
    const dup = v.no_hp ? await satu(env, "SELECT id FROM tukang WHERE nama = ? COLLATE NOCASE AND replace(replace(no_hp,' ',''),'-','') = ?", nama, v.no_hp.replace(/[\s-]/g, '')) : null;
    if (dup) return ke('/ati/tukang/baru', 'err', `Tukang ${nama} dengan nomor HP yang sama sudah terdaftar.`);
    const r = await jalan(env, `INSERT INTO tukang (ati_id, ${kolom.join(',')}) VALUES (?, ${kolom.map(() => '?').join(',')})`, await atiIdBaru(env), ...kolom.map((k) => v[k]));
    id = r.meta.last_row_id;
  } else {
    if (!(await satu(env, 'SELECT id FROM tukang WHERE id = ?', id))) return null;
    await jalan(env, `UPDATE tukang SET ${kolom.map((k) => k + ' = ?').join(',')}, diubah = datetime('now') WHERE id = ?`, ...kolom.map((k) => v[k]), id);
  }
  const st = [];
  for (const [k, n] of nilai) st.push(n == null ? env.DB.prepare('DELETE FROM tukang_skill WHERE tukang_id = ? AND skill = ?').bind(id, k)
    : env.DB.prepare(`INSERT INTO tukang_skill (tukang_id, skill, nilai, sumber) VALUES (?, ?, ?, 'manual') ON CONFLICT(tukang_id, skill) DO UPDATE SET nilai = excluded.nilai, sumber = CASE WHEN tukang_skill.nilai = excluded.nilai THEN tukang_skill.sumber ELSE 'manual' END, diubah = datetime('now')`).bind(id, k, n));
  if (st.length) await env.DB.batch(st);
  await catat(env, user.id, 'simpan_tukang', `${id} ${nama}`);
  await sinkronTukang(env, [id]);
  return ke(`/ati/tukang/${id}`, 'ok', 'Data tukang tersimpan.');
}

export async function detail(env, user, id, url) {
  const t = await satu(env, 'SELECT * FROM tukang WHERE id = ?', id);
  if (!t) return null;
  const [sk, as, pl, tg, ms] = await Promise.all([
    semua(env, 'SELECT * FROM tukang_skill WHERE tukang_id = ? ORDER BY nilai DESC', id),
    semua(env, 'SELECT * FROM asesmen WHERE tukang_id = ? ORDER BY tanggal DESC, id DESC LIMIT 30', id),
    semua(env, 'SELECT p.*, x.hasil, x.nilai, x.sertifikat FROM pelatihan_peserta x JOIN pelatihan p ON p.id = x.pelatihan_id WHERE x.tukang_id = ? ORDER BY p.mulai DESC', id),
    semua(env, 'SELECT g.*, p.proyek, p.nomor, p.mulai, p.selesai FROM penugasan g JOIN permintaan p ON p.id = g.permintaan_id WHERE g.tukang_id = ? ORDER BY g.id DESC', id),
    semua(env, 'SELECT * FROM masalah WHERE tukang_id = ? ORDER BY tanggal DESC LIMIT 20', id),
  ]);
  const rata = sk.length ? Math.round(sk.reduce((s, x) => s + x.nilai, 0) / sk.length) : 0;
  const saran = saranLevel(rata, t.jenis_tenaga);
  let hadir = '';
  if (url.searchParams.get('kehadiran') === '1') {
    try {
      const dari = url.searchParams.get('dari') || new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10), sampai = url.searchParams.get('sampai') || new Date().toISOString().slice(0, 10);
      const r = await panggil(env, 'NK', '/api/ati/kehadiran', { atiIds: [t.ati_id], kendaliIds: t.kendali_id ? [t.kendali_id] : [], dari, sampai });
      const rows = (r.rows || []);
      const hari = rows.reduce((s, x) => s + (x.status === 'SETENGAH HARI' ? 0.5 : ['HADIR'].includes(x.status) ? 1 : 0), 0);
      hadir = `<p class="small">${esc(dari)} s.d. ${esc(sampai)}: <b>${angka(hari)} hari kerja</b> · total upah ${rupiah(rows.reduce((s, x) => s + (x.amount || 0), 0))}</p>
      <table><tr><th>Tanggal</th><th>Proyek</th><th>Status</th><th>Upah</th></tr>${rows.slice(0, 60).map((x) => `<tr><td>${esc(x.date)}</td><td>${esc(x.project || '-')}</td><td>${esc(x.status || '-')}</td><td>${rupiah(x.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Tidak ada catatan kehadiran.</td></tr>'}</table>`;
    } catch (e) { hadir = `<div class="alert err">${esc(e.message)}</div>`; }
  }
  const isi = `<p><a href="/ati/tukang">← Data tukang</a>${boleh(user, 'tukang') ? ` · <a href="/ati/tukang/${id}/ubah">Ubah</a>` : ''}</p>
  <div class="two"><div class="card"><h3>${esc(t.nama)} ${pill(t.level)} ${pill(t.status)}</h3><p class="small muted">${esc(t.ati_id)} · ${esc(t.jenis_tenaga)} · ${esc(t.domisili || '-')} · ${esc(t.no_hp || '-')}${t.umur ? ` · ${t.umur} th` : ''}</p>
    <p class="small">Ketersediaan: ${esc(t.ketersediaan)} · Tarif ${t.tarif_harian ? rupiah(t.tarif_harian) + '/hari' : '-'}${t.tarif_lembur ? ` · lembur ${rupiah(t.tarif_lembur)}/jam` : ''}</p>
    <p class="small">Masuk ${esc(t.tgl_masuk || '-')}${t.tgl_keluar ? ` · keluar ${esc(t.tgl_keluar)}` : ''}${t.pengalaman_tahun ? ` · pengalaman ${angka(t.pengalaman_tahun)} th` : ''}${t.level_lama ? ` · jenjang lama ${esc(t.level_lama)}` : ''}</p>
    ${t.riwayat_kerja ? `<p class="small"><b>Riwayat:</b> ${esc(t.riwayat_kerja)}</p>` : ''}${t.catatan ? `<p class="small"><b>Catatan:</b> ${esc(t.catatan)}</p>` : ''}${t.portofolio ? `<p class="small"><a href="${esc(t.portofolio)}" rel="noopener" target="_blank">Portofolio ↗</a></p>` : ''}</div>
    <div class="card"><h3>Nilai keahlian</h3>${sk.length ? `<table>${sk.map((x) => `<tr><td>${esc(x.skill)}<div class="small muted">${esc(x.sumber)} · ${waktu(x.diubah, false)}</div></td><td style="width:45%">${nilaiBar(x.nilai)}</td></tr>`).join('')}</table>
    <p class="small">Rata-rata <b>${rata}</b> · saran level: <b>${saran}</b>${saran !== t.level ? ` <span class="muted">(sekarang ${esc(t.level)})</span>` : ''}</p>` : '<p class="muted small">Belum ada nilai keahlian.</p>'}</div></div>
  <div class="two" style="margin-top:16px"><div class="card"><h3>Penempatan</h3>${tg.length ? `<table>${tg.map((g) => `<tr><td><a href="/ati/permintaan/${g.permintaan_id}">${esc(g.proyek)}</a><div class="small muted">${esc(g.nomor)} · ${esc(g.skill || '')}</div></td><td>${pill(g.status)}</td><td class="small">${waktu(g.dibuat, false)}</td></tr>`).join('')}</table>` : '<p class="muted small">Belum pernah ditugaskan lewat ATI.</p>'}</div>
    <div class="card"><h3>Kehadiran & upah (dari laporan harian KENDALI)</h3>${hadir || `<a class="btn sm sec" href="/ati/tukang/${id}?kehadiran=1">Ambil rekap 90 hari terakhir</a>`}</div></div>
  <div class="two" style="margin-top:16px"><div class="card"><h3>Asesmen</h3>${as.length ? `<table><tr><th>Tanggal</th><th>Keahlian / proyek</th><th>Skor</th></tr>${as.map((a) => `<tr><td>${esc(a.tanggal)}</td><td class="small">${esc(a.skill || '-')}<div class="muted">${esc(a.proyek || '')}</div></td><td><b>${Math.round(a.skor)}</b> ${pill(grade(a.skor))}</td></tr>`).join('')}</table>` : '<p class="muted small">Belum ada asesmen.</p>'}${boleh(user, 'nilai') ? `<a class="btn sm sec" href="/ati/asesmen/baru?tukang=${id}">+ Asesmen</a>` : ''}</div>
    <div class="card"><h3>Pelatihan</h3>${pl.length ? `<table>${pl.map((p) => `<tr><td><a href="/ati/pelatihan/${p.id}">${esc(p.nama)}</a><div class="small muted">${esc(p.skill || '')} · ${esc(p.mulai || '')}</div></td><td>${pill(p.hasil)}${p.nilai != null ? ` <b>${p.nilai}</b>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted small">Belum ikut pelatihan.</p>'}</div></div>
  ${ms.length ? `<div class="card" style="margin-top:16px"><h3>Masalah lapangan terkait</h3><table>${ms.map((m) => `<tr><td>${esc(m.tanggal)}</td><td><a href="/ati/masalah/${m.id}">${esc(m.uraian)}</a></td><td>${pill(m.status)}</td></tr>`).join('')}</table></div>` : ''}`;
  const hapus = boleh(user, 'tukang') ? `<div class="card" style="margin-top:16px"><h3>Hapus tukang</h3><p class="small muted">Untuk data salah input atau data contoh. Tukang yang sudah pernah ditugaskan atau punya catatan masalah lapangan tidak bisa dihapus — ubah statusnya menjadi NONAKTIF.</p>
    <form method="post" action="/ati/tukang/${id}/hapus" onsubmit="return confirm('Hapus ${esc(String(t.nama).replace(/['"\\]/g, ''))} beserta nilai, asesmen & riwayat pelatihannya?')"><button class="btn sm sec" style="color:#b42318">Hapus tukang ini</button></form></div>` : '';
  return halaman(user, t.nama, isi + hapus, url, '/ati/tukang');
}

// Hapus tukang (salah input / data contoh). Ditolak bila sudah punya penugasan atau masalah lapangan.
export async function hapus(env, user, id) {
  const t = await satu(env, 'SELECT id, ati_id, nama FROM tukang WHERE id = ?', id);
  if (!t) return null;
  const pakai = await satu(env, 'SELECT (SELECT COUNT(*) FROM penugasan WHERE tukang_id = ?) AS tugas, (SELECT COUNT(*) FROM masalah WHERE tukang_id = ?) AS masalah', id, id);
  if (pakai.tugas || pakai.masalah) return ke(`/ati/tukang/${id}`, 'err', 'Tukang ini sudah punya riwayat penugasan/masalah lapangan, jadi tidak bisa dihapus. Ubah statusnya menjadi NONAKTIF.');
  await env.DB.batch(['pelatihan_peserta', 'tukang_skill', 'asesmen'].map((tb) => env.DB.prepare(`DELETE FROM ${tb} WHERE tukang_id = ?`).bind(id))
    .concat(env.DB.prepare('DELETE FROM tukang WHERE id = ?').bind(id)));
  await catat(env, user.id, 'hapus_tukang', `${id} ${t.ati_id} ${t.nama}`);
  try { await kabari(env, 'NK', '/api/ati/tukang/hapus', { atiIds: [t.ati_id] }); } catch (_) {}
  return ke('/ati/tukang', 'ok', `Tukang ${t.nama} dihapus.`);
}
