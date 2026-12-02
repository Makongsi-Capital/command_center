// Request material ATI → Bangun Nusa (untuk pelatihan, workshop, uji praktik).
// Alur: Draft → Menunggu ACC (Kepala ATI) → Disetujui → Admin ATI teruskan ke Bangun Nusa → status dari Bangun Nusa
//       (nego ⇄ masuk → diterima/sebagian → dikirim → sampai → Diterima oleh ATI → selesai). Harga boleh diisi (HPP yang diminta).
import { esc, pill, ke } from '../lib/html.js';
import { halaman } from './akun.js';
import { boleh } from '../lib/akses.js';
import { teks, tgl, semua, satu, jalan, json } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { panggil, bacaMasuk, jsonRes } from '../lib/antarunit.js';
import { nomorBaru, rupiah, waktu, tanggalWita } from '../lib/util.js';

const BN_KE = { masuk: 'Terkirim ke Bangun Nusa', nego: 'Negosiasi harga', diterima: 'Diterima Bangun Nusa', sebagian: 'Diterima sebagian', ditolak: 'Ditolak Bangun Nusa', selesai: 'Selesai', ada_selisih: 'Ada selisih', dibatalkan: 'Dibatalkan' };
const BISA_UBAH = ['Draft', 'Dikembalikan'];
const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

function riwayat(m, user, aksi, catatan = '') { const r = json(m.riwayat, []); r.push({ at: new Date().toISOString(), oleh: user?.nama || user || '', aksi, catatan }); return JSON.stringify(r.slice(-40)); }
function terapkanBn(m, s) {
  const bn = { nomor: s.nomor || '', status: s.status || '', label: s.label || '', keterangan: s.keterangan || '', nilai_diterima: s.nilai_diterima || 0, items: s.items || [], pengiriman: s.pengiriman || [] };
  let st = BN_KE[bn.status] || m.status;
  if (['diterima', 'sebagian', 'masuk'].includes(bn.status)) {
    if (bn.pengiriman.some((k) => k.status === 'sampai')) st = 'Barang sampai';
    else if (bn.pengiriman.some((k) => k.status === 'dikirim')) st = 'Dalam pengiriman';
  }
  return { bn: JSON.stringify(bn), status: st };
}
function bacaItems(f) {
  const nama = f.getAll('i_nama'), spek = f.getAll('i_spek'), sat = f.getAll('i_satuan'), qty = f.getAll('i_qty'), harga = f.getAll('i_harga');
  const out = [];
  for (let i = 0; i < nama.length && out.length < 80; i++) {
    const n = String(nama[i] || '').trim().slice(0, 160), q = num(qty[i]);
    if (n && q > 0) out.push({ nama: n, spesifikasi: String(spek[i] || '').trim().slice(0, 300), satuan: String(sat[i] || '').trim().slice(0, 30), qty: Math.round(q * 10000) / 10000, harga: Math.max(0, Math.round(num(harga[i]))) });
  }
  return out;
}

export async function daftar(env, user, url) {
  const rows = await semua(env, 'SELECT * FROM material_requests ORDER BY id DESC LIMIT 300');
  const isi = `${boleh(user, 'mrBuat') ? '<p><a class="btn" href="/ati/material/baru">+ Request material</a></p>' : ''}
  <p class="small muted">Material untuk pelatihan, workshop, dan uji praktik dipesan ke Bangun Nusa. Kepala ATI menyetujui, Admin ATI meneruskan.</p>
  <table><tr><th>No.</th><th>Keperluan</th><th>Barang</th><th>Nilai diminta</th><th>Dibutuhkan</th><th>Status</th></tr>${rows.map((m) => { const it = json(m.items, []); return `<tr><td><a href="/ati/material/${m.id}"><b>${esc(m.nomor)}</b></a><div class="small muted">${waktu(m.dibuat, false)}</div></td>
    <td>${esc(m.keperluan)}</td><td class="small">${it.slice(0, 3).map((x) => `${x.qty} ${esc(x.satuan)} ${esc(x.nama)}`).join('<br>')}${it.length > 3 ? `<br>+${it.length - 3} lainnya` : ''}</td>
    <td>${rupiah(it.reduce((s, x) => s + x.qty * x.harga, 0))}</td><td class="small">${esc(m.tgl_butuh || '-')}</td><td>${pill(m.status)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Belum ada request.</td></tr>'}</table>`;
  return halaman(user, 'Request material', isi, url, '/ati/material');
}

export async function form(env, user, id, url) {
  const m = id ? await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id) : null;
  if (id && !m) return null;
  const it = m ? json(m.items, []) : [];
  while (it.length < 5) it.push({ nama: '', spesifikasi: '', satuan: '', qty: '', harga: '' });
  const pel = await semua(env, "SELECT nama AS judul FROM pelatihan WHERE status IN ('RENCANA','BERJALAN') ORDER BY mulai DESC LIMIT 30");
  const isi = `<form method="post" action="/ati/material/${id || 'baru'}" class="card"><div class="two"><div class="f"><label>Keperluan</label><input name="keperluan" list="pel" required maxlength="200" value="${esc(m?.keperluan || '')}" placeholder="mis. Pelatihan plester angkatan 3"><datalist id="pel">${pel.map((p) => `<option value="${esc(p.judul)}">`).join('')}</datalist></div>
    <div class="f"><label>Tanggal dibutuhkan</label><input type="date" name="tgl_butuh" value="${esc(m?.tgl_butuh || '')}"></div></div>
    <div class="two"><div class="f"><label>Alamat kirim</label><input name="alamat" maxlength="300" value="${esc(m?.alamat || '')}"></div><div class="f"><label>Kontak penerima</label><input name="kontak" maxlength="100" value="${esc(m?.kontak || user.nama)}"></div></div>
    <table id="tb"><tr><th>Barang</th><th>Spesifikasi</th><th>Satuan</th><th>Qty</th><th>Harga satuan (HPP diminta, boleh kosong)</th></tr>
    ${it.map((x) => `<tr><td><input name="i_nama" value="${esc(x.nama)}" maxlength="160"></td><td><input name="i_spek" value="${esc(x.spesifikasi)}" maxlength="300"></td><td><input name="i_satuan" value="${esc(x.satuan)}" maxlength="30" style="width:80px"></td><td><input name="i_qty" value="${esc(x.qty)}" inputmode="decimal" style="width:90px"></td><td><input name="i_harga" value="${esc(x.harga)}" inputmode="numeric"></td></tr>`).join('')}</table>
    <button type="button" class="btn sm sec" style="margin:8px 0" onclick="const t=document.getElementById('tb');const r=t.rows[1].cloneNode(true);r.querySelectorAll('input').forEach(x=>x.value='');t.rows[1].parentNode.appendChild(r)">+ Baris</button>
    <div class="f"><label>Catatan</label><textarea name="catatan" maxlength="1000" style="min-height:60px">${esc(m?.catatan || '')}</textarea></div>
    <p class="small muted">Bangun Nusa menerima bila harga & spesifikasi sesuai; bila tidak, Bangun Nusa mengajukan harga lain (negosiasi).</p>
    <div class="row"><button class="btn sec" name="lanjut" value="simpan">Simpan draft</button><button class="btn" name="lanjut" value="ajukan">Simpan & ajukan ke Kepala ATI</button></div></form>`;
  return halaman(user, m ? `Ubah ${m.nomor}` : 'Request material baru', isi, url, '/ati/material');
}

export async function simpan(env, user, id, request) {
  const f = await request.formData();
  const items = bacaItems(f);
  const keperluan = teks(f, 'keperluan', 200);
  if (!keperluan || !items.length) return ke(`/ati/material/${id || 'baru'}`, 'err', 'Isi keperluan dan minimal satu barang dengan jumlah.');
  const ajukan = f.get('lanjut') === 'ajukan';
  const st = ajukan ? 'Menunggu ACC' : 'Draft';
  const vals = [keperluan, teks(f, 'alamat', 300), tgl(f, 'tgl_butuh'), teks(f, 'kontak', 100), teks(f, 'catatan', 1000), JSON.stringify(items)];
  if (id) {
    const m = await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id);
    if (!m) return ke('/ati/material', 'err', 'Request tidak ditemukan.');
    const bnLama = json(m.bn, {});
    if (bnLama.nomor) {
      // Sudah di Bangun Nusa: perubahan ikut dikirim; daftar barang hanya dikirim bila berubah.
      const baru = { ...m, keperluan: vals[0], alamat: vals[1], tgl_butuh: vals[2], kontak: vals[3], catatan: vals[4], items: vals[5] };
      const pl = payloadBn(baru); delete pl.cara_bayar; pl.oleh = user.nama;
      const kunci = (x) => JSON.stringify(json(x, []).map((i) => [i.nama, i.satuan, Number(i.qty), Number(i.harga || 0), i.spesifikasi || '']));
      if (kunci(m.items) === kunci(vals[5])) delete pl.items;
      let t;
      try { t = terapkanBn(m, await panggil(env, 'BN', '/api/unit/order/ubah', pl)); } catch (e) { return ke(`/ati/material/${id}/ubah`, 'err', `Gagal mengubah di Bangun Nusa: ${e.message}`); }
      await jalan(env, "UPDATE material_requests SET keperluan=?, alamat=?, tgl_butuh=?, kontak=?, catatan=?, items=?, status=?, bn=?, riwayat=?, diubah=datetime('now') WHERE id=?", ...vals, t.status, t.bn, riwayat(m, user, 'Diubah (ikut di Bangun Nusa)', pl.items ? 'Daftar barang diganti' : ''), id);
      await catat(env, user.id, 'material_ubah', m.nomor);
      return ke(`/ati/material/${id}`, 'ok', 'Perubahan tersimpan dan dikirim ke Bangun Nusa.');
    }
    const stBaru = BISA_UBAH.includes(m.status) ? st : m.status;
    await jalan(env, "UPDATE material_requests SET keperluan=?, alamat=?, tgl_butuh=?, kontak=?, catatan=?, items=?, status=?, riwayat=?, diubah=datetime('now') WHERE id=?", ...vals, stBaru, riwayat(m, user, ajukan && stBaru === 'Menunggu ACC' ? 'Diajukan' : 'Diubah'), id);
  } else {
    const nomor = await nomorBaru(env, 'MAT-ATI');
    const r = await jalan(env, 'INSERT INTO material_requests (nomor, keperluan, alamat, tgl_butuh, kontak, catatan, items, status, riwayat, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?,?)', nomor, ...vals, st, riwayat({ riwayat: '[]' }, user, ajukan ? 'Dibuat & diajukan' : 'Dibuat'), user.id);
    id = r.meta.last_row_id;
  }
  await catat(env, user.id, 'material_simpan', String(id));
  return ke(`/ati/material/${id}`, 'ok', ajukan ? 'Diajukan ke Kepala ATI.' : 'Draft tersimpan.');
}

export async function detail(env, user, id, url) {
  const m = await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id);
  if (!m) return null;
  const it = json(m.items, []), bn = json(m.bn, {}), rw = json(m.riwayat, []);
  const t = [];
  if (!BISA_UBAH.includes(m.status) && (boleh(user, 'mrBuat') || boleh(user, 'mrTerus'))) t.push(`<a class="btn sm sec" href="/ati/material/${id}/ubah">Ubah</a>`);
  if (boleh(user, 'mrBuat') || boleh(user, 'mrTerus')) t.push(`<form method="post" action="/ati/material/${id}/aksi" style="display:inline" onsubmit="return confirm('Hapus request ini?${bn.nomor ? ' Order yang sama di Bangun Nusa juga ikut dihapus.' : ''}')"><button class="btn sm danger" name="aksi" value="hapus">Hapus</button></form>`);
  if (BISA_UBAH.includes(m.status) && boleh(user, 'mrBuat')) t.push(`<a class="btn sm sec" href="/ati/material/${id}/ubah">Ubah</a>`, `<form method="post" action="/ati/material/${id}/aksi" style="display:inline"><button class="btn sm" name="aksi" value="ajukan">Ajukan ke Kepala ATI</button></form>`);
  if (m.status === 'Menunggu ACC' && user.superAdmin) t.push(`<form method="post" action="/ati/material/${id}/aksi" class="row" style="width:100%"><input name="catatan" placeholder="Catatan / alasan" maxlength="300" style="flex:1"><button class="btn sm" name="aksi" value="acc">ACC</button><button class="btn sm sec" name="aksi" value="kembalikan">Kembalikan</button><button class="btn sm danger" name="aksi" value="tolak">Tolak</button></form>`);
  if (m.status === 'Disetujui' && boleh(user, 'mrTerus')) t.push(`<form method="post" action="/ati/material/${id}/aksi" class="row"><select name="cara_bayar" style="max-width:200px"><option value="per_order">Bayar per order</option><option value="tagihan_bulanan">Tagihan bulanan</option></select><button class="btn sm" name="aksi" value="teruskan">Teruskan ke Bangun Nusa</button></form>`);
  if (bn.status && !['selesai', 'dibatalkan', 'ditolak'].includes(bn.status)) t.push(`<form method="post" action="/ati/material/${id}/aksi" style="display:inline"><button class="btn sm sec" name="aksi" value="segarkan">Perbarui status</button></form>`);
  let nego = '';
  if (bn.status === 'nego' && boleh(user, 'mrTerus')) {
    nego = `<div class="card" style="margin-top:12px"><h3>Penawaran harga Bangun Nusa</h3><form method="post" action="/ati/material/${id}/nego"><table><tr><th>Barang</th><th>Diminta</th><th>Tawaran BN</th><th>Tawar balik</th></tr>
      ${(bn.items || []).map((x) => `<tr><td>${esc(x.nama)} <span class="small muted">${x.qty_diminta} ${esc(x.satuan)}</span></td><td>${rupiah(x.harga_diminta || 0)}</td><td><b>${rupiah(x.harga_tawar ?? x.harga_satuan ?? 0)}</b></td><td><input type="hidden" name="item_id" value="${x.item_id}"><input name="harga" inputmode="numeric" placeholder="kosong = setuju"></td></tr>`).join('')}</table>
      <div class="f"><label>Catatan</label><input name="catatan" maxlength="300"></div><div class="row"><button class="btn sm" name="aksi" value="setuju">Setujui harga Bangun Nusa</button><button class="btn sm sec" name="aksi" value="tawar">Kirim tawaran balik</button><button class="btn sm danger" name="aksi" value="batal">Batalkan order</button></div></form></div>`;
  }
  const kirim = (bn.pengiriman || []).map((k) => `<tr><td><b>${esc(k.surat_jalan)}</b><div class="small muted">${esc(k.pengantar || '')} ${esc(k.kendaraan || '')}</div></td><td>${pill(k.status)}</td><td class="small">${(k.items || []).map((i) => { const b = (bn.items || []).find((x) => x.item_id === i.item_id); return `${i.qty} ${esc(b?.satuan || '')} ${esc(b?.nama || '')}`; }).join('<br>')}</td>
    <td>${k.status === 'sampai' && boleh(user, 'mrTerima') ? `<form method="post" action="/ati/material/${id}/terima" style="margin:0"><input type="hidden" name="surat_jalan" value="${esc(k.surat_jalan)}"><input name="catatan" placeholder="Catatan (opsional)" maxlength="300"><button class="btn sm" style="margin-top:4px">Diterima</button></form>` : ''}</td></tr>`).join('');
  const isi = `<p><a href="/ati/material">← Request material</a></p><div class="two"><div class="card"><h3>${esc(m.nomor)} ${pill(m.status)}</h3><p><b>${esc(m.keperluan)}</b></p>
    <p class="small">Dibutuhkan ${esc(m.tgl_butuh || '-')} · ${esc(m.alamat || '-')} · ${esc(m.kontak || '-')}</p>${m.catatan ? `<p class="small">${esc(m.catatan)}</p>` : ''}${m.alasan ? `<p class="small"><b>Catatan Kepala / BN:</b> ${esc(m.alasan)}</p>` : ''}
    <div class="row">${t.join('')}</div></div>
    <div class="card"><h3>Bangun Nusa</h3>${bn.status ? `<p>${esc(bn.nomor || '')} · ${pill(bn.label || bn.status)}</p>${bn.keterangan ? `<p class="small">${esc(bn.keterangan)}</p>` : ''}${bn.nilai_diterima ? `<p class="small">Nilai disanggupi: <b>${rupiah(bn.nilai_diterima)}</b></p>` : ''}` : '<p class="small muted">Belum diteruskan.</p>'}</div></div>
    <table style="margin-top:12px"><tr><th>Barang</th><th>Spesifikasi</th><th>Qty</th><th>Harga diminta</th>${bn.items?.length ? '<th>Harga BN</th><th>Disanggupi</th><th>Diterima</th>' : ''}</tr>
    ${it.map((x, i) => { const b = bn.items?.[i]; return `<tr><td>${esc(x.nama)}</td><td class="small">${esc(x.spesifikasi)}</td><td>${x.qty} ${esc(x.satuan)}</td><td>${x.harga ? rupiah(x.harga) : '<span class="muted">katalog</span>'}</td>${bn.items?.length ? `<td>${b ? rupiah(b.harga_satuan || 0) : '-'}</td><td>${b?.qty_disanggupi ?? '-'}</td><td>${b?.qty_diterima ?? '-'}</td>` : ''}</tr>`; }).join('')}</table>
    ${nego}${kirim ? `<h3 style="margin-top:16px">Pengiriman</h3><table>${kirim}</table>` : ''}
    <h3 style="margin-top:16px">Riwayat</h3><table>${rw.slice().reverse().map((r) => `<tr><td class="small">${waktu(String(r.at).replace('T', ' ').slice(0, 19))}</td><td>${esc(r.aksi)}</td><td class="small">${esc(r.oleh)}${r.catatan ? ' — ' + esc(r.catatan) : ''}</td></tr>`).join('')}</table>`;
  return halaman(user, `Request material ${m.nomor}`, isi, url, '/ati/material');
}

function payloadBn(m, cara) {
  return { ref: m.nomor, proyek: `ATI — ${m.keperluan}`, alamat_kirim: m.alamat, tgl_dibutuhkan: m.tgl_butuh || '', pemesan: { nama: m.kontak, kontak: m.kontak }, catatan: m.catatan, cara_bayar: cara || 'per_order',
    items: json(m.items, []).map((x) => ({ nama: x.nama, satuan: x.satuan, qty: x.qty, harga: x.harga || 0, spesifikasi: x.spesifikasi })) };
}

export async function aksi(env, user, id, request) {
  const m = await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id);
  if (!m) return null;
  const f = await request.formData();
  const a = String(f.get('aksi') || ''), cat = teks(f, 'catatan', 300);
  const ubah = async (status, extra = {}, label = status) => {
    const set = { status, riwayat: riwayat(m, user, label, cat), ...extra };
    const k = Object.keys(set);
    await jalan(env, `UPDATE material_requests SET ${k.map((x) => x + ' = ?').join(', ')}, diubah = datetime('now') WHERE id = ?`, ...k.map((x) => set[x]), id);
  };
  if (a === 'hapus') {
    if (!(boleh(user, 'mrBuat') || boleh(user, 'mrTerus'))) return ke(`/ati/material/${id}`, 'err', 'Tidak berwenang menghapus.');
    if (json(m.bn, {}).nomor) { try { await panggil(env, 'BN', '/api/unit/order/hapus', { ref: m.nomor }); } catch (e) { return ke(`/ati/material/${id}`, 'err', `Belum terhapus: Bangun Nusa gagal dihubungi (${e.message}). Coba lagi.`); } }
    await jalan(env, 'DELETE FROM material_requests WHERE id = ?', id);
    await catat(env, user.id, 'material_hapus', m.nomor);
    return ke('/ati/material', 'ok', `${m.nomor} dihapus.`);
  }
  try {
    if (a === 'ajukan' && BISA_UBAH.includes(m.status) && boleh(user, 'mrBuat')) await ubah('Menunggu ACC', {}, 'Diajukan');
    else if (['acc', 'kembalikan', 'tolak'].includes(a) && m.status === 'Menunggu ACC' && user.superAdmin) {
      if (a !== 'acc' && !cat) return ke(`/ati/material/${id}`, 'err', 'Tulis alasannya.');
      await ubah({ acc: 'Disetujui', kembalikan: 'Dikembalikan', tolak: 'Ditolak' }[a], { alasan: cat }, { acc: 'ACC Kepala ATI', kembalikan: 'Dikembalikan', tolak: 'Ditolak' }[a]);
    } else if (a === 'teruskan' && m.status === 'Disetujui' && boleh(user, 'mrTerus')) {
      const cara = f.get('cara_bayar') === 'tagihan_bulanan' ? 'tagihan_bulanan' : 'per_order';
      const d = await panggil(env, 'BN', '/api/unit/order', payloadBn(m, cara));
      const t = terapkanBn(m, d);
      await ubah(t.status === m.status ? 'Terkirim ke Bangun Nusa' : t.status, { bn: t.bn, cara_bayar: cara }, `Diteruskan ke Bangun Nusa (${d.nomor || ''})`);
    } else if (a === 'segarkan') {
      const d = await panggil(env, 'BN', '/api/unit/order/status', { ref: m.nomor });
      const t = terapkanBn(m, d);
      await jalan(env, "UPDATE material_requests SET status = ?, bn = ?, diubah = datetime('now') WHERE id = ?", t.status, t.bn, id);
    } else return ke(`/ati/material/${id}`, 'err', 'Aksi tidak sesuai status atau peran.');
  } catch (e) { return ke(`/ati/material/${id}`, 'err', e.message); }
  await catat(env, user.id, 'material_' + a, m.nomor);
  return ke(`/ati/material/${id}`, 'ok', 'Tersimpan.');
}

export async function nego(env, user, id, request) {
  const m = await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id);
  if (!m || !boleh(user, 'mrTerus')) return ke(`/ati/material/${id}`, 'err', 'Tidak berwenang.');
  const f = await request.formData();
  const a = String(f.get('aksi'));
  if (!['setuju', 'tawar', 'batal'].includes(a)) return ke(`/ati/material/${id}`, 'err', 'Aksi tidak dikenal.');
  const ids = f.getAll('item_id'), hs = f.getAll('harga');
  const items = ids.map((x, i) => ({ item_id: Number(x), harga: Math.round(num(hs[i])) })).filter((x) => x.harga > 0);
  if (a === 'tawar' && !items.length) return ke(`/ati/material/${id}`, 'err', 'Isi harga tawaran balik minimal satu barang.');
  try {
    const d = await panggil(env, 'BN', '/api/unit/order/nego', { ref: m.nomor, aksi: a, catatan: teks(f, 'catatan', 300), oleh: user.nama, ...(a === 'tawar' ? { items } : {}) });
    const t = terapkanBn(m, d);
    await jalan(env, "UPDATE material_requests SET status = ?, bn = ?, riwayat = ?, diubah = datetime('now') WHERE id = ?", t.status, t.bn, riwayat(m, user, { setuju: 'Setuju harga BN', tawar: 'Tawar balik', batal: 'Batal order' }[a], teks(f, 'catatan', 300)), id);
  } catch (e) { return ke(`/ati/material/${id}`, 'err', e.message); }
  await catat(env, user.id, 'material_nego_' + a, m.nomor);
  return ke(`/ati/material/${id}`, 'ok', 'Jawaban dikirim ke Bangun Nusa.');
}

export async function terima(env, user, id, request) {
  const m = await satu(env, 'SELECT * FROM material_requests WHERE id = ?', id);
  if (!m || !boleh(user, 'mrTerima')) return ke(`/ati/material/${id}`, 'err', 'Tidak berwenang.');
  const f = await request.formData();
  const sj = teks(f, 'surat_jalan', 60);
  try {
    const d = await panggil(env, 'BN', '/api/unit/order/terima', { ref: m.nomor, surat_jalan: sj, penerima: user.nama, catatan: teks(f, 'catatan', 300) });
    const t = terapkanBn(m, d);
    await jalan(env, "UPDATE material_requests SET status = ?, bn = ?, riwayat = ?, diubah = datetime('now') WHERE id = ?", t.status, t.bn, riwayat(m, user, `Diterima (${sj})`, teks(f, 'catatan', 300)), id);
  } catch (e) { return ke(`/ati/material/${id}`, 'err', e.message); }
  await catat(env, user.id, 'material_terima', `${m.nomor} ${sj}`);
  return ke(`/ati/material/${id}`, 'ok', `Surat jalan ${sj} dikonfirmasi diterima.`);
}

// Callback dari Bangun Nusa
export async function bnStatus(env, request) {
  const r = await bacaMasuk(env, request, 'BN');
  if (!r.ok) return r.res;
  const s = r.body;
  if (!s?.ref) return jsonRes({ ok: false, message: 'Isi tidak valid.' }, 400);
  const m = await satu(env, 'SELECT * FROM material_requests WHERE nomor = ?', String(s.ref));
  if (!m) return jsonRes({ ok: true, ignored: true });
  const t = terapkanBn(m, s);
  await jalan(env, "UPDATE material_requests SET status = ?, bn = ?, riwayat = ?, diubah = datetime('now') WHERE id = ?", t.status, t.bn, s.pesan ? riwayat(m, 'Bangun Nusa', s.pesan) : m.riwayat, m.id);
  return jsonRes({ ok: true });
}

export const _uji = { terapkanBn, tanggalWita };
