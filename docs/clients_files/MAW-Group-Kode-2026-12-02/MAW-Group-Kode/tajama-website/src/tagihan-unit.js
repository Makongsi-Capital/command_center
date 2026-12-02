import { htmlCetakTagihan } from './cetak-tagihan.js';
// TAJAMA — tagihan antar unit MAW Group.
//  • TAJAMA menagih Natara (KENDALI) dari halaman pekerjaan Natara: tombol "Tagihkan ke Natara".
//  • TAJAMA ditagih Bangun Nusa (material) dan DAARP (gambar): Finance membayar di menu Keuangan dengan bukti transfer.
// Pembayaran langsung tercatat di jurnal keuangan kedua unit (TAJAMA: finance_entries + lampiran bukti).
// Protokol sama dengan unit lain: POST {unit}/api/tagihan-unit, header x-maw-unit / x-maw-ts / x-maw-sig
// = hex HMAC-SHA256(kunci pasangan, `${ts}.${body}`); aksi baru | batal | tolak | bayar.

const enc = new TextEncoder();
async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const safeEq = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (t) => { const s = atob(String(t || '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const MAKS = 1_200_000;
const TIPE = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/i;

const MITRA = {
  NK: { nama: 'Natara (KENDALI)', url: (env) => env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev', kunci: (env) => env.KUNCI_NK },
  BN: { nama: 'Bangun Nusa', url: (env) => env.BANGUN_NUSA_URL || 'https://bangun-nusa.natarakonstruksi.workers.dev', kunci: (env) => env.BANGUN_NUSA_KEY },
  DAARP: { nama: 'Ruaka Studio', url: (env) => env.DAARP_URL || 'https://daarp.natarakonstruksi.workers.dev', kunci: (env) => env.DAARP_KEY },
};
export const TU_VIEW = ['super_admin', 'head_bu', 'finance', 'manajemen'];
export const TU_EDIT = ['super_admin', 'finance'];

export function makeTagihanUnit({ one, all, run, json, bad, forbid, notFound, num, str: str0, audit, saveFile, body, today }) {
  const str = (v, n) => str0(v, n) ?? '';
  const jerr = (s, m) => json({ ok: false, message: m }, s);

  async function panggil(env, unit, payload) {
    const m = MITRA[unit]; const secret = m && String(m.kunci(env) || '');
    if (!secret) throw new Error(`TAJAMA belum tersambung ke ${m?.nama || unit}.`);
    const raw = JSON.stringify(payload), ts = String(Math.floor(Date.now() / 1000));
    let r;
    try { r = await fetch(String(m.url(env)).replace(/\/+$/, '') + '/api/tagihan-unit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'TJM', 'x-maw-ts': ts, 'x-maw-sig': await hmacHex(secret, `${ts}.${raw}`) }, body: raw, signal: AbortSignal.timeout(20000) }); }
    catch (e) { throw new Error(`${m.nama} tidak dapat dihubungi: ${e?.message || e}`); }
    let d = {}; try { d = await r.json(); } catch { /* kosong */ }
    if (!r.ok || d.ok === false) throw new Error(d.message || `${m.nama} menjawab HTTP ${r.status}`);
    return d;
  }
  async function kirim(env, unit, payload) {
    try { await panggil(env, unit, payload); return { ok: true }; }
    catch (e) { await run(env, `INSERT INTO tu_outbox(tujuan, body, galat) VALUES(?,?,?)`, unit, JSON.stringify(payload), String(e.message || e).slice(0, 300)); return { ok: false, pesan: String(e.message || e) }; }
  }
  async function prosesOutbox(env) {
    let rows = []; try { rows = await all(env, `SELECT * FROM tu_outbox WHERE terkirim IS NULL AND percobaan < 30 ORDER BY id LIMIT 10`); } catch { return; }
    for (const o of rows) {
      try { await panggil(env, o.tujuan, JSON.parse(o.body)); await run(env, `UPDATE tu_outbox SET terkirim=datetime('now'), body='{}' WHERE id=?`, o.id); }
      catch (e) { await run(env, `UPDATE tu_outbox SET percobaan=percobaan+1, galat=? WHERE id=?`, String(e.message || e).slice(0, 300), o.id); }
    }
  }
  // job TAJAMA yang terkait transaksi (untuk jurnal per pekerjaan)
  async function jobDariRef(env, unit, refJenis, ref) {
    ref = String(ref || ''); if (!ref) return null;
    if (unit === 'NK') return (await one(env, `SELECT job_id FROM unit_jobs WHERE ref=?`, ref))?.job_id || null;
    if (refJenis === 'gambar') return (await one(env, `SELECT job_id FROM drawing_requests WHERE number=?`, ref))?.job_id || null;
    return (await one(env, `SELECT job_id FROM material_requests WHERE number=?`, ref))?.job_id || null;
  }
  async function statusLunas(env, jobId) {
    if (!jobId) return;
    const j = await one(env, `SELECT * FROM jobs WHERE id=?`, jobId); if (!j) return;
    const rec = (await one(env, `SELECT COALESCE(SUM(amount),0) s FROM finance_entries WHERE job_id=? AND kind='kas_masuk'`, jobId)).s;
    if (rec >= num(j.contract_value) - 1 && num(j.contract_value) > 0 && j.status === 'Ditagih') await run(env, `UPDATE jobs SET status='Lunas', updated_at=datetime('now') WHERE id=?`, jobId);
    if (rec < num(j.contract_value) - 1 && j.status === 'Lunas') await run(env, `UPDATE jobs SET status='Ditagih', updated_at=datetime('now') WHERE id=?`, jobId);
  }
  async function simpanBukti(env, nama, tipe, data, entryId, userId) {
    const file = new File([data], str(nama, 120) || 'bukti-transfer', { type: TIPE.test(tipe || '') ? tipe : 'application/pdf' });
    return saveFile(env, file, 'finance', entryId, 'Bukti transfer antar unit', userId);
  }

  // ---------------- API masuk (bertanda tangan) ----------------
  async function catatLog(env, user, aksi, t, nominal, ket = '') {
    try { await run(env, 'INSERT INTO tu_log (aksi, nomor, mitra, nominal, oleh, ket) VALUES (?,?,?,?,?,?)', aksi, String(t.nomor || ''), String(t.unit || ''), Math.round(Number(nominal ?? t.nominal) || 0), String(user?.name || user?.nama || user?.username || 'Sistem').slice(0, 100), String(ket || '').slice(0, 300)); } catch {}
  }
  let dicekSiap = false;
  async function pastikanDicek(env) {
    if (dicekSiap) return; dicekSiap = true;
    try { await env.DB.prepare(`ALTER TABLE tu_tagihan ADD COLUMN dicek INTEGER NOT NULL DEFAULT 1`).run(); } catch {}
  }
  const hariWita = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  async function perlu(env) {
    await pastikanDicek(env);
    try {
      const h = hariWita();
      const r = await one(env, `SELECT COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') THEN 1 END),0) bayar,
        COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') AND jatuh_tempo!='' AND jatuh_tempo<? THEN 1 END),0) telat,
        COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' AND dicek=0 THEN 1 END),0) cek,
        COALESCE(SUM(CASE WHEN arah='keluar' AND status IN ('Ditagihkan','Bukti ditolak') AND jatuh_tempo!='' AND jatuh_tempo<? THEN 1 END),0) piutangTelat FROM tu_tagihan`, h, h);
      return { ...r, total: r.bayar + r.cek };
    } catch { return { bayar: 0, telat: 0, cek: 0, piutangTelat: 0, total: 0 }; }
  }
  // Natara menghapus SPK: tolak bila tagihan pekerjaan ini sudah dibayar; yang belum dibayar dibatalkan.
  async function cekHapusJob(env, jobId) {
    if (!jobId) return { blok: false };
    let rows = [];
    try { rows = await all(env, `SELECT * FROM tu_tagihan WHERE arah='keluar' AND job_id=? AND status!='Dibatalkan'`, jobId); } catch { return { blok: false }; }
    const lunas = rows.filter((t) => t.status === 'Dibayar');
    if (lunas.length) return { blok: true, pesan: `Sudah ada pembayaran (${lunas.map((t) => t.nomor).join(', ')}). Minta TAJAMA menolak bukti/membatalkan tagihannya dulu.` };
    for (const t of rows) {
      await run(env, `UPDATE tu_tagihan SET status='Dibatalkan', alasan_tolak='Transaksi dihapus pemesan', diubah=datetime('now') WHERE id=?`, t.id);
      await catatLog(env, { name: 'Natara (hapus SPK)' }, 'Membatalkan', t, t.nominal, 'Transaksi dihapus pemesan');
      await kirim(env, t.unit, { aksi: 'batal', nomor: t.nomor, alasan: 'Transaksi dihapus' });
    }
    return { blok: false, dibatalkan: rows.length };
  }

  async function terima(req, env) {
    await pastikanDicek(env);
    const h = (n) => req.headers.get(`x-maw-${n}`) ?? req.headers.get(`x-bn-${n}`) ?? '';
    const unit = String(h('unit')).toUpperCase(), m = MITRA[unit], secret = m ? String(m.kunci(env) || '') : '';
    if (!secret) return jerr(401, 'Unit belum tersambung ke TAJAMA.');
    const ts = Number(h('ts') || 0), raw = await req.text();
    if (raw.length > 2_500_000) return jerr(413, 'Terlalu besar.');
    if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300 || !safeEq(await hmacHex(secret, `${ts}.${raw}`), h('sig'))) return jerr(401, 'Tanda tangan tidak sah.');
    let b; try { b = JSON.parse(raw || '{}'); } catch { return jerr(400, 'Isi bukan JSON.'); }
    const nomor = str(b.nomor, 60); if (!nomor) return jerr(400, 'Nomor tagihan kosong.');
    if (b.aksi === 'baru') {
      const nominal = Math.round(num(b.nominal)); if (nominal <= 0) return jerr(400, 'Nominal tidak valid.');
      const ada = await one(env, `SELECT * FROM tu_tagihan WHERE arah='masuk' AND unit=? AND nomor=?`, unit, nomor);
      if (ada && ada.status === 'Dibayar') return json({ ok: true, status: 'Dibayar' });
      const jobId = await jobDariRef(env, unit, str(b.ref_jenis, 30), b.ref);
      await run(env, `INSERT INTO tu_tagihan (arah, nomor, unit, ref_jenis, ref, job_id, judul, nominal, keterangan, jatuh_tempo, rekening, status) VALUES ('masuk',?,?,?,?,?,?,?,?,?,?,'Ditagihkan')
        ON CONFLICT(arah, unit, nomor) DO UPDATE SET ref_jenis=excluded.ref_jenis, ref=excluded.ref, job_id=excluded.job_id, judul=excluded.judul, nominal=excluded.nominal, keterangan=excluded.keterangan, jatuh_tempo=excluded.jatuh_tempo, rekening=excluded.rekening, status='Ditagihkan', diubah=datetime('now')`,
        nomor, unit, str(b.ref_jenis, 30), str(b.ref, 80), jobId, str(b.judul, 200), nominal, str(b.keterangan, 1000), str(b.jatuh_tempo, 10), str(b.rekening, 300));
      return json({ ok: true, status: 'Ditagihkan' });
    }
    if (b.aksi === 'batal' || b.aksi === 'tolak') {
      const t = await one(env, `SELECT * FROM tu_tagihan WHERE arah='masuk' AND unit=? AND nomor=?`, unit, nomor);
      if (!t) return json({ ok: true, ignored: true });
      if (t.kas_id) await run(env, `DELETE FROM finance_entries WHERE id=?`, t.kas_id);
      const st = b.aksi === 'batal' ? 'Dibatalkan' : 'Bukti ditolak';
      await run(env, `UPDATE tu_tagihan SET status=?, alasan_tolak=?, kas_id=NULL, diubah=datetime('now') WHERE id=?`, st, str(b.alasan, 500), t.id);
      await audit(env, null, b.aksi === 'batal' ? 'tagihan_unit_batal' : 'tagihan_unit_tolak', 'finance', t.id, `${t.nomor} dari ${m.nama}: ${st}`);
      return json({ ok: true, status: st });
    }
    if (b.aksi === 'bayar') {
      const t = await one(env, `SELECT * FROM tu_tagihan WHERE arah='keluar' AND unit=? AND nomor=?`, unit, nomor);
      if (!t) return jerr(404, `Tagihan ${nomor} tidak ditemukan di TAJAMA.`);
      if (t.status === 'Dibatalkan') return jerr(409, 'Tagihan sudah dibatalkan.');
      if (t.status === 'Dibayar') return json({ ok: true, status: 'Dibayar' });
      const nominal = Math.round(num(b.nominal)) || t.nominal, tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(b.tanggal || '')) ? b.tanggal : today();
      const r = await run(env, `INSERT INTO finance_entries(kind,job_id,number,category,amount,entry_date,status,note) VALUES('kas_masuk',?,?,?,?,?,?,?)`,
        t.job_id, t.nomor, 'Antar unit', nominal, tanggal, 'Diterima', `Pembayaran ${t.nomor} dari ${m.nama}${b.catatan ? ' — ' + str(b.catatan, 300) : ''}`);
      const kasId = r.meta.last_row_id;
      let buktiId = null;
      if (b.bukti?.data) { const data = unb64(b.bukti.data); if (data.byteLength <= MAKS * 1.05) buktiId = await simpanBukti(env, b.bukti.nama, b.bukti.tipe, data, kasId, null); }
      await run(env, `UPDATE tu_tagihan SET status='Dibayar', dicek=0, bayar_tanggal=?, bayar_nominal=?, rekening_asal=?, catatan_bayar=?, bukti_id=?, kas_id=?, alasan_tolak='', diubah=datetime('now') WHERE id=?`,
        tanggal, nominal, str(b.rekening_asal, 200), str(b.catatan, 500), buktiId, kasId, t.id);
      await statusLunas(env, t.job_id);
      await audit(env, null, 'tagihan_unit_dibayar', t.job_id ? 'job' : 'finance', t.job_id || t.id, `${t.nomor} dibayar ${m.nama} Rp${nominal.toLocaleString('id-ID')}`);
      return json({ ok: true, status: 'Dibayar' });
    }
    return jerr(400, 'Aksi tidak dikenal.');
  }

  // ---------------- API internal (login) ----------------
  async function route(req, env, user, seg, m) {
    if (!TU_VIEW.includes(user.role)) forbid();
    const edit = TU_EDIT.includes(user.role);
    await pastikanDicek(env);
    const id = seg[1] ? Number(seg[1]) : null;
    if (!id && m === 'GET') {
      const rows = await all(env, `SELECT t.*, j.number AS job_number, j.client_spk_no FROM tu_tagihan t LEFT JOIN jobs j ON j.id=t.job_id ORDER BY CASE WHEN t.arah='masuk' AND t.status IN ('Ditagihkan','Bukti ditolak') THEN 0 ELSE 1 END, t.id DESC LIMIT 300`);
      return json({ rows: rows.map((r) => ({ ...r, unit_nama: MITRA[r.unit]?.nama || r.unit })), edit, hari: hariWita(), perlu: await perlu(env), rekening: (await one(env, `SELECT value FROM settings WHERE key='rekening_tagihan'`))?.value || '' });
    }
    if (id && seg[2] === 'cetak' && m === 'GET') {
      const t = await one(env, `SELECT t.*, j.number AS job_number FROM tu_tagihan t LEFT JOIN jobs j ON j.id=t.job_id WHERE t.id=?`, id);
      if (!t) notFound();
      const mitra = MITRA[t.unit]?.nama || t.unit;
      return new Response(htmlCetakTagihan({ nomor: t.nomor, dari: t.arah === 'keluar' ? 'TAJAMA' : mitra, ke: t.arah === 'keluar' ? mitra : 'TAJAMA', tanggal: String(t.dibuat || '').slice(0, 10), judul: t.judul,
        ref: t.ref_lokal || t.job_number || '', keterangan: t.keterangan, nominal: t.nominal, jatuhTempo: t.jatuh_tempo, rekening: t.rekening, status: t.status, bayarTanggal: t.bayar_tanggal, bayarNominal: t.bayar_nominal,
        rekeningAsal: t.rekening_asal, logo: t.arah === 'keluar' ? '/assets/logo.webp' : '' }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
    }
    if (!edit) forbid('Hanya Finance yang dapat mengelola tagihan antar unit.');
    if (!id && m === 'POST' && seg[1] === undefined) {
      // Tagihkan ke Natara dari pekerjaan yang berasal dari SPK KENDALI
      const b = await body(req);
      const job = await one(env, `SELECT j.*, u.ref FROM jobs j JOIN unit_jobs u ON u.job_id=j.id WHERE j.id=?`, Number(b.job_id));
      if (!job) bad('Pekerjaan ini bukan dari SPK Natara.');
      const nominal = Math.round(num(b.nominal)); if (nominal <= 0) bad('Isi nominal tagihan.');
      const ym = today().slice(2, 7).replace('-', '');
      const n = (await one(env, `SELECT COUNT(*) n FROM tu_tagihan WHERE arah='keluar' AND nomor LIKE ?`, `TG-TJM-${ym}-%`)).n + 1;
      const nomor = `TG-TJM-${ym}-${String(n).padStart(3, '0')}`;
      const rek = (await one(env, `SELECT value FROM settings WHERE key='rekening_tagihan'`))?.value || '';
      const judul = str(b.judul, 200) || `Pekerjaan TAJAMA ${job.number}`;
      const r = await run(env, `INSERT INTO tu_tagihan (arah, nomor, unit, ref_jenis, ref, ref_lokal, job_id, judul, nominal, keterangan, jatuh_tempo, rekening, status, dibuat_oleh) VALUES ('keluar',?,'NK','pekerjaan',?,?,?,?,?,?,?,?,'Ditagihkan',?)`,
        nomor, job.ref, job.number, job.id, judul, nominal, str(b.keterangan, 1000), str(b.jatuh_tempo, 10), rek, user.id);
      // Jurnal TAJAMA: tagihan (piutang) terbit; pekerjaan BAST → Ditagih
      await run(env, `INSERT INTO finance_entries(kind,job_id,number,category,amount,entry_date,due_date,status,note,created_by) VALUES('tagihan',?,?,?,?,?,?,?,?,?)`,
        job.id, nomor, 'Antar unit', nominal, today(), str(b.jatuh_tempo, 10), 'Terbit', `Tagihan ke Natara: ${judul}`, user.id);
      if (job.status === 'BAST') await run(env, `UPDATE jobs SET status='Ditagih', updated_at=datetime('now') WHERE id=?`, job.id);
      await audit(env, user, 'tagihan_unit', 'job', job.id, `${nomor} ke Natara Rp${nominal.toLocaleString('id-ID')}`);
      await catatLog(env, user, 'Menagih', { nomor, unit: 'NK' }, nominal, judul);
      const k = await kirim(env, 'NK', { aksi: 'baru', nomor, ref_jenis: 'pekerjaan', ref: job.ref, judul, nominal, keterangan: str(b.keterangan, 1000), jatuh_tempo: str(b.jatuh_tempo, 10), rekening: rek });
      return json({ ok: true, id: r.meta.last_row_id, nomor, terkirim: k.ok, message: k.ok ? `Tagihan ${nomor} terkirim ke Natara.` : `Tagihan ${nomor} tersimpan; belum terkirim (${k.pesan}), dicoba ulang otomatis.` });
    }
    if (seg[1] === 'rekening' && m === 'PUT') {
      const b = await body(req);
      await run(env, `INSERT INTO settings(key,value) VALUES('rekening_tagihan',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, str(b.rekening, 300));
      return json({ ok: true });
    }
    const t = id ? await one(env, `SELECT * FROM tu_tagihan WHERE id=?`, id) : null;
    if (!t) notFound();
    if (seg[2] === 'bayar' && m === 'POST') {
      if (t.arah !== 'masuk' || !['Ditagihkan', 'Bukti ditolak'].includes(t.status)) bad('Tagihan ini tidak menunggu pembayaran.');
      const fd = await req.formData();
      const file = fd.get('bukti');
      if (!file || typeof file === 'string' || !file.size) bad('Lampirkan bukti transfer.');
      if (file.size > MAKS) bad('Bukti transfer maksimal 1,2 MB.');
      if (!TIPE.test(file.type || '')) bad('Bukti harus foto atau PDF.');
      const data = await file.arrayBuffer();
      const nominal = Math.round(num(fd.get('nominal'))) || t.nominal, tanggal = str(fd.get('tanggal'), 10) || today();
      const rekAsal = str(fd.get('rekening_asal'), 200), catatan = str(fd.get('catatan'), 500);
      const kind = t.job_id ? 'bayar_mitra' : 'opex';
      const r = await run(env, `INSERT INTO finance_entries(kind,job_id,number,category,amount,entry_date,status,note,created_by) VALUES(?,?,?,?,?,?,?,?,?)`,
        kind, t.job_id, t.nomor, 'Antar unit', nominal, tanggal, 'Dibayar', `Bayar ${t.nomor} ke ${MITRA[t.unit]?.nama || t.unit} — ${t.judul}${catatan ? ' · ' + catatan : ''}`, user.id);
      const kasId = r.meta.last_row_id;
      const buktiId = await simpanBukti(env, file.name, file.type, data, kasId, user.id);
      await run(env, `UPDATE tu_tagihan SET status='Dibayar', bayar_tanggal=?, bayar_nominal=?, rekening_asal=?, catatan_bayar=?, bukti_id=?, kas_id=?, alasan_tolak='', diubah=datetime('now') WHERE id=?`, tanggal, nominal, rekAsal, catatan, buktiId, kasId, id);
      await audit(env, user, 'tagihan_unit_bayar', 'finance', kasId, `${t.nomor} ke ${MITRA[t.unit]?.nama || t.unit} Rp${nominal.toLocaleString('id-ID')}`);
      await catatLog(env, user, 'Membayar', t, nominal, t.judul);
      const k = await kirim(env, t.unit, { aksi: 'bayar', nomor: t.nomor, tanggal, nominal, rekening_asal: rekAsal, catatan, bukti: { nama: file.name, tipe: file.type, data: b64(data) } });
      return json({ ok: true, terkirim: k.ok, message: k.ok ? `Pembayaran tercatat dan diterima ${MITRA[t.unit]?.nama}.` : `Pembayaran tercatat; pemberitahuan ke ${MITRA[t.unit]?.nama} dicoba ulang otomatis.` });
    }
    if (seg[2] === 'sesuai' && m === 'POST') {
      if (t.arah !== 'keluar' || t.status !== 'Dibayar') bad('Hanya pembayaran yang sudah masuk yang bisa ditandai sesuai.');
      await run(env, `UPDATE tu_tagihan SET dicek=1, diubah=datetime('now') WHERE id=?`, id);
      await audit(env, user, 'tagihan_unit_sesuai', 'finance', id, `${t.nomor}: bukti pembayaran sesuai`);
      await catatLog(env, user, 'Bukti sesuai', t, t.bayar_nominal);
      return json({ ok: true });
    }
    if (seg[2] === 'tolak' && m === 'POST') {
      if (t.arah !== 'keluar' || t.status !== 'Dibayar') bad('Hanya tagihan yang sudah dibayar yang buktinya bisa ditolak.');
      const b = await body(req); const alasan = str(b.alasan, 500) || 'Bukti tidak sesuai';
      if (t.kas_id) await run(env, `DELETE FROM finance_entries WHERE id=?`, t.kas_id);
      await run(env, `UPDATE tu_tagihan SET status='Bukti ditolak', alasan_tolak=?, kas_id=NULL, diubah=datetime('now') WHERE id=?`, alasan, id);
      await statusLunas(env, t.job_id);
      await audit(env, user, 'tagihan_unit_tolak', 'finance', id, `${t.nomor}: ${alasan}`);
      await catatLog(env, user, 'Menolak bukti', t, t.bayar_nominal, alasan);
      const k = await kirim(env, t.unit, { aksi: 'tolak', nomor: t.nomor, alasan });
      return json({ ok: true, terkirim: k.ok });
    }
    if (seg[2] === 'batal' && m === 'POST') {
      if (t.arah !== 'keluar' || !['Ditagihkan', 'Bukti ditolak'].includes(t.status)) bad('Tagihan yang sudah dibayar tidak bisa dibatalkan.');
      const b = await body(req);
      await run(env, `UPDATE tu_tagihan SET status='Dibatalkan', alasan_tolak=?, diubah=datetime('now') WHERE id=?`, str(b.alasan, 500), id);
      await run(env, `DELETE FROM finance_entries WHERE kind='tagihan' AND number=?`, t.nomor);
      await audit(env, user, 'tagihan_unit_batal', 'finance', id, t.nomor);
      await catatLog(env, user, 'Membatalkan', t, t.nominal, str(b.alasan, 500));
      const k = await kirim(env, t.unit, { aksi: 'batal', nomor: t.nomor, alasan: str(b.alasan, 500) });
      return json({ ok: true, terkirim: k.ok });
    }
    notFound();
  }

  async function ringkas(env) {
    try {
      const bulan = hariWita().slice(0, 7);
      const t = await one(env, `SELECT COALESCE(SUM(CASE WHEN arah='keluar' AND status IN ('Ditagihkan','Bukti ditolak') THEN nominal END),0) piutang, COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') THEN nominal END),0) utang,
        COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' THEN bayar_nominal END),0) diterima, COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' AND substr(bayar_tanggal,1,7)=? THEN bayar_nominal END),0) diterimaBulan,
        COALESCE(SUM(CASE WHEN arah='masuk' AND status='Dibayar' THEN bayar_nominal END),0) dibayar, COALESCE(SUM(CASE WHEN arah='masuk' AND status='Dibayar' AND substr(bayar_tanggal,1,7)=? THEN bayar_nominal END),0) dibayarBulan,
        COALESCE(SUM(CASE WHEN arah='keluar' AND status!='Dibatalkan' THEN nominal END),0) ditagih FROM tu_tagihan`, bulan, bulan);
      const tagihanUnit = await all(env, `SELECT nomor, unit, ref_jenis, ref_lokal, judul, nominal, status, jatuh_tempo, bayar_tanggal, bayar_nominal, dicek, substr(dibuat,1,10) AS tanggal FROM tu_tagihan WHERE arah='keluar' AND status!='Dibatalkan' ORDER BY id DESC LIMIT 300`);
      let logTagihan = []; try { logTagihan = await all(env, 'SELECT waktu, aksi, nomor, mitra, nominal, oleh, ket FROM tu_log ORDER BY id DESC LIMIT 150'); } catch {}
      return { logTagihan, piutangAntarUnit: t.piutang, utangAntarUnit: t.utang, antarDitagih: t.ditagih, antarDiterima: t.diterima, antarDiterimaBulan: t.diterimaBulan, antarDibayar: t.dibayar, antarDibayarBulan: t.dibayarBulan, tagihanUnit };
    } catch { return null; }
  }
  return { terima, route, prosesOutbox, ringkas, perlu, cekHapusJob };
}

export const TU_MIGRASI = `-- Tagihan antar unit MAW Group (TAJAMA)
CREATE TABLE IF NOT EXISTS tu_tagihan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  arah TEXT NOT NULL CHECK (arah IN ('keluar','masuk')),
  nomor TEXT NOT NULL,
  unit TEXT NOT NULL,
  ref_jenis TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL DEFAULT '',
  ref_lokal TEXT NOT NULL DEFAULT '',
  job_id INTEGER,
  judul TEXT NOT NULL DEFAULT '',
  nominal INTEGER NOT NULL,
  keterangan TEXT NOT NULL DEFAULT '',
  jatuh_tempo TEXT NOT NULL DEFAULT '',
  rekening TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Ditagihkan',
  bayar_tanggal TEXT,
  bayar_nominal INTEGER,
  rekening_asal TEXT NOT NULL DEFAULT '',
  catatan_bayar TEXT NOT NULL DEFAULT '',
  bukti_id INTEGER,
  alasan_tolak TEXT NOT NULL DEFAULT '',
  kas_id INTEGER,
  dibuat_oleh INTEGER,
  dibuat TEXT NOT NULL DEFAULT (datetime('now')),
  diubah TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (arah, unit, nomor)
);
CREATE INDEX IF NOT EXISTS idx_tu_job ON tu_tagihan(job_id);
CREATE TABLE IF NOT EXISTS tu_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu TEXT NOT NULL DEFAULT (datetime('now')),
  aksi TEXT NOT NULL,
  nomor TEXT NOT NULL DEFAULT '',
  mitra TEXT NOT NULL DEFAULT '',
  nominal INTEGER NOT NULL DEFAULT 0,
  oleh TEXT NOT NULL DEFAULT '',
  ket TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS tu_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tujuan TEXT NOT NULL,
  body TEXT NOT NULL,
  percobaan INTEGER NOT NULL DEFAULT 0,
  terkirim TEXT,
  galat TEXT NOT NULL DEFAULT '',
  dibuat TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
export const TU_TABLES = TU_MIGRASI.split(';').map((x) => x.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').trim()).filter(Boolean);
