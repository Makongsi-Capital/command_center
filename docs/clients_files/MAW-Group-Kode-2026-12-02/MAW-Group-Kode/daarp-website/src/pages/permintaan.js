// Permintaan gambar dari unit (Natara lewat KENDALI, TAJAMA) → DAARP menerima & menjadikannya proyek → serah terima.
import { esc, pill, ke } from '../lib/html.js';
import { kartuTagihkan, cekHapusTransaksi } from '../lib/tagihan-unit.js';
import { K as KEU } from '../lib/tagihan-konfig.js';
import { halaman } from './akun.js';
import { boleh, JENIS_GAMBAR, label } from '../lib/akses.js';
import { teks, semua, satu, jalan, urlAman, statusPermintaan, kabarUnit, progres } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { jsonRes } from '../lib/antarunit.js';
import { nomorBaru, waktu } from '../lib/util.js';
import { buatProyek } from './proyek.js';

const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const tglStr = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
const AKTIF = ['Masuk', 'Diproses', 'Dikirim', 'Revisi diminta'];

// ---------- API dari unit: POST /api/unit/gambar[/status|/tanggapan|/batal] ----------
export async function api(env, unit, sub, b) {
  const ref = str(b.ref, 60);
  if (!ref) return jsonRes({ ok: false, message: 'ref wajib.' }, 400);
  let p = await satu(env, 'SELECT * FROM permintaan WHERE unit_kode = ? AND ref = ?', unit, ref);
  if (!sub) {
    if (p) return jsonRes({ ok: true, ...(await statusPermintaan(env, p)) });
    const judul = str(b.judul, 160);
    if (!judul) return jsonRes({ ok: false, message: 'Judul permintaan gambar wajib.' }, 400);
    const nomor = await nomorBaru(env, 'PGM-RS');
    await jalan(env, `INSERT INTO permintaan (nomor, unit_kode, ref, judul, proyek, lokasi, jenis, uraian, tautan_ref, tgl_butuh, pemohon, kontak) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      nomor, unit, ref, judul, str(b.proyek, 160), str(b.lokasi, 200), str(b.jenis, 60), str(b.uraian, 3000), urlAman(b.tautan), tglStr(b.tgl_butuh), str(b.pemohon, 100), str(b.kontak, 60));
    p = await satu(env, 'SELECT * FROM permintaan WHERE unit_kode = ? AND ref = ?', unit, ref);
    await catat(env, null, 'permintaan_masuk', `${nomor} dari ${unit} (${ref})`);
    return jsonRes({ ok: true, ...(await statusPermintaan(env, p)) });
  }
  if (!p && sub === 'hapus') return jsonRes({ ok: true, dihapus: true, ref }); // sudah tidak ada (idempoten)
  if (!p) return jsonRes({ ok: false, message: 'Permintaan tidak ditemukan di Ruaka Studio.' }, 404);
  if (sub === 'status') return jsonRes({ ok: true, ...(await statusPermintaan(env, p)) });
  if (sub === 'batal') {
    if (['Selesai', 'Ditolak', 'Dibatalkan'].includes(p.status)) return jsonRes({ ok: true, ...(await statusPermintaan(env, p)) });
    if (p.status === 'Dikirim' || p.status === 'Revisi diminta') return jsonRes({ ok: false, message: 'Gambar sudah dikirim Ruaka Studio. Tanggapi serah terimanya (Diterima / Minta revisi).' }, 409);
    await jalan(env, "UPDATE permintaan SET status = 'Dibatalkan', keterangan = ?, diubah = datetime('now') WHERE id = ?", str(b.alasan, 500), p.id);
    await catat(env, null, 'permintaan_batal', `${p.nomor} oleh ${unit}`);
    return jsonRes({ ok: true, ...(await statusPermintaan(env, await satu(env, 'SELECT * FROM permintaan WHERE id = ?', p.id))) });
  }
  // Unit pembuat mengubah isi permintaan (kapan saja). Hanya kolom yang dikirim yang diubah.
  if (sub === 'ubah') {
    const kol = { judul: ['judul', 160], proyek: ['proyek', 160], lokasi: ['lokasi', 200], jenis: ['jenis', 60], uraian: ['uraian', 3000], pemohon: ['pemohon', 100], kontak: ['kontak', 60] };
    const set = [], arg = [];
    for (const [k, [c, n]] of Object.entries(kol)) if (b[k] !== undefined) { set.push(`${c} = ?`); arg.push(str(b[k], n)); }
    if (b.tautan !== undefined) { set.push('tautan_ref = ?'); arg.push(urlAman(b.tautan)); }
    if (b.tgl_butuh !== undefined) { set.push('tgl_butuh = ?'); arg.push(tglStr(b.tgl_butuh)); }
    if (b.judul !== undefined && !str(b.judul, 160)) return jsonRes({ ok: false, message: 'Judul permintaan gambar wajib.' }, 400);
    if (set.length) await jalan(env, `UPDATE permintaan SET ${set.join(', ')}, diubah = datetime('now') WHERE id = ?`, ...arg, p.id);
    await catat(env, null, 'permintaan_diubah', `${p.nomor} oleh ${unit}`);
    return jsonRes({ ok: true, ...(await statusPermintaan(env, await satu(env, 'SELECT * FROM permintaan WHERE id = ?', p.id))) });
  }
  // Unit pembuat menghapus permintaan (kapan saja). Serah terima untuk permintaan ini ikut dihapus; proyek desain DAARP tetap ada.
  if (sub === 'hapus') {
    const cek = await cekHapusTransaksi(env, KEU, unit, ref);
    if (cek.blok) return jsonRes({ ok: false, message: cek.pesan }, 409);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM serah_terima WHERE permintaan_id = ?').bind(p.id),
      env.DB.prepare('DELETE FROM permintaan WHERE id = ?').bind(p.id),
      env.DB.prepare('DELETE FROM outbox WHERE terkirim IS NULL AND tujuan = ? AND body LIKE ?').bind(unit, `%"ref":${JSON.stringify(ref)}%`),
    ]);
    await catat(env, null, 'permintaan_dihapus', `${p.nomor} (${p.judul}) dihapus oleh ${unit}`);
    return jsonRes({ ok: true, dihapus: true, ref });
  }
  if (sub === 'tanggapan') {
    const st = await satu(env, 'SELECT * FROM serah_terima WHERE permintaan_id = ? AND nomor = ?', p.id, str(b.serahTerima, 60));
    if (!st) return jsonRes({ ok: false, message: 'Serah terima tidak ditemukan.' }, 404);
    if (st.status !== 'Dikirim') return jsonRes({ ok: true, ...(await statusPermintaan(env, p)) }); // sudah ditanggapi (idempoten)
    const hasil = b.hasil === 'diterima' ? 'Diterima' : b.hasil === 'revisi' ? 'Revisi diminta' : null;
    if (!hasil) return jsonRes({ ok: false, message: 'hasil harus diterima atau revisi.' }, 400);
    const catatan = str(b.catatan, 1000);
    if (hasil === 'Revisi diminta' && !catatan) return jsonRes({ ok: false, message: 'Tulis bagian yang perlu direvisi.' }, 400);
    const masihTerbuka = (await satu(env, "SELECT COUNT(*) AS n FROM serah_terima WHERE permintaan_id = ? AND status = 'Dikirim' AND id != ?", p.id, st.id)).n;
    const stP = hasil === 'Revisi diminta' ? 'Revisi diminta' : masihTerbuka ? 'Dikirim' : 'Selesai';
    await env.DB.batch([
      env.DB.prepare("UPDATE serah_terima SET status = ?, tanggapan = ?, ditanggapi_oleh = ?, ditanggapi = datetime('now') WHERE id = ?").bind(hasil, catatan, str(b.oleh, 100), st.id),
      env.DB.prepare("UPDATE permintaan SET status = ?, keterangan = ?, diubah = datetime('now') WHERE id = ?").bind(stP, hasil === 'Revisi diminta' ? `Revisi diminta: ${catatan}` : p.keterangan, p.id)]);
    await catat(env, null, 'serah_terima_' + (hasil === 'Diterima' ? 'diterima' : 'revisi'), `${st.nomor} oleh ${unit}${b.oleh ? ' (' + str(b.oleh, 100) + ')' : ''}`);
    return jsonRes({ ok: true, ...(await statusPermintaan(env, await satu(env, 'SELECT * FROM permintaan WHERE id = ?', p.id))) });
  }
  return jsonRes({ ok: false, message: 'Tidak dikenal.' }, 404);
}

// ---------- Halaman ----------
export async function daftar(env, user, url) {
  const f = url.searchParams.get('status') || 'aktif';
  const rows = await semua(env, `SELECT p.*, r.kode AS kode_proyek FROM permintaan p LEFT JOIN proyek r ON r.id = p.proyek_id
    ${f === 'aktif' ? `WHERE p.status IN (${AKTIF.map(() => '?').join(',')})` : f === 'semua' ? '' : 'WHERE p.status = ?'} ORDER BY p.id DESC LIMIT 300`, ...(f === 'aktif' ? AKTIF : f === 'semua' ? [] : [f]));
  const isi = `<form class="row" style="margin-bottom:12px"><select name="status" style="max-width:220px" onchange="this.form.submit()">${[['aktif', 'Masih berjalan'], ['semua', 'Semua'], ...['Masuk', 'Diproses', 'Dikirim', 'Revisi diminta', 'Selesai', 'Ditolak', 'Dibatalkan'].map((s) => [s, s])].map(([v, l]) => `<option value="${v}" ${v === f ? 'selected' : ''}>${l}</option>`).join('')}</select></form>
  <p class="small muted">Permintaan gambar dibuat di KENDALI (Natara) atau website TAJAMA lalu masuk ke sini otomatis.</p>
  <table><tr><th>No.</th><th>Dari</th><th>Permintaan</th><th>Dibutuhkan</th><th>Proyek Ruaka</th><th>Status</th></tr>${rows.map((p) => `<tr><td><a href="/daarp/permintaan/${p.id}"><b>${esc(p.nomor)}</b></a><div class="small muted">${waktu(p.dibuat, false)}</div></td>
    <td class="small">${esc(label[p.unit_kode] || p.unit_kode)}<div class="muted">${esc(p.pemohon)}</div></td><td>${esc(p.judul)}<div class="small muted">${esc(p.jenis)}${p.proyek ? ' · ' + esc(p.proyek) : ''}</div></td>
    <td class="small">${esc(p.tgl_butuh || '-')}</td><td class="small">${p.proyek_id ? `<a href="/daarp/proyek/${p.proyek_id}">${esc(p.kode_proyek)}</a>` : '-'}</td><td>${pill(p.status)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Tidak ada permintaan.</td></tr>'}</table>`;
  return halaman(user, 'Permintaan gambar', isi, url, '/daarp/permintaan');
}

export async function detail(env, user, id, url) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p) return null;
  const pr = p.proyek_id ? await satu(env, 'SELECT * FROM proyek WHERE id = ?', p.proyek_id) : null;
  const pg = pr ? await progres(env, pr.id) : null;
  const st = await semua(env, 'SELECT * FROM serah_terima WHERE permintaan_id = ? ORDER BY id DESC', id);
  const bisa = boleh(user, 'permintaan');
  const proyekAktif = bisa && p.status === 'Masuk' ? await semua(env, "SELECT id, kode, nama FROM proyek WHERE status IN ('Aktif','Ditunda') ORDER BY id DESC LIMIT 100") : [];
  const staf = bisa && p.status === 'Masuk' ? await semua(env, "SELECT id, nama FROM users WHERE status = 'aktif' AND role IN ('Kepala Studio','Arsitek') ORDER BY nama") : [];
  const isi = `<p><a href="/daarp/permintaan">← Permintaan gambar</a></p><div class="two"><div class="card"><h3>${esc(p.nomor)} ${pill(p.status)}</h3>
    <p><b>${esc(p.judul)}</b></p><p class="small">${esc(p.jenis || '-')} · dibutuhkan ${esc(p.tgl_butuh || '-')}</p>
    <p class="small">Dari <b>${esc(label[p.unit_kode] || p.unit_kode)}</b> · ${esc(p.pemohon || '-')} ${p.kontak ? '· ' + esc(p.kontak) : ''}</p>
    <p class="small">Proyek konstruksi: ${esc(p.proyek || '-')}${p.lokasi ? ' · ' + esc(p.lokasi) : ''}</p>${p.uraian ? `<p class="small">${esc(p.uraian).replace(/\n/g, '<br>')}</p>` : ''}
    ${p.tautan_ref ? `<p class="small"><a href="${esc(p.tautan_ref)}" target="_blank" rel="noopener">Berkas referensi dari pemohon ↗</a></p>` : ''}${p.keterangan ? `<p class="small"><b>Keterangan:</b> ${esc(p.keterangan)}</p>` : ''}</div>
    <div class="card">${pr ? `<h3>Proyek desain</h3><p><a href="/daarp/proyek/${pr.id}"><b>${esc(pr.kode)}</b> · ${esc(pr.nama)}</a> ${pill(pr.status)}</p><p class="small">Progres ${pg.persen}% · tahap ${esc(pg.tahap)}</p>
      ${boleh(user, 'kirim') && ['Diproses', 'Revisi diminta', 'Dikirim'].includes(p.status) ? `<a class="btn sm" href="/daarp/serah-terima/baru?proyek=${pr.id}&permintaan=${id}">Kirim serah terima gambar</a>` : ''}` :
      bisa && p.status === 'Masuk' ? `<h3>Terima permintaan</h3><form method="post" action="/daarp/permintaan/${id}/terima">
        <div class="f"><label>Jadikan proyek</label><select name="proyek_id"><option value="baru">+ Proyek baru: ${esc(p.judul)}</option>${proyekAktif.map((x) => `<option value="${x.id}">${esc(x.kode)} · ${esc(x.nama)}</option>`).join('')}</select></div>
        <div class="two"><div class="f"><label>PIC arsitek</label><select name="pic_id"><option value="">—</option>${staf.map((s) => `<option value="${s.id}" ${s.id === user.id ? 'selected' : ''}>${esc(s.nama)}</option>`).join('')}</select></div>
        <div class="f"><label>Target selesai</label><input type="date" name="target" value="${esc(p.tgl_butuh || '')}"></div></div><button class="btn sm">Terima & proses</button></form>
        <form method="post" action="/daarp/permintaan/${id}/tolak" style="margin-top:14px"><input name="alasan" placeholder="Alasan penolakan" required maxlength="300"><button class="btn sm danger" style="margin-top:6px">Tolak</button></form>` : '<p class="small muted">Belum ada proyek.</p>'}
    ${st.length ? `<h3 style="margin-top:16px">Serah terima</h3><table>${st.map((s) => `<tr><td><a href="/daarp/serah-terima/${s.id}">${esc(s.nomor)}</a><div class="small muted">${waktu(s.dikirim || s.dibuat)}</div></td><td>${pill(s.status)}${s.tanggapan ? `<div class="small">${esc(s.tanggapan)}</div>` : ''}</td></tr>`).join('')}</table>` : ''}</div></div>`;
  const tg = p.status === 'Ditolak' ? '' : await kartuTagihkan(env, user, KEU, { unit: p.unit_kode, ref_jenis: 'gambar', ref: p.ref, ref_lokal: p.nomor, judul: `Jasa gambar ${p.judul}`.slice(0, 200), nominal: pr?.nilai_kontrak || 0, kembali: `/daarp/permintaan/${id}` });
  return halaman(user, `Permintaan ${p.nomor}`, isi + tg, url, '/daarp/permintaan');
}

export async function terima(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p || p.status !== 'Masuk') return ke(`/daarp/permintaan/${id}`, 'err', 'Permintaan tidak dalam status Masuk.');
  const f = await request.formData();
  let proyekId = Number(f.get('proyek_id')) || null;
  const target = tglStr(f.get('target'));
  if (proyekId) {
    if (!(await satu(env, 'SELECT id FROM proyek WHERE id = ?', proyekId))) return ke(`/daarp/permintaan/${id}`, 'err', 'Proyek tidak ditemukan.');
  } else {
    const r = await buatProyek(env, user, { nama: p.judul, klien: label[p.unit_kode] || p.unit_kode, sumber: p.unit_kode, lokasi: p.lokasi,
      lingkup: [p.jenis, p.proyek ? `Proyek: ${p.proyek}` : '', p.uraian].filter(Boolean).join('\n'), pic_id: Number(f.get('pic_id')) || null, target });
    proyekId = r.id;
  }
  await jalan(env, "UPDATE permintaan SET status = 'Diproses', proyek_id = ?, diubah = datetime('now') WHERE id = ?", proyekId, id);
  await catat(env, user.id, 'permintaan_terima', p.nomor);
  await kabarUnit(env, { ...p, status: 'Diproses', proyek_id: proyekId }, 'diproses', 'Permintaan gambar diterima dan sedang dikerjakan Ruaka Studio');
  return ke(`/daarp/permintaan/${id}`, 'ok', 'Permintaan diterima dan dikabarkan ke pemohon.');
}

export async function tolak(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p || p.status !== 'Masuk') return ke(`/daarp/permintaan/${id}`, 'err', 'Permintaan tidak dalam status Masuk.');
  const alasan = teks(await request.formData(), 'alasan', 300);
  if (!alasan) return ke(`/daarp/permintaan/${id}`, 'err', 'Tulis alasan penolakan.');
  await jalan(env, "UPDATE permintaan SET status = 'Ditolak', keterangan = ?, diubah = datetime('now') WHERE id = ?", alasan, id);
  await catat(env, user.id, 'permintaan_tolak', p.nomor);
  await kabarUnit(env, { ...p, status: 'Ditolak', keterangan: alasan }, 'ditolak', `Permintaan gambar ditolak Ruaka Studio: ${alasan}`);
  return ke(`/daarp/permintaan/${id}`, 'ok', 'Permintaan ditolak dan dikabarkan ke pemohon.');
}

export const _jenis = JENIS_GAMBAR;
