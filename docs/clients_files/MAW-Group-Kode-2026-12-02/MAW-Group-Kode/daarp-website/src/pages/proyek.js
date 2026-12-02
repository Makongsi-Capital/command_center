// Proyek desain: tahapan, daftar gambar & revisi, berkas (R2).
import { esc, pill, ke, html } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh, lihatKeuangan, STATUS_PROYEK, DISIPLIN, TAHAP_BAKU, label } from '../lib/akses.js';
import { teks, tgl, semua, satu, jalan, urlAman, progres, kabarProyek } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { waktu, tanggalWita, rupiah, parseRupiah } from '../lib/util.js';

const MAKS_BERKAS = 50 * 1024 * 1024;
const opsi = (list, pilih) => list.map((x) => `<option ${x === pilih ? 'selected' : ''}>${esc(x)}</option>`).join('');
const bar = (n) => `<div class="bar" style="min-width:90px"><i style="width:${Math.max(0, Math.min(100, n))}%"></i></div>`;

async function kodeBaru(env) {
  const th = tanggalWita().slice(0, 4);
  const r = await env.DB.prepare(`INSERT INTO counters (jenis, periode, terakhir) VALUES ('PRY', ?, 1) ON CONFLICT (jenis, periode) DO UPDATE SET terakhir = terakhir + 1 RETURNING terakhir`).bind(th).first();
  return `RS-${th}-${String(r.terakhir).padStart(3, '0')}`;
}

export async function buatProyek(env, user, d) {
  const kode = await kodeBaru(env);
  const r = await jalan(env, 'INSERT INTO proyek (kode, nama, klien, sumber, lokasi, lingkup, pic_id, mulai, target, catatan, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    kode, d.nama, d.klien || '', d.sumber || 'INTERNAL', d.lokasi || '', d.lingkup || '', d.pic_id || null, d.mulai || tanggalWita(), d.target || null, d.catatan || '', user?.id || null);
  const id = r.meta.last_row_id;
  await env.DB.batch(TAHAP_BAKU.map(([nama, bobot], i) => env.DB.prepare('INSERT INTO tahap (proyek_id, urutan, nama, bobot, status) VALUES (?,?,?,?,?)').bind(id, i + 1, nama, bobot, i === 0 ? 'Berjalan' : 'Belum')));
  return { id, kode };
}

export async function daftar(env, user, url) {
  const f = url.searchParams.get('status') || 'Aktif';
  const rows = await semua(env, `SELECT p.*, u.nama AS pic, (SELECT COUNT(*) FROM gambar g WHERE g.proyek_id = p.id) AS n_gambar FROM proyek p LEFT JOIN users u ON u.id = p.pic_id
    ${f === 'semua' ? '' : 'WHERE p.status = ?'} ORDER BY p.id DESC LIMIT 300`, ...(f === 'semua' ? [] : [f]));
  const pg = await Promise.all(rows.map((p) => progres(env, p.id)));
  const isi = `<div class="row" style="margin-bottom:12px">${boleh(user, 'proyek') ? '<a class="btn" href="/daarp/proyek/baru">+ Proyek</a>' : ''}
    <form class="row"><select name="status" style="max-width:180px" onchange="this.form.submit()">${[...STATUS_PROYEK, 'semua'].map((s) => `<option value="${s}" ${s === f ? 'selected' : ''}>${s === 'semua' ? 'Semua' : s}</option>`).join('')}</select></form></div>
  <table><tr><th>Proyek</th><th>Klien / sumber</th><th>PIC</th><th>Tahap</th><th>Progres</th><th>Target</th><th>Status</th></tr>
  ${rows.map((p, i) => `<tr><td><a href="/daarp/proyek/${p.id}"><b>${esc(p.nama)}</b></a><div class="small muted">${esc(p.kode)} · ${p.n_gambar} gambar</div></td>
    <td class="small">${esc(p.klien || '-')}<div class="muted">${esc(label[p.sumber] || p.sumber)}</div></td><td class="small">${esc(p.pic || '-')}</td><td class="small">${esc(pg[i].tahap)}</td>
    <td>${bar(pg[i].persen)}<span class="small">${pg[i].persen}%</span></td><td class="small"${p.status === 'Aktif' && p.target && p.target < tanggalWita() ? ' style="color:var(--danger)"' : ''}>${esc(p.target || '-')}</td><td>${pill(p.status)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Belum ada proyek.</td></tr>'}</table>`;
  return halaman(user, 'Proyek desain', isi, url, '/daarp/proyek');
}

export async function form(env, user, id, url) {
  const p = id ? await satu(env, 'SELECT * FROM proyek WHERE id = ?', id) : null;
  if (id && !p) return null;
  const staf = await semua(env, "SELECT id, nama, role FROM users WHERE status = 'aktif' AND role IN ('Kepala Studio','Arsitek') ORDER BY nama");
  const isi = `<form method="post" action="/daarp/proyek/${id || 'baru'}" class="card" style="max-width:760px">
    <div class="f"><label>Nama proyek</label><input name="nama" required maxlength="160" value="${esc(p?.nama || '')}"></div>
    <div class="two"><div class="f"><label>Klien</label><input name="klien" maxlength="120" value="${esc(p?.klien || '')}"></div>
    <div class="f"><label>Sumber</label><select name="sumber" ${p && ['NK', 'TJM'].includes(p.sumber) ? 'disabled' : ''}>${['INTERNAL', 'EKSTERNAL', ...(p && ['NK', 'TJM'].includes(p.sumber) ? [p.sumber] : [])].map((s) => `<option value="${s}" ${s === (p?.sumber || 'INTERNAL') ? 'selected' : ''}>${esc(label[s])}</option>`).join('')}</select></div></div>
    <div class="f"><label>Lokasi</label><input name="lokasi" maxlength="200" value="${esc(p?.lokasi || '')}"></div>
    <div class="f"><label>Lingkup pekerjaan desain</label><textarea name="lingkup" maxlength="2000">${esc(p?.lingkup || '')}</textarea></div>
    <div class="three"><div class="f"><label>PIC arsitek</label><select name="pic_id"><option value="">—</option>${staf.map((s) => `<option value="${s.id}" ${s.id === p?.pic_id ? 'selected' : ''}>${esc(s.nama)}</option>`).join('')}</select></div>
    <div class="f"><label>Mulai</label><input type="date" name="mulai" value="${esc(p?.mulai || tanggalWita())}"></div><div class="f"><label>Target selesai</label><input type="date" name="target" value="${esc(p?.target || '')}"></div></div>
    ${p ? `<div class="f"><label>Status</label><select name="status">${opsi(STATUS_PROYEK, p.status)}</select></div>` : ''}
    <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="1000" style="min-height:60px">${esc(p?.catatan || '')}</textarea></div>
    ${p ? '' : '<p class="small muted">Tahapan baku dibuat otomatis: Brief & survei, Konsep, Pra-rancangan, Pengembangan desain, Gambar kerja (DED), Review internal, Serah terima. Bobot bisa diubah di halaman proyek.</p>'}
    <button class="btn">Simpan</button></form>`;
  return halaman(user, p ? `Ubah ${p.kode}` : 'Proyek baru', isi, url, '/daarp/proyek');
}

export async function simpan(env, user, id, request) {
  const f = await request.formData();
  const d = { nama: teks(f, 'nama', 160), klien: teks(f, 'klien', 120), sumber: ['INTERNAL', 'EKSTERNAL'].includes(String(f.get('sumber'))) ? String(f.get('sumber')) : 'INTERNAL',
    lokasi: teks(f, 'lokasi', 200), lingkup: teks(f, 'lingkup', 2000), pic_id: Number(f.get('pic_id')) || null, mulai: tgl(f, 'mulai'), target: tgl(f, 'target'), catatan: teks(f, 'catatan', 1000) };
  if (!d.nama) return ke(`/daarp/proyek/${id || 'baru'}`, 'err', 'Nama proyek wajib.');
  if (!id) { const r = await buatProyek(env, user, d); await catat(env, user.id, 'proyek_baru', r.kode); return ke(`/daarp/proyek/${r.id}`, 'ok', `Proyek ${r.kode} dibuat.`); }
  const p = await satu(env, 'SELECT * FROM proyek WHERE id = ?', id);
  if (!p) return null;
  const status = STATUS_PROYEK.includes(String(f.get('status'))) ? String(f.get('status')) : p.status;
  await jalan(env, "UPDATE proyek SET nama=?, klien=?, sumber=?, lokasi=?, lingkup=?, pic_id=?, mulai=?, target=?, catatan=?, status=?, diubah=datetime('now') WHERE id=?",
    d.nama, d.klien, ['NK', 'TJM'].includes(p.sumber) ? p.sumber : d.sumber, d.lokasi, d.lingkup, d.pic_id, d.mulai, d.target, d.catatan, status, id);
  await catat(env, user.id, 'proyek_ubah', p.kode);
  if (status !== p.status || d.target !== p.target) await kabarProyek(env, id, 'proyek', `Proyek desain ${p.kode}: status ${status}${d.target ? ', target ' + d.target : ''}`);
  return ke(`/daarp/proyek/${id}`, 'ok', 'Tersimpan.');
}

export async function detail(env, user, id, url) {
  const p = await satu(env, 'SELECT p.*, u.nama AS pic FROM proyek p LEFT JOIN users u ON u.id = p.pic_id WHERE p.id = ?', id);
  if (!p) return null;
  const keu = lihatKeuangan(user);
  const [th, gb, st, pm, pg, bayar] = await Promise.all([
    semua(env, 'SELECT * FROM tahap WHERE proyek_id = ? ORDER BY urutan', id),
    semua(env, 'SELECT g.*, b.nama AS berkas_nama, b.ukuran FROM gambar g LEFT JOIN berkas b ON b.id = g.berkas_id WHERE g.proyek_id = ? ORDER BY g.disiplin, g.nomor', id),
    semua(env, 'SELECT * FROM serah_terima WHERE proyek_id = ? ORDER BY id DESC', id),
    semua(env, 'SELECT * FROM permintaan WHERE proyek_id = ? ORDER BY id DESC', id),
    progres(env, id),
    keu ? semua(env, 'SELECT b.*, u.nama AS oleh FROM pembayaran b LEFT JOIN users u ON u.id = b.dibuat_oleh WHERE b.proyek_id = ? ORDER BY b.tanggal DESC, b.id DESC', id) : []]);
  const bisaP = boleh(user, 'proyek'), bisaG = boleh(user, 'gambar');
  const totBobot = th.reduce((s, t) => s + t.bobot, 0);
  const tahapRows = th.map((t) => `<tr><td>${t.urutan}. ${esc(t.nama)}</td><td>${t.bobot}%</td><td>${pill(t.status)}</td><td class="small">${esc(t.rencana || '-')}${t.selesai ? ` · selesai ${esc(t.selesai)}` : ''}</td>
    <td>${bisaP ? `<form method="post" action="/daarp/proyek/${id}/tahap/${t.id}" class="row" style="margin:0;gap:6px"><select name="status" style="width:auto">${opsi(['Belum', 'Berjalan', 'Selesai'], t.status)}</select><input type="date" name="rencana" value="${esc(t.rencana || '')}" style="width:auto"><input name="bobot" value="${t.bobot}" style="width:64px" inputmode="decimal"><button class="btn sm sec">Simpan</button></form>` : ''}</td></tr>`).join('');
  const gambarRows = gb.map((g) => `<tr><td><b>${esc(g.nomor)}</b> <span class="small muted">Rev.${g.revisi}</span><div class="small">${esc(g.judul)}</div></td><td class="small">${esc(g.disiplin)}</td><td>${pill(g.status)}</td>
    <td class="small">${g.berkas_id ? `<a href="/daarp/berkas/${g.berkas_id}">${esc(g.berkas_nama)}</a> <span class="muted">(${Math.ceil((g.ukuran || 0) / 1024)} KB)</span>` : ''}${g.tautan ? `${g.berkas_id ? '<br>' : ''}<a href="${esc(g.tautan)}" target="_blank" rel="noopener">tautan ↗</a>` : ''}${!g.berkas_id && !g.tautan ? '<span class="muted">belum ada berkas</span>' : ''}</td>
    <td><a class="btn sm sec" href="/daarp/proyek/${id}/gambar/${g.id}">Buka</a></td></tr>`).join('');
  const isi = `<p><a href="/daarp/proyek">← Proyek</a></p>
  <div class="two"><div class="card"><h3>${esc(p.nama)} ${pill(p.status)}</h3><p class="small muted">${esc(p.kode)} · ${esc(label[p.sumber] || p.sumber)}${p.klien ? ' · ' + esc(p.klien) : ''}</p>
    <p class="small">${esc(p.lokasi || '')}</p>${p.lingkup ? `<p class="small">${esc(p.lingkup).replace(/\n/g, '<br>')}</p>` : ''}
    <p class="small">PIC ${esc(p.pic || '-')} · mulai ${esc(p.mulai || '-')} · target <b${p.status === 'Aktif' && p.target && p.target < tanggalWita() ? ' style="color:var(--danger)"' : ''}>${esc(p.target || '-')}</b></p>
    <div class="row">${bar(pg.persen)}<b>${pg.persen}%</b><span class="small muted">tahap: ${esc(pg.tahap)}</span></div>
    ${bisaP ? `<p style="margin-top:12px"><a class="btn sm sec" href="/daarp/proyek/${id}/ubah">Ubah proyek</a></p>` : ''}</div>
  <div class="card"><h3>Permintaan & serah terima</h3>${pm.length ? `<table>${pm.map((x) => `<tr><td><a href="/daarp/permintaan/${x.id}">${esc(x.nomor)}</a><div class="small muted">${esc(label[x.unit_kode] || x.unit_kode)} · ${esc(x.judul)}</div></td><td>${pill(x.status)}</td></tr>`).join('')}</table>` : '<p class="small muted">Tidak terkait permintaan unit.</p>'}
    ${st.length ? `<table style="margin-top:10px">${st.map((s) => `<tr><td><a href="/daarp/serah-terima/${s.id}">${esc(s.nomor)}</a><div class="small muted">${esc(label[s.unit_kode] || s.unit_kode)} · ${waktu(s.dikirim || s.dibuat, false)}</div></td><td>${pill(s.status)}</td></tr>`).join('')}</table>` : ''}
    ${boleh(user, 'kirim') && gb.length ? `<p style="margin-top:12px"><a class="btn sm" href="/daarp/serah-terima/baru?proyek=${id}">Kirim serah terima gambar</a></p>` : ''}</div></div>
  ${keu ? kartuKeuangan(p, bayar, boleh(user, 'keuangan')) : ''}
  <h3 style="margin-top:18px">Tahapan desain</h3>${totBobot !== 100 ? `<p class="small" style="color:var(--danger)">Total bobot ${totBobot}% (sebaiknya 100%).</p>` : ''}
  <table><tr><th>Tahap</th><th>Bobot</th><th>Status</th><th>Rencana</th><th></th></tr>${tahapRows}</table>
  <h3 style="margin-top:18px">Daftar gambar</h3><table><tr><th>No. gambar</th><th>Disiplin</th><th>Status</th><th>Berkas</th><th></th></tr>${gambarRows || '<tr><td colspan="5" class="muted">Belum ada gambar.</td></tr>'}</table>
  ${bisaG ? `<form method="post" action="/daarp/proyek/${id}/gambar" class="card" style="margin-top:12px"><h3>Tambah gambar</h3><div class="three"><div class="f"><label>No. gambar</label><input name="nomor" required maxlength="40" placeholder="A-101"></div>
    <div class="f"><label>Judul</label><input name="judul" required maxlength="160" placeholder="Denah lantai 1"></div><div class="f"><label>Disiplin</label><select name="disiplin">${opsi(DISIPLIN, 'Arsitektur')}</select></div></div><button class="btn sm">Tambah</button></form>` : ''}`;
  return halaman(user, `Proyek ${p.kode}`, isi, url, '/daarp/proyek');
}

function kartuKeuangan(p, bayar, ubah) {
  const dibayar = bayar.reduce((s, b) => s + b.jumlah, 0), sisa = Math.max(0, (p.nilai_kontrak || 0) - dibayar);
  return `<div class="card" style="margin-top:16px"><div class="row"><h3 style="margin:0">Keuangan proyek</h3><span class="sp"></span><span class="small muted">Nilai kontrak = fee desain yang disepakati klien</span></div>
  <div class="kpis" style="margin:14px 0"><div class="kpi"><b>${rupiah(p.nilai_kontrak)}</b><span>Nilai kontrak</span></div><div class="kpi"><b class="good">${rupiah(dibayar)}</b><span>Sudah dibayar · ${bayar.length} pembayaran</span></div>
  <div class="kpi"><b${sisa ? ' class="warn"' : ''}>${rupiah(sisa)}</b><span>Sisa tagihan</span></div></div>
  ${bayar.length ? `<table><tr><th>Tanggal</th><th>Keterangan</th><th class="right">Jumlah</th><th>Dicatat</th>${ubah ? '<th></th>' : ''}</tr>${bayar.map((b) => `<tr><td>${esc(b.tanggal)}</td><td class="small">${esc(b.keterangan || '-')}</td><td class="right">${rupiah(b.jumlah)}</td><td class="small muted">${esc(b.oleh || '')}</td>
    ${ubah ? `<td><form method="post" action="/daarp/proyek/${p.id}/bayar/${b.id}/hapus" style="margin:0" onsubmit="return confirm('Hapus pembayaran ini?')"><button class="btn sm sec">Hapus</button></form></td>` : ''}</tr>`).join('')}</table>` : '<p class="small muted">Belum ada pembayaran tercatat.</p>'}
  ${ubah ? `<div class="two" style="margin-top:12px"><form method="post" action="/daarp/proyek/${p.id}/keuangan" class="row" style="align-items:flex-end"><div class="f" style="flex:1;margin:0"><label>Nilai kontrak (Rp)</label><input name="nilai_kontrak" inputmode="numeric" value="${p.nilai_kontrak ? p.nilai_kontrak.toLocaleString('id-ID') : ''}" placeholder="mis. 45.000.000"></div><button class="btn sm sec">Simpan nilai</button></form>
  <form method="post" action="/daarp/proyek/${p.id}/bayar" class="row" style="align-items:flex-end"><div class="f" style="margin:0;width:150px"><label>Tanggal</label><input type="date" name="tanggal" value="${tanggalWita()}" required></div>
  <div class="f" style="margin:0;flex:1;min-width:130px"><label>Jumlah (Rp)</label><input name="jumlah" inputmode="numeric" required placeholder="mis. 15.000.000"></div><div class="f" style="margin:0;flex:1;min-width:140px"><label>Keterangan</label><input name="keterangan" maxlength="160" placeholder="Termin 1 / DP"></div><button class="btn sm">Catat pembayaran</button></form></div>` : ''}</div>`;
}

export async function simpanKeuangan(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM proyek WHERE id = ?', id);
  if (!p) return null;
  const f = await request.formData();
  const raw = String(f.get('nilai_kontrak') ?? '').trim();
  const nilai = raw === '' ? 0 : parseRupiah(raw);
  if (!Number.isFinite(nilai) || nilai < 0 || nilai > 1e13) return ke(`/daarp/proyek/${id}`, 'err', 'Nilai kontrak tidak valid.');
  await jalan(env, "UPDATE proyek SET nilai_kontrak = ?, diubah = datetime('now') WHERE id = ?", nilai, id);
  await catat(env, user.id, 'proyek_nilai', `${p.kode}: ${rupiah(nilai)}`);
  return ke(`/daarp/proyek/${id}`, 'ok', 'Nilai kontrak tersimpan.');
}

export async function tambahBayar(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM proyek WHERE id = ?', id);
  if (!p) return null;
  const f = await request.formData();
  const jumlah = parseRupiah(f.get('jumlah')), tanggal = tgl(f, 'tanggal');
  if (!Number.isFinite(jumlah) || jumlah <= 0 || jumlah > 1e13) return ke(`/daarp/proyek/${id}`, 'err', 'Jumlah pembayaran tidak valid.');
  if (!tanggal || tanggal > tanggalWita()) return ke(`/daarp/proyek/${id}`, 'err', 'Tanggal pembayaran tidak valid (tidak boleh di masa depan).');
  const sudah = (await satu(env, 'SELECT COALESCE(SUM(jumlah),0) AS n FROM pembayaran WHERE proyek_id = ?', id)).n;
  if (p.nilai_kontrak > 0 && sudah + jumlah > p.nilai_kontrak) return ke(`/daarp/proyek/${id}`, 'err', `Total pembayaran melebihi nilai kontrak (sisa ${rupiah(p.nilai_kontrak - sudah)}).`);
  await jalan(env, 'INSERT INTO pembayaran (proyek_id, tanggal, jumlah, keterangan, dibuat_oleh) VALUES (?,?,?,?,?)', id, tanggal, jumlah, teks(f, 'keterangan', 160), user.id);
  await catat(env, user.id, 'pembayaran', `${p.kode}: ${rupiah(jumlah)}`);
  return ke(`/daarp/proyek/${id}`, 'ok', `Pembayaran ${rupiah(jumlah)} dicatat.`);
}

export async function hapusBayar(env, user, id, bid) {
  const b = await satu(env, 'SELECT b.*, p.kode FROM pembayaran b JOIN proyek p ON p.id = b.proyek_id WHERE b.id = ? AND b.proyek_id = ?', bid, id);
  if (!b) return null;
  await jalan(env, 'DELETE FROM pembayaran WHERE id = ?', bid);
  await catat(env, user.id, 'pembayaran_hapus', `${b.kode}: ${rupiah(b.jumlah)} (${b.tanggal})`);
  return ke(`/daarp/proyek/${id}`, 'ok', 'Pembayaran dihapus.');
}

export async function simpanTahap(env, user, id, tid, request) {
  const t = await satu(env, 'SELECT * FROM tahap WHERE id = ? AND proyek_id = ?', tid, id);
  if (!t) return null;
  const f = await request.formData();
  const status = ['Belum', 'Berjalan', 'Selesai'].includes(String(f.get('status'))) ? String(f.get('status')) : t.status;
  const bobot = Math.max(0, Math.min(100, Number(String(f.get('bobot') || t.bobot).replace(',', '.')) || 0));
  await jalan(env, 'UPDATE tahap SET status = ?, bobot = ?, rencana = ?, selesai = ? WHERE id = ?', status, bobot, tgl(f, 'rencana'), status === 'Selesai' ? (t.selesai || tanggalWita()) : null, tid);
  await jalan(env, "UPDATE proyek SET diubah = datetime('now') WHERE id = ?", id);
  await catat(env, user.id, 'tahap', `${id}:${t.nama}:${status}`);
  if (status !== t.status) { const pg = await progres(env, id); await kabarProyek(env, id, 'progres', `Tahap "${t.nama}" ${status.toLowerCase()} — progres desain ${pg.persen}%`); }
  return ke(`/daarp/proyek/${id}`, 'ok', 'Tahap diperbarui.');
}

export async function tambahGambar(env, user, id, request) {
  const f = await request.formData();
  const nomor = teks(f, 'nomor', 40), judul = teks(f, 'judul', 160);
  const disiplin = DISIPLIN.includes(String(f.get('disiplin'))) ? String(f.get('disiplin')) : 'Arsitektur';
  if (!nomor || !judul) return ke(`/daarp/proyek/${id}`, 'err', 'No. gambar dan judul wajib.');
  try { await jalan(env, 'INSERT INTO gambar (proyek_id, nomor, judul, disiplin) VALUES (?,?,?,?)', id, nomor, judul, disiplin); }
  catch (e) { if (/UNIQUE/i.test(String(e?.message))) return ke(`/daarp/proyek/${id}`, 'err', `No. gambar ${nomor} sudah ada di proyek ini.`); throw e; }
  await catat(env, user.id, 'gambar_baru', `${id}:${nomor}`);
  return ke(`/daarp/proyek/${id}`, 'ok', `Gambar ${nomor} ditambahkan.`);
}

export async function detailGambar(env, user, id, gid, url) {
  const g = await satu(env, 'SELECT g.*, p.kode, p.nama AS proyek FROM gambar g JOIN proyek p ON p.id = g.proyek_id WHERE g.id = ? AND g.proyek_id = ?', gid, id);
  if (!g) return null;
  const rv = await semua(env, 'SELECT r.*, b.nama AS berkas_nama FROM gambar_revisi r LEFT JOIN berkas b ON b.id = r.berkas_id WHERE r.gambar_id = ? ORDER BY r.revisi DESC, r.id DESC', gid);
  const bisa = boleh(user, 'gambar');
  const isi = `<p><a href="/daarp/proyek/${id}">← ${esc(g.kode)} · ${esc(g.proyek)}</a></p><div class="two"><div class="card"><h3>${esc(g.nomor)} · ${esc(g.judul)} ${pill(g.status)}</h3>
    <p class="small">${esc(g.disiplin)} · revisi terakhir <b>Rev.${g.revisi}</b></p>
    ${bisa ? `<form method="post" action="/daarp/proyek/${id}/gambar/${gid}" class="row"><input name="judul" value="${esc(g.judul)}" maxlength="160" style="flex:1"><select name="disiplin" style="width:auto">${opsi(DISIPLIN, g.disiplin)}</select>
      <select name="status" style="width:auto">${opsi(boleh(user, 'setujui') ? ['Draft', 'Review', 'Disetujui'] : ['Draft', 'Review'], g.status)}</select><button class="btn sm sec">Simpan</button></form>` : ''}
    ${g.status === 'Disetujui' ? '' : '<p class="small muted">Hanya gambar berstatus Disetujui (oleh Arsitek / Kepala Studio) yang bisa dikirim dalam serah terima.</p>'}</div>
    ${bisa ? `<div class="card"><h3>Kirim revisi baru (tautan Drive)</h3><form method="post" action="/daarp/proyek/${id}/gambar/${gid}/revisi">
      <div class="f"><label>Tautan Google Drive gambar</label><input name="tautan" type="url" required placeholder="https://drive.google.com/..." maxlength="500"><span class="small muted">Unggah file gambar ke Google Drive, atur akses "Siapa saja yang memiliki link", lalu tempel tautannya di sini.</span></div>
      <div class="f"><label>Keterangan revisi</label><input name="keterangan" maxlength="300"></div><button class="btn sm">Simpan sebagai Rev.${g.revisi + (g.berkas_id || g.tautan ? 1 : 0)}</button></form>
      <p class="small muted">Revisi baru mengembalikan status gambar ke Review.</p></div>` : ''}</div>
    <h3 style="margin-top:16px">Riwayat revisi</h3><table><tr><th>Rev.</th><th>Berkas</th><th>Keterangan</th><th>Oleh</th></tr>${rv.map((r) => `<tr><td>${r.revisi}</td><td class="small">${r.berkas_id ? `<a href="/daarp/berkas/${r.berkas_id}">${esc(r.berkas_nama)}</a>` : ''}${r.tautan ? ` <a href="${esc(r.tautan)}" target="_blank" rel="noopener">tautan ↗</a>` : ''}</td><td class="small">${esc(r.keterangan)}</td><td class="small">${esc(r.oleh)} · ${waktu(r.dibuat)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted small">Belum ada.</td></tr>'}</table>`;
  return halaman(user, `Gambar ${g.nomor}`, isi, url, '/daarp/proyek');
}

export async function simpanGambar(env, user, id, gid, request) {
  const g = await satu(env, 'SELECT * FROM gambar WHERE id = ? AND proyek_id = ?', gid, id);
  if (!g) return null;
  const f = await request.formData();
  let status = ['Draft', 'Review', 'Disetujui'].includes(String(f.get('status'))) ? String(f.get('status')) : g.status;
  if (status === 'Disetujui' && g.status !== 'Disetujui') {
    if (!boleh(user, 'setujui')) return ke(`/daarp/proyek/${id}/gambar/${gid}`, 'err', 'Hanya Arsitek / Kepala Studio yang menyetujui gambar.');
    if (!g.berkas_id && !g.tautan) return ke(`/daarp/proyek/${id}/gambar/${gid}`, 'err', 'Isi tautan Google Drive gambar dulu.');
  }
  await jalan(env, "UPDATE gambar SET judul = ?, disiplin = ?, status = ?, diubah = datetime('now') WHERE id = ?", teks(f, 'judul', 160) || g.judul, DISIPLIN.includes(String(f.get('disiplin'))) ? String(f.get('disiplin')) : g.disiplin, status, gid);
  await catat(env, user.id, 'gambar_ubah', `${gid}:${status}`);
  return ke(`/daarp/proyek/${id}/gambar/${gid}`, 'ok', 'Tersimpan.');
}

const tokenAcak = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function simpanBerkas(env, user, file) {
  if (!env.BERKAS) throw new Error('Penyimpanan berkas (R2) belum dipasang di website Ruaka Studio.');
  if (file.size > MAKS_BERKAS) throw new Error('Berkas lebih dari 50 MB. Pakai tautan (Google Drive) untuk berkas besar.');
  const nama = String(file.name || 'berkas').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(-120);
  const kunci = `gambar/${tanggalWita().slice(0, 7)}/${crypto.randomUUID()}-${nama}`;
  await env.BERKAS.put(kunci, file.stream(), { httpMetadata: { contentType: file.type || 'application/octet-stream' } });
  const r = await jalan(env, 'INSERT INTO berkas (kunci, nama, ukuran, mime, token, diunggah_oleh) VALUES (?,?,?,?,?,?)', kunci, nama, file.size, file.type || 'application/octet-stream', tokenAcak(), user.id);
  return r.meta.last_row_id;
}

export async function unggahRevisi(env, user, id, gid, request) {
  const g = await satu(env, 'SELECT * FROM gambar WHERE id = ? AND proyek_id = ?', gid, id);
  if (!g) return null;
  const f = await request.formData();
  // Gambar disimpan sebagai tautan Google Drive (tidak mengunggah file ke website).
  const tautan = urlAman(f.get('tautan'));
  if (!tautan) return ke(`/daarp/proyek/${id}/gambar/${gid}`, 'err', 'Isi tautan Google Drive gambar (diawali https://).');
  const bid = null;
  const rev = g.berkas_id || g.tautan ? g.revisi + 1 : g.revisi;
  await env.DB.batch([
    env.DB.prepare("UPDATE gambar SET revisi = ?, berkas_id = ?, tautan = ?, status = 'Review', diubah = datetime('now') WHERE id = ?").bind(rev, bid, tautan, gid),
    env.DB.prepare('INSERT INTO gambar_revisi (gambar_id, revisi, berkas_id, tautan, keterangan, oleh) VALUES (?,?,?,?,?,?)').bind(gid, rev, bid, tautan, teks(f, 'keterangan', 300), user.nama)]);
  await catat(env, user.id, 'gambar_revisi', `${gid}:Rev.${rev}`);
  return ke(`/daarp/proyek/${id}/gambar/${gid}`, 'ok', `Rev.${rev} tersimpan, status kembali ke Review.`);
}

async function kirimBerkas(env, b, unduh) {
  if (!env.BERKAS) return new Response('Penyimpanan berkas belum dipasang.', { status: 503 });
  const o = await env.BERKAS.get(b.kunci);
  if (!o) return new Response('Berkas tidak ditemukan.', { status: 404 });
  const nama = encodeURIComponent(b.nama);
  return new Response(o.body, { headers: { 'content-type': b.mime || 'application/octet-stream', 'content-disposition': `${unduh ? 'attachment' : 'inline'}; filename*=UTF-8''${nama}`,
    'cache-control': 'private, max-age=300', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:", 'referrer-policy': 'no-referrer' } });
}
// Unduhan internal (staf DAARP)
export async function berkasInternal(env, user, bid) {
  const b = await satu(env, 'SELECT * FROM berkas WHERE id = ?', bid);
  return b ? kirimBerkas(env, b, false) : null;
}
// Unduhan penerima serah terima: hanya berkas yang pernah dikirim dalam serah terima (bukan Draft).
export async function berkasPublik(env, token) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const b = await satu(env, 'SELECT * FROM berkas WHERE token = ?', token);
  if (!b) return null;
  const dikirim = await satu(env, "SELECT 1 AS ok FROM serah_terima WHERE status != 'Draft' AND items LIKE ?", `%"berkasId":${b.id},%`);
  if (!dikirim) return html('<!doctype html><meta charset="utf-8"><p style="font-family:system-ui;padding:40px">Berkas ini belum diserahterimakan.</p>', 403);
  return kirimBerkas(env, b, true);
}
