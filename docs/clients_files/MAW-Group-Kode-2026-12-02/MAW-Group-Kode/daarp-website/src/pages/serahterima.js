// Serah terima gambar: paket gambar yang Disetujui dikirim ke unit pemohon (KENDALI / TAJAMA) atau dicatat untuk klien lain.
import { esc, pill, ke } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh, label } from '../lib/akses.js';
import { teks, semua, satu, jalan, json, urlBerkas, kabarUnit } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { nomorBaru, waktu } from '../lib/util.js';

export async function daftar(env, user, url) {
  const rows = await semua(env, 'SELECT s.*, p.kode, p.nama AS proyek, m.nomor AS nomor_permintaan FROM serah_terima s JOIN proyek p ON p.id = s.proyek_id LEFT JOIN permintaan m ON m.id = s.permintaan_id ORDER BY s.id DESC LIMIT 300');
  const isi = `<p class="small muted">Kirim serah terima dari halaman proyek atau permintaan gambar. Penerima di KENDALI / TAJAMA menekan Diterima atau Minta revisi.</p>
  <table><tr><th>No.</th><th>Proyek</th><th>Kepada</th><th>Gambar</th><th>Dikirim</th><th>Status</th></tr>${rows.map((s) => `<tr><td><a href="/daarp/serah-terima/${s.id}"><b>${esc(s.nomor)}</b></a></td>
    <td class="small"><a href="/daarp/proyek/${s.proyek_id}">${esc(s.kode)}</a> · ${esc(s.proyek)}</td><td class="small">${esc(label[s.unit_kode] || s.unit_kode)}${s.nomor_permintaan ? `<div class="muted">${esc(s.nomor_permintaan)}</div>` : ''}${s.penerima ? `<div class="muted">${esc(s.penerima)}</div>` : ''}</td>
    <td>${json(s.items, []).length}</td><td class="small">${waktu(s.dikirim || s.dibuat)}</td><td>${pill(s.status)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada serah terima.</td></tr>'}</table>`;
  return halaman(user, 'Serah terima gambar', isi, url, '/daarp/serah-terima');
}

export async function form(env, user, url) {
  const pid = Number(url.searchParams.get('proyek'));
  const p = pid ? await satu(env, 'SELECT * FROM proyek WHERE id = ?', pid) : null;
  if (!p) return ke('/daarp/proyek', 'err', 'Pilih proyek dulu, lalu klik "Kirim serah terima gambar".');
  const minta = await semua(env, "SELECT * FROM permintaan WHERE proyek_id = ? AND status IN ('Diproses','Dikirim','Revisi diminta') ORDER BY id DESC", pid);
  const pilihMinta = Number(url.searchParams.get('permintaan')) || minta[0]?.id || 0;
  const gb = await semua(env, 'SELECT g.*, b.nama AS berkas_nama FROM gambar g LEFT JOIN berkas b ON b.id = g.berkas_id WHERE g.proyek_id = ? ORDER BY g.disiplin, g.nomor', pid);
  const siap = gb.filter((g) => g.status === 'Disetujui' && (g.berkas_id || g.tautan));
  const isi = `<p><a href="/daarp/proyek/${pid}">← ${esc(p.kode)} · ${esc(p.nama)}</a></p><form method="post" action="/daarp/serah-terima/baru" class="card">
    <input type="hidden" name="proyek_id" value="${pid}">
    <div class="f"><label>Kepada</label><select name="tujuan">${minta.map((m) => `<option value="p${m.id}" ${m.id === pilihMinta ? 'selected' : ''}>${esc(label[m.unit_kode] || m.unit_kode)} — ${esc(m.nomor)} · ${esc(m.judul)}</option>`).join('')}
      <option value="LAIN" ${minta.length ? '' : 'selected'}>Klien lain (dicatat saja, tidak dikirim ke website unit)</option></select></div>
    <div class="f"><label>Nama penerima (untuk klien lain)</label><input name="penerima" maxlength="120"></div>
    <table><tr><th></th><th>No. gambar</th><th>Judul</th><th>Rev.</th><th>Berkas</th></tr>${siap.map((g) => `<tr><td><input type="checkbox" name="gambar" value="${g.id}" checked style="width:auto"></td><td><b>${esc(g.nomor)}</b></td><td class="small">${esc(g.judul)} <span class="muted">${esc(g.disiplin)}</span></td><td>${g.revisi}</td><td class="small">${esc(g.berkas_nama || '')}${g.tautan ? ' tautan' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada gambar berstatus Disetujui dengan berkas/tautan.</td></tr>'}</table>
    ${gb.length > siap.length ? `<p class="small muted">${gb.length - siap.length} gambar belum bisa dikirim (belum Disetujui atau belum ada berkas).</p>` : ''}
    <div class="f" style="margin-top:12px"><label>Catatan untuk penerima</label><textarea name="catatan" maxlength="1000" style="min-height:70px"></textarea></div>
    ${siap.length ? '<button class="btn">Kirim serah terima</button>' : ''}</form>`;
  return halaman(user, 'Kirim serah terima', isi, url, '/daarp/serah-terima');
}

export async function kirim(env, user, request) {
  const f = await request.formData();
  const pid = Number(f.get('proyek_id'));
  const p = await satu(env, 'SELECT * FROM proyek WHERE id = ?', pid);
  if (!p) return ke('/daarp/proyek', 'err', 'Proyek tidak ditemukan.');
  const ids = [...new Set(f.getAll('gambar').map(Number).filter(Boolean))];
  const gb = ids.length ? await semua(env, `SELECT g.*, b.token, b.nama AS berkas_nama FROM gambar g LEFT JOIN berkas b ON b.id = g.berkas_id WHERE g.proyek_id = ? AND g.id IN (${ids.map(() => '?').join(',')}) AND g.status = 'Disetujui' ORDER BY g.disiplin, g.nomor`, pid, ...ids) : [];
  if (!gb.length) return ke(`/daarp/serah-terima/baru?proyek=${pid}`, 'err', 'Pilih minimal satu gambar yang sudah Disetujui.');
  const tujuan = String(f.get('tujuan') || 'LAIN');
  let m = null;
  if (tujuan.startsWith('p')) {
    m = await satu(env, "SELECT * FROM permintaan WHERE id = ? AND proyek_id = ? AND status IN ('Diproses','Dikirim','Revisi diminta')", Number(tujuan.slice(1)), pid);
    if (!m) return ke(`/daarp/serah-terima/baru?proyek=${pid}`, 'err', 'Permintaan tujuan tidak aktif.');
  }
  // Urutan kunci penting: berkasId diikuti koma (dipakai pemeriksaan unduhan publik).
  const items = gb.map((g) => ({ gambarId: g.id, nomor: g.nomor, judul: g.judul, disiplin: g.disiplin, revisi: g.revisi, berkasId: g.berkas_id || null, url: g.berkas_id ? urlBerkas(env, { token: g.token, nama: g.berkas_nama }) : g.tautan }));
  const nomor = await nomorBaru(env, 'ST-RS');
  await jalan(env, "INSERT INTO serah_terima (nomor, proyek_id, permintaan_id, unit_kode, penerima, catatan, items, status, dikirim, dibuat_oleh) VALUES (?,?,?,?,?,?,?,'Dikirim',datetime('now'),?)",
    nomor, pid, m?.id || null, m ? m.unit_kode : 'LAIN', m ? m.pemohon : teks(f, 'penerima', 120), teks(f, 'catatan', 1000), JSON.stringify(items), user.id);
  await catat(env, user.id, 'serah_terima_kirim', `${nomor}: ${items.length} gambar`);
  if (m) {
    await jalan(env, "UPDATE permintaan SET status = 'Dikirim', diubah = datetime('now') WHERE id = ?", m.id);
    await kabarUnit(env, { ...m, status: 'Dikirim' }, 'serah_terima', `Ruaka Studio mengirim ${items.length} gambar (${nomor}). Periksa lalu tekan Diterima atau Minta revisi.`);
  }
  const st = await satu(env, 'SELECT id FROM serah_terima WHERE nomor = ?', nomor);
  return ke(`/daarp/serah-terima/${st.id}`, 'ok', m ? `${nomor} terkirim ke ${label[m.unit_kode]}.` : `${nomor} tercatat.`);
}

export async function detail(env, user, id, url) {
  const s = await satu(env, 'SELECT s.*, p.kode, p.nama AS proyek, m.nomor AS nomor_permintaan, u.nama AS pengirim FROM serah_terima s JOIN proyek p ON p.id = s.proyek_id LEFT JOIN permintaan m ON m.id = s.permintaan_id LEFT JOIN users u ON u.id = s.dibuat_oleh WHERE s.id = ?', id);
  if (!s) return null;
  const items = json(s.items, []);
  const isi = `<p><a href="/daarp/serah-terima">← Serah terima</a></p><div class="card"><h3>${esc(s.nomor)} ${pill(s.status)}</h3>
    <p class="small">Proyek <a href="/daarp/proyek/${s.proyek_id}">${esc(s.kode)}</a> · ${esc(s.proyek)}</p>
    <p class="small">Kepada <b>${esc(label[s.unit_kode] || 'Klien lain')}</b>${s.nomor_permintaan ? ` · <a href="/daarp/permintaan/${s.permintaan_id}">${esc(s.nomor_permintaan)}</a>` : ''}${s.penerima ? ' · ' + esc(s.penerima) : ''} · dikirim ${waktu(s.dikirim || s.dibuat)} oleh ${esc(s.pengirim || '-')}</p>
    ${s.catatan ? `<p class="small">${esc(s.catatan)}</p>` : ''}${s.ditanggapi ? `<p class="small"><b>Tanggapan ${esc(s.ditanggapi_oleh)}</b> (${waktu(s.ditanggapi)}): ${esc(s.tanggapan || '-')}</p>` : ''}</div>
    <table style="margin-top:12px"><tr><th>No. gambar</th><th>Judul</th><th>Disiplin</th><th>Rev.</th><th>Berkas</th></tr>${items.map((i) => `<tr><td><b>${esc(i.nomor)}</b></td><td class="small">${esc(i.judul)}</td><td class="small">${esc(i.disiplin)}</td><td>${i.revisi}</td>
      <td class="small">${i.berkasId ? `<a href="/daarp/berkas/${i.berkasId}">unduh</a>` : i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">tautan ↗</a>` : ''}</td></tr>`).join('')}</table>
    ${boleh(user, 'kirim') && s.status === 'Revisi diminta' ? `<p style="margin-top:12px"><a class="btn sm" href="/daarp/serah-terima/baru?proyek=${s.proyek_id}${s.permintaan_id ? '&permintaan=' + s.permintaan_id : ''}">Kirim revisi</a></p>` : ''}
    ${boleh(user, 'kirim') ? `<div class="two" style="margin-top:16px"><form method="post" action="/daarp/serah-terima/${s.id}/ubah" class="card"><h3>Ubah keterangan</h3>
      ${s.permintaan_id ? '' : `<div class="f"><label>Penerima</label><input name="penerima" maxlength="120" value="${esc(s.penerima)}"></div>`}
      <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="1000" style="min-height:70px">${esc(s.catatan)}</textarea></div><button class="btn sm">Simpan</button>
      <p class="mini muted" style="margin-top:8px">Untuk mengganti daftar gambar, hapus serah terima ini lalu kirim ulang.</p></form>
      <form method="post" action="/daarp/serah-terima/${s.id}/hapus" class="card" onsubmit="return confirm('Hapus serah terima ${esc(s.nomor)}? ${s.permintaan_id ? 'Unit penerima juga akan kehilangan serah terima ini.' : ''}')"><h3>Hapus serah terima</h3>
      <p class="small muted">${s.permintaan_id ? `Serah terima ikut terhapus di ${esc(label[s.unit_kode] || s.unit_kode)} dan status permintaannya disesuaikan.` : 'Catatan serah terima ini akan dihapus.'}</p><button class="btn sm danger">Hapus</button></form></div>` : ''}`;
  return halaman(user, `Serah terima ${s.nomor}`, isi, url, '/daarp/serah-terima');
}

// Status permintaan setelah daftar serah terimanya berubah.
async function hitungUlangPermintaan(env, pid) {
  const m = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', pid);
  if (!m || ['Ditolak', 'Dibatalkan'].includes(m.status)) return null;
  const st = await semua(env, "SELECT status FROM serah_terima WHERE permintaan_id = ? AND status != 'Draft' ORDER BY id", pid);
  const baru = st.some((x) => x.status === 'Dikirim') ? 'Dikirim' : st.length && st[st.length - 1].status === 'Revisi diminta' ? 'Revisi diminta' : st.length && st.every((x) => x.status === 'Diterima') ? 'Selesai' : m.proyek_id ? 'Diproses' : 'Masuk';
  await jalan(env, "UPDATE permintaan SET status = ?, diubah = datetime('now') WHERE id = ?", baru, pid);
  return { ...m, status: baru };
}

export async function ubah(env, user, id, request) {
  const s = await satu(env, 'SELECT * FROM serah_terima WHERE id = ?', id);
  if (!s) return null;
  const f = await request.formData();
  await jalan(env, 'UPDATE serah_terima SET catatan = ?, penerima = ? WHERE id = ?', teks(f, 'catatan', 1000), s.permintaan_id ? s.penerima : teks(f, 'penerima', 120), id);
  await catat(env, user.id, 'serah_terima_ubah', s.nomor);
  if (s.permintaan_id) { const m = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', s.permintaan_id); if (m) await kabarUnit(env, m, 'serah_terima_diubah', `Keterangan serah terima ${s.nomor} diubah DAARP.`); }
  return ke(`/daarp/serah-terima/${id}`, 'ok', 'Serah terima diperbarui.');
}

export async function hapus(env, user, id) {
  const s = await satu(env, 'SELECT * FROM serah_terima WHERE id = ?', id);
  if (!s) return null;
  await jalan(env, 'DELETE FROM serah_terima WHERE id = ?', id);
  await catat(env, user.id, 'serah_terima_hapus', `${s.nomor} (proyek ${s.proyek_id})`);
  if (s.permintaan_id) { const m = await hitungUlangPermintaan(env, s.permintaan_id); if (m) await kabarUnit(env, m, 'serah_terima_dihapus', `Ruaka Studio menghapus serah terima ${s.nomor}.`); }
  return ke('/daarp/serah-terima', 'ok', `Serah terima ${s.nomor} dihapus.`);
}
