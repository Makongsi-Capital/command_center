// Halaman depan publik, dashboard internal, dan impor data ATI lama dari KENDALI.
import { esc, html, pill, ke, layoutPublik, CFG } from '../lib/html.js';
import { bacaProfil, halamanProfil } from '../lib/profil.js';
import { halaman } from './akun.js';
import { LEVELS, dariLevelLama, JENIS, KETERSEDIAAN, STATUS_TUKANG, skorAsesmen } from '../lib/akses.js';
import { semua, satu, atiIdBaru, sinkronTukang } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { panggil } from '../lib/antarunit.js';
import { waktu } from '../lib/util.js';

export async function beranda(env) {
  const v = await bacaProfil(env);
  const n = await satu(env, "SELECT COUNT(*) AS n FROM tukang WHERE status = 'AKTIF'");
  const p = halamanProfil(v, { logo: CFG.logo, nama: 'Akademi Tukang Indonesia', eyebrow: 'Akademi Tukang Indonesia', ikonUnit: 'users', ctaUtama: ['#kontak', 'Butuh tukang untuk proyek'],
    statsBawaan: n.n ? [[String(n.n), 'Tukang aktif terdata']] : [] });
  return html(layoutPublik({ judul: 'Akademi Tukang Indonesia', isi: p.isi, nav: p.nav, kontak: p.kontakFooter, deskripsi: p.deskripsi, tentang: String(v.tentang || '').slice(0, 220) }));
}

export async function dashboard(env, user, url) {
  const [tk, lv, tugas, minta, masalah, latih, nilai, mr, belumEval] = await Promise.all([
    satu(env, "SELECT COUNT(*) AS total, SUM(status='AKTIF') AS aktif, SUM(status='AKTIF' AND ketersediaan!='TIDAK TERSEDIA') AS siap FROM tukang"),
    semua(env, "SELECT level, COUNT(*) AS n FROM tukang WHERE status='AKTIF' GROUP BY level"),
    satu(env, "SELECT COUNT(DISTINCT tukang_id) AS n FROM penugasan WHERE status='Ditugaskan'"),
    semua(env, "SELECT * FROM permintaan WHERE status IN ('Masuk','Diproses','Terpenuhi sebagian') ORDER BY id DESC LIMIT 8"),
    satu(env, "SELECT SUM(status!='CLOSED') AS buka, SUM(status='WAITING EVALUATION') AS tunggu FROM masalah"),
    semua(env, "SELECT * FROM pelatihan WHERE status IN ('RENCANA','BERJALAN') ORDER BY mulai LIMIT 6"),
    satu(env, "SELECT ROUND(AVG(skor),1) AS rata, COUNT(*) AS n FROM asesmen WHERE tanggal >= date('now','-90 days')"),
    semua(env, "SELECT * FROM material_requests WHERE status NOT IN ('Draft','Selesai','Ditolak','Dibatalkan','Ditolak Bangun Nusa') ORDER BY id DESC LIMIT 6"),
    satu(env, `SELECT COUNT(*) AS n FROM masalah m WHERE m.status != 'CLOSED' AND NOT EXISTS (SELECT 1 FROM evaluasi e WHERE e.masalah_id = m.id AND e.tanggal >= date('now','-7 days'))`),
  ]);
  const aktif = tk.aktif || 0;
  const top = await semua(env, `SELECT t.id, t.nama, t.level, ROUND(AVG(s.nilai)) AS rata FROM tukang t JOIN tukang_skill s ON s.tukang_id = t.id WHERE t.status='AKTIF' GROUP BY t.id ORDER BY rata DESC LIMIT 8`);
  const tugasan = [];
  if (minta.some((p) => p.status === 'Masuk')) tugasan.push(`<a href="/ati/permintaan">${minta.filter((p) => p.status === 'Masuk').length} permintaan tukang baru</a> menunggu diproses`);
  if (user.superAdmin) { const a = await satu(env, "SELECT COUNT(*) AS n FROM material_requests WHERE status='Menunggu ACC'"); if (a.n) tugasan.push(`<a href="/ati/material">${a.n} request material</a> menunggu ACC Anda`); }
  if (user.superAdmin && masalah.tunggu) tugasan.push(`<a href="/ati/masalah?status=WAITING%20EVALUATION">${masalah.tunggu} masalah</a> menunggu ditutup`);
  if (belumEval.n) tugasan.push(`<a href="/ati/masalah">${belumEval.n} masalah terbuka</a> belum dievaluasi 7 hari terakhir`);
  const isi = `${tugasan.length ? `<div class="card" style="margin-bottom:14px;border-left:4px solid var(--accent)"><b>Perlu tindakan</b><ul style="margin:6px 0 0">${tugasan.map((x) => `<li>${x}</li>`).join('')}</ul></div>` : ''}
  <div class="kpis"><div class="kpi"><span>Tukang aktif</span><b>${aktif}</b><span>${tk.siap || 0} siap disalurkan</span></div><div class="kpi"><span>Sedang ditugaskan</span><b>${tugas.n}</b><span>di proyek unit</span></div>
  <div class="kpi"><span>Rata skor asesmen</span><b>${nilai.rata ?? '-'}</b><span>${nilai.n} asesmen 90 hari</span></div><div class="kpi"><span>Masalah terbuka</span><b>${masalah.buka || 0}</b><span>${masalah.tunggu || 0} menunggu ditutup</span></div></div>
  <div class="two"><div class="card"><h3>Sebaran level</h3>${LEVELS.map((l) => { const n = lv.find((x) => x.level === l)?.n || 0; return `<div class="barrow"><span>${pill(l)}</span><div class="bar"><i style="width:${aktif ? Math.max(2, (n / aktif) * 100) : 0}%"></i></div><b>${n}</b></div>`; }).join('')}
    <h3 style="margin-top:18px">Nilai skill tertinggi</h3><table>${top.map((t) => `<tr><td><a href="/ati/tukang/${t.id}">${esc(t.nama)}</a></td><td>${pill(t.level)}</td><td><b>${t.rata}</b></td></tr>`).join('') || '<tr><td class="muted small">Belum ada nilai.</td></tr>'}</table></div>
  <div class="card"><h3>Permintaan tukang berjalan</h3><table>${minta.map((p) => `<tr><td><a href="/ati/permintaan/${p.id}">${esc(p.nomor)}</a><div class="small muted">${esc(p.proyek)}</div></td><td>${pill(p.status)}</td></tr>`).join('') || '<tr><td class="muted small">Tidak ada.</td></tr>'}</table>
    <h3 style="margin-top:18px">Pelatihan</h3><table>${latih.map((p) => `<tr><td><a href="/ati/pelatihan/${p.id}">${esc(p.nama)}</a><div class="small muted">${esc(p.mulai || '-')}</div></td><td>${pill(p.status)}</td></tr>`).join('') || '<tr><td class="muted small">Tidak ada.</td></tr>'}</table>
    <h3 style="margin-top:18px">Request material</h3><table>${mr.map((m) => `<tr><td><a href="/ati/material/${m.id}">${esc(m.nomor)}</a><div class="small muted">${esc(m.keperluan)}</div></td><td>${pill(m.status)}</td></tr>`).join('') || '<tr><td class="muted small">Tidak ada.</td></tr>'}</table></div></div>`;
  return halaman(user, 'Dashboard ATI', isi, url, '/ati');
}

// ---------- Impor dari KENDALI ----------
export async function formImpor(env, user, url) {
  const n = await satu(env, "SELECT (SELECT COUNT(*) FROM tukang WHERE kendali_id IS NOT NULL) AS tukang, (SELECT COUNT(*) FROM asesmen WHERE kendali_id IS NOT NULL) AS asesmen, (SELECT COUNT(*) FROM masalah WHERE kendali_id IS NOT NULL) AS masalah, (SELECT COUNT(*) FROM pelatihan WHERE kendali_key IS NOT NULL) AS pelatihan");
  const log = await semua(env, "SELECT * FROM audit_log WHERE aksi = 'impor_kendali' ORDER BY id DESC LIMIT 5");
  const isi = `<div class="card"><p>Mengambil data ATI yang selama ini ada di KENDALI: master tukang, asesmen, pelatihan, masalah lapangan, dan evaluasinya.</p>
    <ul class="small"><li>Aman dijalankan berulang: data yang sudah pernah diimpor dilewati (tidak menimpa perubahan di ATI).</li><li>Level L0–L6 dipetakan: L0–L1 → Pemula, L2 → Terampil, L3–L4 → Mahir, L5–L6 → Mandor. Level lama disimpan sebagai arsip.</li>
    <li>Skill 1–3 menjadi nilai skill awal (pakai "Nilai terakhir" bila ada, selain itu 60).</li><li>Setelah impor, ATI ID dikirim balik ke KENDALI sehingga absensi & upah tetap tersambung.</li></ul>
    <p class="small">Sudah terimpor: ${n.tukang} tukang · ${n.asesmen} asesmen · ${n.pelatihan} pelatihan · ${n.masalah} masalah.</p>
    <form method="post" action="/ati/impor"><button class="btn">Impor sekarang</button></form>
    ${log.length ? `<h3 style="margin-top:18px">Riwayat impor</h3><table>${log.map((l) => `<tr><td class="small">${waktu(l.waktu)}</td><td class="small">${esc(l.detail)}</td></tr>`).join('')}</table>` : ''}</div>`;
  return halaman(user, 'Impor dari KENDALI', isi, url);
}

const S = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const N = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const D = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : null);
const pilih = (v, list, d) => (list.includes(String(v || '').toUpperCase()) ? String(v).toUpperCase() : d);
const k15 = (v) => Math.max(1, Math.min(5, N(v) || 3));

export async function prosesImpor(env, user) {
  let d;
  try { d = await panggil(env, 'NK', '/api/ati/ekspor', {}, { timeout: 30000 }); } catch (e) { return ke('/ati/impor', 'err', e.message); }
  const proyek = d.projects || {}, pegawai = d.employees || {};
  const hasil = { tukang: 0, asesmen: 0, pelatihan: 0, masalah: 0, evaluasi: 0 };
  const idT = new Map((await semua(env, 'SELECT id, kendali_id FROM tukang WHERE kendali_id IS NOT NULL')).map((r) => [r.kendali_id, r.id]));
  const dipakai = new Set((await semua(env, 'SELECT ati_id FROM tukang')).map((r) => r.ati_id));
  const skillT = new Map();
  for (const r of d.tukang || []) {
    const x = r.data || {}; skillT.set(r.id, S(x.skill1, 60));
    if (idT.has(r.id) || !S(x.name)) continue;
    let ati = /^ATI-\d{4,}$/.test(S(x.atiId)) && !dipakai.has(S(x.atiId)) ? S(x.atiId) : await atiIdBaru(env);
    while (dipakai.has(ati)) ati = await atiIdBaru(env);
    dipakai.add(ati);
    const ins = await env.DB.prepare(`INSERT INTO tukang (ati_id, nama, no_hp, umur, domisili, jenis_tenaga, level, ketersediaan, tarif_harian, tarif_lembur, pengalaman_tahun, riwayat_kerja, portofolio, tgl_masuk, tgl_keluar, status, catatan, level_lama, kendali_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (kendali_id) DO NOTHING`).bind(ati, S(x.name, 120), S(x.phone, 30), N(x.age), S(x.domicile, 120), pilih(x.workerType, JENIS, 'TUKANG'), dariLevelLama(x.atiLevel),
      pilih(x.availability, KETERSEDIAAN, 'HARIAN'), Math.round(N(x.dailyRate) || 0), Math.round(N(x.overtimeRate) || 0), N(x.experienceYears), S(x.previousEmployers, 1000), S(x.portfolioUrl, 300), D(x.joinDate || x.inputDate), D(x.exitDate),
      pilih(x.status, STATUS_TUKANG, 'AKTIF'), S(x.notes, 1000), S(x.atiLevel, 5), r.id).run();
    if (!ins.meta.changes) continue;
    const tid = ins.meta.last_row_id; idT.set(r.id, tid); hasil.tukang++;
    const nilai = Math.max(0, Math.min(100, Math.round(N(x.rating) || 60)));
    const sk = [...new Set([x.skill1, x.skill2, x.skill3].map((s) => S(s, 60)).filter(Boolean))];
    if (sk.length) await env.DB.batch([...sk.map((s) => env.DB.prepare('INSERT INTO skills (nama, urutan) VALUES (?, 80) ON CONFLICT(nama) DO NOTHING').bind(s)),
      ...sk.map((s) => env.DB.prepare("INSERT INTO tukang_skill (tukang_id, skill, nilai, sumber) VALUES (?,?,?,'impor') ON CONFLICT DO NOTHING").bind(tid, s, nilai))]);
  }
  for (const r of d.ati_assessments || []) {
    const x = r.data || {}; const tid = idT.get(x.workerId); if (!tid) continue;
    const a = { mutu: k15(x.quality), produktivitas: k15(x.productivity), disiplin: k15(x.discipline), k3: k15(x.safety), kerjasama: k15(x.teamwork) };
    const ins = await env.DB.prepare(`INSERT INTO asesmen (tukang_id, tanggal, proyek, skill, mutu, produktivitas, disiplin, k3, kerjasama, skor, penilai, catatan, kendali_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (kendali_id) DO NOTHING`)
      .bind(tid, D(x.date) || new Date().toISOString().slice(0, 10), S(proyek[x.projectId] || '', 150), skillT.get(x.workerId) || '', a.mutu, a.produktivitas, a.disiplin, a.k3, a.kerjasama, Math.round((N(x.score) ?? skorAsesmen(a)) * 10) / 10, S(pegawai[x.assessorUserId] || '', 100), S(x.notes, 1000), r.id).run();
    hasil.asesmen += ins.meta.changes || 0;
  }
  // Pelatihan di KENDALI = satu baris per peserta → dikelompokkan per nama + tanggal
  const grup = new Map();
  for (const r of d.pelatihan || []) { const x = r.data || {}; if (!S(x.name)) continue; const k = `${S(x.name, 150)}|${D(x.date) || ''}`; if (!grup.has(k)) grup.set(k, []); grup.get(k).push(x); }
  for (const [k, rows] of grup) {
    const [nama, tanggal] = k.split('|'); const st = rows.map((x) => String(x.status || '').toUpperCase());
    const status = st.every((s) => ['LULUS', 'SELESAI', 'REMEDIAL'].includes(s)) ? 'SELESAI' : st.includes('BERJALAN') ? 'BERJALAN' : 'RENCANA';
    const ins = await env.DB.prepare('INSERT INTO pelatihan (nama, mulai, selesai, instruktur, status, kendali_key) VALUES (?,?,?,?,?,?) ON CONFLICT (kendali_key) DO NOTHING').bind(nama, tanggal || null, tanggal || null, S(rows[0].trainer, 100), status, k).run();
    if (!ins.meta.changes) continue;
    hasil.pelatihan++;
    const pid = ins.meta.last_row_id;
    const pes = rows.filter((x) => idT.get(x.workerId)).map((x) => env.DB.prepare('INSERT INTO pelatihan_peserta (pelatihan_id, tukang_id, hasil, sertifikat, catatan) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING')
      .bind(pid, idT.get(x.workerId), ['LULUS', 'REMEDIAL'].includes(String(x.status || '').toUpperCase()) ? String(x.status).toUpperCase() : String(x.status || '').toUpperCase() === 'SELESAI' ? 'LULUS' : 'TERDAFTAR', S(x.certificate, 300), S([x.result, x.notes].filter(Boolean).join(' · '), 1000)));
    if (pes.length) await env.DB.batch(pes);
  }
  const idM = new Map((await semua(env, 'SELECT id, kendali_id FROM masalah WHERE kendali_id IS NOT NULL')).map((r) => [r.kendali_id, r.id]));
  for (const r of d.ati_field_issues || []) {
    const x = r.data || {}; if (idM.has(r.id) || !S(x.problem)) continue;
    const ins = await env.DB.prepare(`INSERT INTO masalah (tanggal, kategori, proyek, tukang_id, uraian, dampak, pic, tenggat, status, catatan, kendali_id) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (kendali_id) DO NOTHING`)
      .bind(D(x.date) || new Date().toISOString().slice(0, 10), x.workerId && idT.get(x.workerId) ? 'Masalah perseorangan tukang' : 'Kendala pekerjaan', S(proyek[x.projectId] || '', 150), idT.get(x.workerId) || null, S(x.problem, 2000), S(x.impact, 1000),
        S(pegawai[x.picUserId] || '', 100), D(x.deadline), pilih(x.status, ['OPEN', 'IN PROGRESS', 'WAITING EVALUATION', 'CLOSED'], 'OPEN'), S(x.notes, 1000), r.id).run();
    if (ins.meta.changes) { idM.set(r.id, ins.meta.last_row_id); hasil.masalah++; }
  }
  for (const r of d.ati_issue_evaluations || []) {
    const x = r.data || {}; const mid = idM.get(x.issueId); if (!mid) continue;
    const ins = await env.DB.prepare('INSERT INTO evaluasi (masalah_id, tanggal, hasil, akar, tindakan, catatan, penilai, kendali_id) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (kendali_id) DO NOTHING')
      .bind(mid, D(x.date) || new Date().toISOString().slice(0, 10), String(x.status || '').toUpperCase() === 'CLOSED' ? 'Selesai' : 'Masih ada', S(x.rootCause, 1000), S(x.resolution, 1000), S(x.outcome, 1000), S(pegawai[x.evaluatorUserId] || '', 100), r.id).run();
    hasil.evaluasi += ins.meta.changes || 0;
  }
  // Kirim ATI ID balik ke KENDALI untuk semua tukang hasil impor (mirror penggajian tersambung)
  const semuaT = (await semua(env, 'SELECT id FROM tukang WHERE kendali_id IS NOT NULL')).map((r) => r.id);
  for (let i = 0; i < semuaT.length; i += 50) await sinkronTukang(env, semuaT.slice(i, i + 50));
  const ringkas = `${hasil.tukang} tukang, ${hasil.asesmen} asesmen, ${hasil.pelatihan} pelatihan, ${hasil.masalah} masalah, ${hasil.evaluasi} evaluasi`;
  await catat(env, user.id, 'impor_kendali', ringkas);
  return ke('/ati/impor', 'ok', `Impor selesai: ${ringkas} baru.`);
}
