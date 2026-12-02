// Masalah lapangan (kendala pekerjaan, masalah tim, masalah perseorangan tukang) + evaluasi pekanan.
// Alur: OPEN → IN PROGRESS → WAITING EVALUATION → CLOSED (ditutup Kepala ATI). Evaluasi pekanan: Selesai / Masih ada.
import { esc, pill, ke } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh, KATEGORI_MASALAH } from '../lib/akses.js';
import { teks, tgl, semua, satu, jalan } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { tanggalWita, waktu } from '../lib/util.js';

const opsi = (list, pilih) => list.map((x) => `<option ${x === pilih ? 'selected' : ''}>${esc(x)}</option>`).join('');
const mingguIni = () => { const d = new Date(tanggalWita() + 'T00:00:00Z'); const h = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - h); return d.toISOString().slice(0, 10); };

export async function daftar(env, user, url) {
  const f = url.searchParams.get('status') || 'terbuka';
  const rows = await semua(env, `SELECT m.*, t.nama AS tukang, (SELECT hasil || ' · ' || tanggal FROM evaluasi e WHERE e.masalah_id = m.id ORDER BY e.tanggal DESC, e.id DESC LIMIT 1) AS eval_terakhir,
    (SELECT COUNT(*) FROM evaluasi e WHERE e.masalah_id = m.id AND e.tanggal >= ?) AS eval_pekan_ini FROM masalah m LEFT JOIN tukang t ON t.id = m.tukang_id
    ${f === 'terbuka' ? "WHERE m.status != 'CLOSED'" : f === 'semua' ? '' : 'WHERE m.status = ?'} ORDER BY m.tanggal DESC, m.id DESC LIMIT 300`, mingguIni(), ...(f === 'terbuka' || f === 'semua' ? [] : [f]));
  const rekap = await semua(env, "SELECT kategori, SUM(status != 'CLOSED') AS buka, SUM(status = 'CLOSED') AS tutup FROM masalah GROUP BY kategori");
  const tukang = await semua(env, "SELECT id, nama, ati_id FROM tukang WHERE status = 'AKTIF' ORDER BY nama");
  const isi = `<div class="kpis">${KATEGORI_MASALAH.map((k) => { const r = rekap.find((x) => x.kategori === k) || {}; return `<div class="kpi"><span>${esc(k)}</span><b>${r.buka || 0}</b><span>terbuka · ${r.tutup || 0} selesai</span></div>`; }).join('')}<div class="kpi"><span>Belum dievaluasi pekan ini</span><b>${rows.filter((m) => m.status !== 'CLOSED' && !m.eval_pekan_ini).length}</b><span>pekan mulai ${mingguIni()}</span></div></div>
  <div class="two"><div><form class="row" style="margin-bottom:10px"><select name="status" style="max-width:220px" onchange="this.form.submit()">${[['terbuka', 'Masih terbuka'], ['semua', 'Semua'], ['OPEN', 'OPEN'], ['IN PROGRESS', 'IN PROGRESS'], ['WAITING EVALUATION', 'WAITING EVALUATION'], ['CLOSED', 'CLOSED']].map(([v, l]) => `<option value="${v}" ${v === f ? 'selected' : ''}>${l}</option>`).join('')}</select></form>
  <table><tr><th>Tanggal</th><th>Masalah</th><th>Evaluasi terakhir</th><th>Status</th></tr>${rows.map((m) => `<tr><td class="small">${esc(m.tanggal)}</td><td><a href="/ati/masalah/${m.id}">${esc(m.uraian.slice(0, 120))}</a><div class="small muted">${esc(m.kategori)}${m.proyek ? ' · ' + esc(m.proyek) : ''}${m.tukang ? ' · ' + esc(m.tukang) : ''}${m.pic ? ' · PIC ' + esc(m.pic) : ''}</div></td>
    <td class="small">${esc(m.eval_terakhir || '-')}${m.status !== 'CLOSED' && !m.eval_pekan_ini ? '<div style="color:var(--danger)">belum dievaluasi pekan ini</div>' : ''}</td><td>${pill(m.status)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Tidak ada masalah.</td></tr>'}</table></div>
  ${boleh(user, 'masalah') ? `<div class="card"><h3>Catat masalah</h3><form method="post" action="/ati/masalah/baru"><div class="two"><div class="f"><label>Tanggal</label><input type="date" name="tanggal" value="${tanggalWita()}"></div><div class="f"><label>Kategori</label><select name="kategori">${opsi(KATEGORI_MASALAH, '')}</select></div></div>
  <div class="f"><label>Proyek / lokasi</label><input name="proyek" maxlength="150"></div><div class="f"><label>Tukang terkait (opsional)</label><select name="tukang_id"><option value="">—</option>${tukang.map((t) => `<option value="${t.id}">${esc(t.nama)} · ${esc(t.ati_id)}</option>`).join('')}</select></div>
  <div class="f"><label>Uraian masalah</label><textarea name="uraian" required maxlength="2000"></textarea></div><div class="f"><label>Dampak</label><textarea name="dampak" maxlength="1000" style="min-height:60px"></textarea></div>
  <div class="two"><div class="f"><label>PIC penanganan</label><input name="pic" maxlength="100" value="${esc(user.nama)}"></div><div class="f"><label>Tenggat</label><input type="date" name="tenggat"></div></div><button class="btn">Simpan</button></form></div>` : ''}</div>`;
  return halaman(user, 'Masalah lapangan', isi, url, '/ati/masalah');
}

export async function simpan(env, user, request) {
  const f = await request.formData();
  const uraian = teks(f, 'uraian', 2000);
  const kategori = KATEGORI_MASALAH.includes(String(f.get('kategori'))) ? String(f.get('kategori')) : KATEGORI_MASALAH[0];
  if (!uraian) return ke('/ati/masalah', 'err', 'Uraian masalah wajib.');
  const tid = Number(f.get('tukang_id')) || null;
  const r = await jalan(env, 'INSERT INTO masalah (tanggal, kategori, proyek, tukang_id, uraian, dampak, pic, tenggat, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?)',
    tgl(f, 'tanggal') || tanggalWita(), kategori, teks(f, 'proyek', 150), tid, uraian, teks(f, 'dampak', 1000), teks(f, 'pic', 100), tgl(f, 'tenggat'), user.id);
  await catat(env, user.id, 'masalah_baru', String(r.meta.last_row_id));
  return ke(`/ati/masalah/${r.meta.last_row_id}`, 'ok', 'Masalah tercatat.');
}

export async function detail(env, user, id, url) {
  const m = await satu(env, 'SELECT m.*, t.nama AS tukang FROM masalah m LEFT JOIN tukang t ON t.id = m.tukang_id WHERE m.id = ?', id);
  if (!m) return null;
  const ev = await semua(env, 'SELECT * FROM evaluasi WHERE masalah_id = ? ORDER BY tanggal DESC, id DESC', id);
  const tombol = [];
  if (boleh(user, 'masalah') && m.status === 'OPEN') tombol.push(['mulai', 'Mulai tangani']);
  if (boleh(user, 'masalah') && m.status === 'IN PROGRESS') tombol.push(['ajukan', 'Selesai ditangani → minta evaluasi']);
  if (user.superAdmin && m.status === 'WAITING EVALUATION') tombol.push(['tutup', 'Tutup masalah'], ['buka', 'Belum beres → buka lagi']);
  const isi = `<p><a href="/ati/masalah">← Masalah lapangan</a></p><div class="two"><div class="card"><h3>${pill(m.status)} ${esc(m.kategori)}</h3><p>${esc(m.uraian)}</p>
    ${m.dampak ? `<p class="small"><b>Dampak:</b> ${esc(m.dampak)}</p>` : ''}<p class="small">${esc(m.tanggal)} · ${esc(m.proyek || '-')}${m.tukang ? ` · <a href="/ati/tukang/${m.tukang_id}">${esc(m.tukang)}</a>` : ''} · PIC ${esc(m.pic || '-')}${m.tenggat ? ' · tenggat ' + esc(m.tenggat) : ''}</p>
    ${tombol.length ? `<form method="post" action="/ati/masalah/${id}/status" class="row"><input name="catatan" placeholder="Catatan (opsional)" maxlength="300" style="flex:1">${tombol.map(([v, l]) => `<button class="btn sm ${v === 'buka' ? 'sec' : ''}" name="aksi" value="${v}">${l}</button>`).join('')}</form>` : ''}
    ${m.catatan ? `<p class="small muted">${esc(m.catatan).replace(/\n/g, '<br>')}</p>` : ''}</div>
    <div class="card"><h3>Evaluasi pekanan</h3>${boleh(user, 'evaluasi') && m.status !== 'CLOSED' ? `<form method="post" action="/ati/masalah/${id}/evaluasi"><div class="two"><div class="f"><label>Pekan / tanggal</label><input type="date" name="tanggal" value="${tanggalWita()}"></div><div class="f"><label>Hasil</label><select name="hasil"><option>Masih ada</option><option>Selesai</option></select></div></div>
      <div class="f"><label>Akar masalah</label><textarea name="akar" maxlength="1000" style="min-height:60px"></textarea></div><div class="f"><label>Tindakan / solusi</label><textarea name="tindakan" maxlength="1000" style="min-height:60px"></textarea></div><button class="btn sm">Simpan evaluasi</button></form>` : ''}
    <table>${ev.map((e) => `<tr><td class="small">${esc(e.tanggal)}</td><td>${pill(e.hasil === 'Selesai' ? 'Closed' : 'Open').replace(/>[^<]*</, '>' + esc(e.hasil) + '<')}</td><td class="small">${e.akar ? `<b>Akar:</b> ${esc(e.akar)}<br>` : ''}${e.tindakan ? `<b>Tindakan:</b> ${esc(e.tindakan)}` : ''}<div class="muted">${esc(e.penilai)}</div></td></tr>`).join('') || '<tr><td class="muted small">Belum ada evaluasi.</td></tr>'}</table></div></div>`;
  return halaman(user, 'Masalah lapangan', isi, url, '/ati/masalah');
}

export async function ubahStatus(env, user, id, request) {
  const m = await satu(env, 'SELECT * FROM masalah WHERE id = ?', id);
  if (!m) return null;
  const f = await request.formData();
  const a = String(f.get('aksi') || ''), cat = teks(f, 'catatan', 300);
  const peta = { mulai: ['OPEN', 'IN PROGRESS', 'masalah'], ajukan: ['IN PROGRESS', 'WAITING EVALUATION', 'masalah'], tutup: ['WAITING EVALUATION', 'CLOSED', 'kepala'], buka: ['WAITING EVALUATION', 'IN PROGRESS', 'kepala'] }[a];
  if (!peta || m.status !== peta[0]) return ke(`/ati/masalah/${id}`, 'err', 'Aksi tidak sesuai status.');
  if (peta[2] === 'kepala' ? !user.superAdmin : !boleh(user, 'masalah')) return ke(`/ati/masalah/${id}`, 'err', 'Tidak berwenang.');
  const baris = `${waktu(new Date().toISOString().replace('T', ' ').slice(0, 19))} · ${user.nama}: ${m.status} → ${peta[1]}${cat ? ' — ' + cat : ''}`;
  await jalan(env, "UPDATE masalah SET status = ?, catatan = TRIM(catatan || char(10) || ?), diubah = datetime('now') WHERE id = ?", peta[1], baris, id);
  await catat(env, user.id, 'masalah_' + a, String(id));
  return ke(`/ati/masalah/${id}`, 'ok', 'Status diperbarui.');
}

export async function evaluasi(env, user, id, request) {
  const m = await satu(env, 'SELECT * FROM masalah WHERE id = ?', id);
  if (!m || m.status === 'CLOSED') return ke(`/ati/masalah/${id}`, 'err', 'Masalah sudah ditutup.');
  const f = await request.formData();
  const hasil = String(f.get('hasil')) === 'Selesai' ? 'Selesai' : 'Masih ada';
  await jalan(env, 'INSERT INTO evaluasi (masalah_id, tanggal, hasil, akar, tindakan, penilai) VALUES (?,?,?,?,?,?)', id, tgl(f, 'tanggal') || tanggalWita(), hasil, teks(f, 'akar', 1000), teks(f, 'tindakan', 1000), user.nama);
  if (hasil === 'Selesai' && m.status !== 'WAITING EVALUATION') await jalan(env, "UPDATE masalah SET status = 'WAITING EVALUATION', diubah = datetime('now') WHERE id = ?", id);
  await catat(env, user.id, 'evaluasi_masalah', `${id} ${hasil}`);
  return ke(`/ati/masalah/${id}`, 'ok', hasil === 'Selesai' ? 'Evaluasi tersimpan. Masalah menunggu ditutup Kepala ATI.' : 'Evaluasi tersimpan.');
}
