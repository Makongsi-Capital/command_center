// Permintaan tukang dari unit (Natara lewat KENDALI) → ATI memilih & menugaskan tukang → kabar ke KENDALI.
// KENDALI menerima daftar tukang (profil + tarif) sehingga Site Manager dapat memakainya di laporan harian.
import { esc, pill, ke } from '../lib/html.js';
import { kartuTagihkan, cekHapusTransaksi } from '../lib/tagihan-unit.js';
import { K as KEU } from '../lib/tagihan-konfig.js';
import { halaman } from './akun.js';
import { boleh, LEVELS, urutLevel } from '../lib/akses.js';
import { teks, semua, satu, jalan, json, profilTukang } from '../lib/data.js';
import { catat } from '../lib/auth.js';
import { jsonRes, kabari } from '../lib/antarunit.js';
import { nomorBaru, waktu } from '../lib/util.js';

const AKTIF = ['Masuk', 'Diproses', 'Terpenuhi sebagian', 'Terpenuhi'];
const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);

function normalKebutuhan(list) {
  return (Array.isArray(list) ? list : []).slice(0, 30).map((k) => ({ skill: str(k.skill, 60), jenis: str(k.jenis, 30), level_min: LEVELS.includes(k.level_min) ? k.level_min : 'Pemula', jumlah: Math.max(1, Math.min(200, Math.round(Number(k.jumlah) || 1))) })).filter((k) => k.skill || k.jenis);
}
async function statusPayload(env, p, extra = {}) {
  const tg = await semua(env, "SELECT g.*, t.id AS tid FROM penugasan g JOIN tukang t ON t.id = g.tukang_id WHERE g.permintaan_id = ? AND g.status != 'Ditarik' ORDER BY g.id", p.id);
  const tukang = [];
  for (const g of tg) { const pr = await profilTukang(env, g.tid); if (pr) tukang.push({ ...pr, skillTugas: g.skill, statusTugas: g.status }); }
  const butuh = json(p.kebutuhan, []).reduce((s, k) => s + k.jumlah, 0);
  return { v: 1, ref: p.ref, nomor: p.nomor, status: p.status, keterangan: p.keterangan, dibutuhkan: butuh, ditugaskan: tukang.filter((t) => t.statusTugas === 'Ditugaskan').length, tukang, ...extra };
}
const kabarNatara = async (env, p, jenis, pesan) => { if (p.unit_kode === 'NK') await kabari(env, 'NK', '/api/ati/status', await statusPayload(env, p, { jenis, pesan })); };

// ---------- API dari KENDALI ----------
export async function api(env, sub, b) {
  const ref = str(b.ref, 60);
  if (!ref) return jsonRes({ ok: false, message: 'ref wajib.' }, 400);
  let p = await satu(env, "SELECT * FROM permintaan WHERE unit_kode = 'NK' AND ref = ?", ref);
  if (!sub) {
    if (p) return jsonRes({ ok: true, ...(await statusPayload(env, p)) });
    const keb = normalKebutuhan(b.kebutuhan);
    if (!keb.length) return jsonRes({ ok: false, message: 'Isi kebutuhan tukang (keahlian & jumlah).' }, 400);
    const nomor = await nomorBaru(env, 'PTK-ATI');
    await jalan(env, `INSERT INTO permintaan (nomor, unit_kode, ref, proyek, lokasi, paket, kebutuhan, mulai, selesai, pemohon, kontak, catatan) VALUES (?, 'NK', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      nomor, ref, str(b.proyek, 150), str(b.lokasi, 200), str(b.paket, 200), JSON.stringify(keb), str(b.mulai, 10) || null, str(b.selesai, 10) || null, str(b.pemohon, 100), str(b.kontak, 60), str(b.catatan, 1000));
    p = await satu(env, "SELECT * FROM permintaan WHERE unit_kode = 'NK' AND ref = ?", ref);
    await catat(env, null, 'permintaan_masuk', `${nomor} dari Natara (${ref})`);
    return jsonRes({ ok: true, ...(await statusPayload(env, p)) });
  }
  if (!p && sub === 'hapus') return jsonRes({ ok: true, dihapus: true, ref }); // sudah tidak ada (idempoten)
  if (!p) return jsonRes({ ok: false, message: 'Permintaan tidak ditemukan di ATI.' }, 404);
  if (sub === 'status') return jsonRes({ ok: true, ...(await statusPayload(env, p)) });
  // Natara mengubah isi permintaan (kapan saja). Hanya kolom yang dikirim yang diubah.
  if (sub === 'ubah') {
    const kol = { proyek: 150, lokasi: 200, paket: 200, pemohon: 100, kontak: 60, catatan: 1000 };
    const set = [], arg = [];
    for (const [k, n] of Object.entries(kol)) if (b[k] !== undefined) { set.push(`${k} = ?`); arg.push(str(b[k], n)); }
    for (const k of ['mulai', 'selesai']) if (b[k] !== undefined) { set.push(`${k} = ?`); arg.push(str(b[k], 10) || null); }
    if (b.kebutuhan !== undefined) {
      const keb = normalKebutuhan(b.kebutuhan);
      if (!keb.length) return jsonRes({ ok: false, message: 'Isi kebutuhan tukang (keahlian & jumlah).' }, 400);
      set.push('kebutuhan = ?'); arg.push(JSON.stringify(keb));
      if (['Terpenuhi', 'Terpenuhi sebagian'].includes(p.status)) {
        const butuh = keb.reduce((s, k) => s + k.jumlah, 0);
        const ada = (await satu(env, "SELECT COUNT(*) AS n FROM penugasan WHERE permintaan_id = ? AND status = 'Ditugaskan'", p.id)).n;
        set.push('status = ?'); arg.push(ada >= butuh ? 'Terpenuhi' : 'Terpenuhi sebagian');
      }
    }
    if (set.length) await jalan(env, `UPDATE permintaan SET ${set.join(', ')}, diubah = datetime('now') WHERE id = ?`, ...arg, p.id);
    await catat(env, null, 'permintaan_diubah', `${p.nomor} oleh Natara`);
    return jsonRes({ ok: true, ...(await statusPayload(env, await satu(env, 'SELECT * FROM permintaan WHERE id = ?', p.id))) });
  }
  // Natara menghapus permintaan (kapan saja). Penugasan dilepas sehingga tukang kembali tersedia.
  if (sub === 'hapus') {
    const cek = await cekHapusTransaksi(env, KEU, p.unit_kode || 'NK', ref);
    if (cek.blok) return jsonRes({ ok: false, message: cek.pesan }, 409);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM penugasan WHERE permintaan_id = ?').bind(p.id),
      env.DB.prepare('DELETE FROM permintaan WHERE id = ?').bind(p.id),
      env.DB.prepare("DELETE FROM outbox WHERE terkirim IS NULL AND tujuan = 'NK' AND body LIKE ?").bind(`%"ref":${JSON.stringify(ref)}%`),
    ]);
    await catat(env, null, 'permintaan_dihapus', `${p.nomor} (${p.proyek}) dihapus oleh Natara`);
    return jsonRes({ ok: true, dihapus: true, ref });
  }
  if (sub === 'selesai' || sub === 'batal') {
    if (['Selesai', 'Ditolak', 'Dibatalkan'].includes(p.status)) return jsonRes({ ok: true, ...(await statusPayload(env, p)) });
    const st = sub === 'selesai' ? 'Selesai' : 'Dibatalkan';
    await env.DB.batch([
      env.DB.prepare("UPDATE permintaan SET status = ?, keterangan = ?, diubah = datetime('now') WHERE id = ?").bind(st, str(b.catatan || b.alasan, 500), p.id),
      env.DB.prepare(`UPDATE penugasan SET status = ?, diubah = datetime('now') WHERE permintaan_id = ? AND status = 'Ditugaskan'`).bind(sub === 'selesai' ? 'Selesai' : 'Ditarik', p.id),
    ]);
    await catat(env, null, 'permintaan_' + sub, `${p.nomor} oleh Natara${b.catatan || b.alasan ? ': ' + str(b.catatan || b.alasan, 200) : ''}`);
    p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', p.id);
    return jsonRes({ ok: true, ...(await statusPayload(env, p)) });
  }
  return jsonRes({ ok: false, message: 'Tidak dikenal.' }, 404);
}

// ---------- Halaman ----------
export async function daftar(env, user, url) {
  const f = url.searchParams.get('status') || 'aktif';
  const rows = await semua(env, `SELECT p.*, (SELECT COUNT(*) FROM penugasan g WHERE g.permintaan_id = p.id AND g.status = 'Ditugaskan') AS ditugaskan FROM permintaan p
    ${f === 'aktif' ? `WHERE p.status IN (${AKTIF.map(() => '?').join(',')})` : f === 'semua' ? '' : 'WHERE p.status = ?'} ORDER BY p.id DESC LIMIT 300`, ...(f === 'aktif' ? AKTIF : f === 'semua' ? [] : [f]));
  const isi = `<form class="row" style="margin-bottom:12px"><select name="status" style="max-width:220px" onchange="this.form.submit()">${[['aktif', 'Masih berjalan'], ['semua', 'Semua'], ...['Masuk', 'Diproses', 'Terpenuhi sebagian', 'Terpenuhi', 'Selesai', 'Ditolak', 'Dibatalkan'].map((s) => [s, s])].map(([v, l]) => `<option value="${v}" ${v === f ? 'selected' : ''}>${l}</option>`).join('')}</select></form>
  <p class="small muted">Permintaan tukang dibuat Site Manager Natara di KENDALI (menu Permintaan Tukang) lalu masuk ke sini otomatis.</p>
  <table><tr><th>No.</th><th>Proyek / pekerjaan</th><th>Kebutuhan</th><th>Periode</th><th>Ditugaskan</th><th>Status</th></tr>${rows.map((p) => { const k = json(p.kebutuhan, []); const n = k.reduce((s, x) => s + x.jumlah, 0); return `<tr><td><a href="/ati/permintaan/${p.id}"><b>${esc(p.nomor)}</b></a><div class="small muted">${esc(p.unit_kode === 'NK' ? 'Natara' : p.unit_kode)} · ${waktu(p.dibuat, false)}</div></td>
    <td>${esc(p.proyek)}<div class="small muted">${esc(p.paket)}${p.lokasi ? ' · ' + esc(p.lokasi) : ''}</div></td><td class="small">${k.map((x) => `${x.jumlah} × ${esc(x.skill || x.jenis)} <span class="muted">(min. ${esc(x.level_min)})</span>`).join('<br>')}</td>
    <td class="small">${esc(p.mulai || '-')} – ${esc(p.selesai || '-')}</td><td><b>${p.ditugaskan}</b>/${n}</td><td>${pill(p.status)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Tidak ada permintaan.</td></tr>'}</table>`;
  return halaman(user, 'Permintaan tukang', isi, url, '/ati/permintaan');
}

export async function detail(env, user, id, url) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p) return null;
  const keb = json(p.kebutuhan, []);
  const tg = await semua(env, 'SELECT g.*, t.nama, t.ati_id, t.level, t.no_hp, t.tarif_harian FROM penugasan g JOIN tukang t ON t.id = g.tukang_id WHERE g.permintaan_id = ? ORDER BY g.status, t.nama', id);
  const aktif = AKTIF.includes(p.status);
  const bisa = boleh(user, 'salurkan') && aktif;
  let kandidat = '';
  if (bisa) {
    const sibuk = new Set((await semua(env, "SELECT DISTINCT tukang_id FROM penugasan WHERE status = 'Ditugaskan'")).map((x) => x.tukang_id));
    const blok = [];
    for (const [i, k] of keb.entries()) {
      const terisi = tg.filter((g) => g.status === 'Ditugaskan' && g.skill === (k.skill || k.jenis)).length;
      const rows = await semua(env, `SELECT t.id, t.nama, t.ati_id, t.level, t.jenis_tenaga, t.domisili, t.tarif_harian, ${k.skill ? '(SELECT nilai FROM tukang_skill s WHERE s.tukang_id = t.id AND s.skill = ?)' : 'NULL'} AS nilai
        FROM tukang t WHERE t.status = 'AKTIF' AND t.ketersediaan != 'TIDAK TERSEDIA' ${k.jenis ? 'AND t.jenis_tenaga = ?' : ''} ${k.skill ? 'AND EXISTS (SELECT 1 FROM tukang_skill s WHERE s.tukang_id = t.id AND s.skill = ?)' : ''} ORDER BY nilai DESC, t.nama LIMIT 60`,
      ...(k.skill ? [k.skill] : []), ...(k.jenis ? [k.jenis] : []), ...(k.skill ? [k.skill] : []));
      const cocok = rows.filter((t) => !sibuk.has(t.id) && urutLevel(t.level) >= urutLevel(k.level_min));
      blok.push(`<div class="card" style="margin-top:12px"><h3>${k.jumlah} × ${esc(k.skill || k.jenis)} <span class="small muted">level min. ${esc(k.level_min)}${k.jenis ? ' · ' + esc(k.jenis) : ''}</span></h3><p class="small">Terisi <b>${terisi}</b>/${k.jumlah}</p>
        ${cocok.length ? `<form method="post" action="/ati/permintaan/${id}/tugaskan"><input type="hidden" name="skill" value="${esc(k.skill || k.jenis)}"><table><tr><th></th><th>Tukang</th><th>Level</th><th>Nilai</th><th>Domisili</th><th>Tarif</th></tr>
        ${cocok.map((t) => `<tr><td><input type="checkbox" name="tukang" value="${t.id}" style="width:auto"></td><td><a href="/ati/tukang/${t.id}">${esc(t.nama)}</a><div class="small muted">${esc(t.ati_id)} · ${esc(t.jenis_tenaga)}</div></td><td>${pill(t.level)}</td><td><b>${t.nilai ?? '-'}</b></td><td class="small">${esc(t.domisili || '-')}</td><td class="small">${t.tarif_harian || '-'}</td></tr>`).join('')}</table>
        <button class="btn sm" style="margin-top:8px">Tugaskan yang dipilih</button></form>` : '<p class="small muted">Tidak ada tukang tersedia yang cocok (keahlian, level, belum ditugaskan).</p>'}</div>`);
    }
    kandidat = blok.join('');
  }
  const isi = `<p><a href="/ati/permintaan">← Permintaan</a></p><div class="two"><div class="card"><h3>${esc(p.nomor)} ${pill(p.status)}</h3>
    <p><b>${esc(p.proyek)}</b>${p.paket ? ' · ' + esc(p.paket) : ''}</p><p class="small">${esc(p.lokasi || '-')} · ${esc(p.mulai || '-')} s.d. ${esc(p.selesai || '-')}</p>
    <p class="small">Pemohon: ${esc(p.pemohon || '-')} ${p.kontak ? '· ' + esc(p.kontak) : ''} · dari ${p.unit_kode === 'NK' ? 'Natara (KENDALI)' : esc(p.unit_kode)}</p>${p.catatan ? `<p class="small">${esc(p.catatan)}</p>` : ''}${p.keterangan ? `<p class="small"><b>Keterangan:</b> ${esc(p.keterangan)}</p>` : ''}
    ${boleh(user, 'salurkan') && p.status === 'Masuk' ? `<form method="post" action="/ati/permintaan/${id}/aksi" class="row"><button class="btn sm" name="aksi" value="proses">Proses</button></form>` : ''}
    ${boleh(user, 'salurkan') && ['Masuk', 'Diproses'].includes(p.status) && !tg.some((g) => g.status === 'Ditugaskan') ? `<form method="post" action="/ati/permintaan/${id}/aksi" style="margin-top:8px"><input name="alasan" placeholder="Alasan penolakan" required maxlength="300"><button class="btn sm danger" name="aksi" value="tolak" style="margin-top:6px">Tolak permintaan</button></form>` : ''}</div>
    <div class="card"><h3>Tukang ditugaskan</h3>${tg.length ? `<table>${tg.map((g) => `<tr${g.status === 'Ditarik' ? ' class="muted"' : ''}><td><a href="/ati/tukang/${g.tukang_id}">${esc(g.nama)}</a><div class="small muted">${esc(g.ati_id)} · ${esc(g.skill)} · ${esc(g.no_hp || '')}</div></td><td>${pill(g.level)}</td><td>${pill(g.status)}</td>
      <td>${bisa && g.status === 'Ditugaskan' ? `<form method="post" action="/ati/permintaan/${id}/tarik" style="margin:0"><input type="hidden" name="penugasan" value="${g.id}"><button class="btn sm sec">Tarik</button></form>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted small">Belum ada.</p>'}
    <p class="small muted">Setiap penugasan langsung dikabarkan ke KENDALI; tukang otomatis muncul di laporan harian proyek tersebut.</p></div></div>${kandidat}`;
  const tag = ['Ditolak', 'Dibatalkan'].includes(p.status) ? '' : await kartuTagihkan(env, user, KEU, { unit: p.unit_kode || 'NK', ref_jenis: 'tukang', ref: p.ref, ref_lokal: p.nomor, judul: `Jasa tukang ${p.paket || p.proyek}`.slice(0, 200), nominal: 0, kembali: `/ati/permintaan/${id}` });
  return halaman(user, `Permintaan ${p.nomor}`, isi + tag, url, '/ati/permintaan');
}

async function hitungStatus(env, p) {
  const keb = json(p.kebutuhan, []);
  const butuh = keb.reduce((s, k) => s + k.jumlah, 0);
  const n = (await satu(env, "SELECT COUNT(*) AS n FROM penugasan WHERE permintaan_id = ? AND status = 'Ditugaskan'", p.id)).n;
  return n === 0 ? 'Diproses' : n >= butuh ? 'Terpenuhi' : 'Terpenuhi sebagian';
}

export async function aksi(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p) return null;
  const f = await request.formData();
  const a = String(f.get('aksi') || '');
  if (a === 'proses' && p.status === 'Masuk') {
    await jalan(env, "UPDATE permintaan SET status = 'Diproses', diubah = datetime('now') WHERE id = ?", id);
    await kabarNatara(env, { ...p, status: 'Diproses' }, 'diproses', 'Permintaan tukang sedang diproses ATI');
  } else if (a === 'tolak' && ['Masuk', 'Diproses'].includes(p.status)) {
    const alasan = teks(f, 'alasan', 300);
    if (!alasan) return ke(`/ati/permintaan/${id}`, 'err', 'Tulis alasan penolakan.');
    await jalan(env, "UPDATE permintaan SET status = 'Ditolak', keterangan = ?, diubah = datetime('now') WHERE id = ?", alasan, id);
    await kabarNatara(env, { ...p, status: 'Ditolak', keterangan: alasan }, 'ditolak', `Permintaan ditolak ATI: ${alasan}`);
  } else return ke(`/ati/permintaan/${id}`, 'err', 'Aksi tidak sesuai status.');
  await catat(env, user.id, 'permintaan_' + a, p.nomor);
  return ke(`/ati/permintaan/${id}`, 'ok', 'Tersimpan.');
}

export async function tugaskan(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p || !AKTIF.includes(p.status)) return ke(`/ati/permintaan/${id}`, 'err', 'Permintaan tidak aktif.');
  const f = await request.formData();
  const skill = teks(f, 'skill', 60);
  const ids = [...new Set(f.getAll('tukang').map(Number).filter(Boolean))];
  if (!ids.length) return ke(`/ati/permintaan/${id}`, 'err', 'Pilih minimal satu tukang.');
  const sibuk = new Set((await semua(env, "SELECT DISTINCT tukang_id FROM penugasan WHERE status = 'Ditugaskan'")).map((x) => x.tukang_id));
  const ok = ids.filter((x) => !sibuk.has(x));
  if (!ok.length) return ke(`/ati/permintaan/${id}`, 'err', 'Tukang terpilih sudah ditugaskan di tempat lain.');
  await env.DB.batch(ok.map((tid) => env.DB.prepare('INSERT INTO penugasan (permintaan_id, tukang_id, skill) VALUES (?, ?, ?)').bind(id, tid, skill)));
  const st = await hitungStatus(env, p);
  await jalan(env, "UPDATE permintaan SET status = ?, diubah = datetime('now') WHERE id = ?", st, id);
  await kabarNatara(env, { ...p, status: st }, 'penugasan', `${ok.length} tukang ${skill} ditugaskan ATI`);
  await catat(env, user.id, 'tugaskan', `${p.nomor}: ${ok.join(',')}`);
  return ke(`/ati/permintaan/${id}`, 'ok', `${ok.length} tukang ditugaskan dan dikabarkan ke KENDALI.${ok.length < ids.length ? ' Sebagian dilewati karena sudah ditugaskan di tempat lain.' : ''}`);
}

export async function tarik(env, user, id, request) {
  const p = await satu(env, 'SELECT * FROM permintaan WHERE id = ?', id);
  if (!p || !AKTIF.includes(p.status)) return ke(`/ati/permintaan/${id}`, 'err', 'Permintaan tidak aktif.');
  const gid = Number((await request.formData()).get('penugasan'));
  await jalan(env, "UPDATE penugasan SET status = 'Ditarik', diubah = datetime('now') WHERE id = ? AND permintaan_id = ? AND status = 'Ditugaskan'", gid, id);
  const st = await hitungStatus(env, p);
  await jalan(env, "UPDATE permintaan SET status = ?, diubah = datetime('now') WHERE id = ?", st, id);
  await kabarNatara(env, { ...p, status: st }, 'penugasan', 'Penugasan tukang diubah ATI');
  await catat(env, user.id, 'tarik', `${p.nomor}: ${gid}`);
  return ke(`/ati/permintaan/${id}`, 'ok', 'Tukang ditarik dari penugasan.');
}
