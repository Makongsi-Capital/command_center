// TAJAMA Workspace — integrasi antar unit MAW Group
//  1) Natara (KENDALI) → TAJAMA: SPK pekerjaan, update mingguan, QC TAJAMA → inspeksi QC Natara, komplain.
//     Header bertanda tangan x-maw-unit / x-maw-ts / x-maw-sig = hex HMAC-SHA256(KUNCI_NK, `${ts}.${body}`).
//     Kabar balik ke KENDALI: POST {KENDALI_URL}/api/tajama/status (x-maw-unit: TJM), lewat tabel outbox (dicoba ulang oleh cron).
//  2) TAJAMA → Bangun Nusa: request material (Koordinator Produksi → ACC Head BU → Admin TAJAMA meneruskan),
//     header x-bn-unit / x-bn-ts / x-bn-sig dengan BANGUN_NUSA_KEY; kabar status dari BN masuk ke /api/bangun-nusa/status.

const enc = new TextEncoder();
const SIG_WINDOW = 300;
async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEq(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const nowIso = () => new Date().toISOString();
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export function makeIntegrasi(h) {
  const { one, all, run, json, bad, forbid, notFound, num, str, audit, nextNumber, ticket, ensureJobLink, saveFile, body, today, has, HttpError } = h;
  const jerr = (status, message) => json({ ok: false, message }, status);

  // ---------------- tanda tangan masuk ----------------
  async function verify(req, { unitHeader, tsHeader, sigHeader, expectUnit, secret }) {
    if (!secret) return { err: jerr(401, 'Integrasi belum dikonfigurasi.') };
    const unit = req.headers.get(unitHeader) || '', ts = Number(req.headers.get(tsHeader) || 0), sig = req.headers.get(sigHeader) || '';
    const raw = await req.text();
    if (raw.length > 300000) return { err: jerr(413, 'Terlalu besar.') };
    if (unit !== expectUnit || !ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > SIG_WINDOW || !safeEq(await hmacHex(secret, `${ts}.${raw}`), sig)) return { err: jerr(401, 'Tanda tangan tidak sah.') };
    const b = parse(raw, null);
    if (!b || typeof b !== 'object') return { err: jerr(400, 'Isi tidak valid.') };
    return { b };
  }

  // ---------------- outbox (kabar keluar, dicoba ulang) ----------------
  async function kirim(env, target, path, payload) {
    const r = await run(env, `INSERT INTO outbox(target,path,body) VALUES(?,?,?)`, target, path, JSON.stringify(payload));
    await prosesSatu(env, await one(env, `SELECT * FROM outbox WHERE id=?`, r.meta.last_row_id));
  }
  async function prosesSatu(env, o) {
    if (!o || o.done) return;
    const isNk = o.target === 'NK';
    const base = String(isNk ? env.KENDALI_URL || 'https://kendali-natara-v2.natarakonstruksi.workers.dev' : env.BANGUN_NUSA_URL || 'https://bangun-nusa.natarakonstruksi.workers.dev').replace(/\/+$/, '');
    const secret = isNk ? env.KUNCI_NK : env.BANGUN_NUSA_KEY;
    try {
      if (!secret) throw new Error('kunci belum diisi');
      const ts = String(Math.floor(Date.now() / 1000));
      const headers = isNk ? { 'content-type': 'application/json', 'x-maw-unit': 'TJM', 'x-maw-ts': ts, 'x-maw-sig': await hmacHex(secret, `${ts}.${o.body}`) } : { 'content-type': 'application/json', 'x-bn-unit': 'TJM', 'x-bn-ts': ts, 'x-bn-sig': await hmacHex(secret, `${ts}.${o.body}`) };
      const res = await fetch(base + o.path, { method: 'POST', headers, body: o.body, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await run(env, `UPDATE outbox SET done=1, attempts=attempts+1, last_error=NULL WHERE id=?`, o.id);
    } catch (e) {
      const n = num(o.attempts) + 1;
      await run(env, `UPDATE outbox SET attempts=?, last_error=?, next_at=datetime('now', ?) , done=CASE WHEN ?>=12 THEN 2 ELSE 0 END WHERE id=?`, n, String(e.message || e).slice(0, 300), `+${Math.min(240, 5 * n)} minutes`, n, o.id);
    }
  }
  async function prosesOutbox(env) {
    const rows = await all(env, `SELECT * FROM outbox WHERE done=0 AND next_at<=datetime('now') ORDER BY id LIMIT 30`);
    for (const o of rows) await prosesSatu(env, o);
  }

  // ---------------- 1) Natara (KENDALI) ----------------
  const LABEL = { masuk: 'SPK masuk, menunggu konfirmasi Head BU TAJAMA', diterima: 'SPK diterima TAJAMA', berjalan: 'Dikerjakan TAJAMA', siap_inspeksi: 'Lolos QC TAJAMA — siap inspeksi QC Natara', selesai: 'Selesai', ditolak: 'Ditolak TAJAMA', dibatalkan: 'Dibatalkan' };
  function statusNatara(uj, j) {
    if (uj.status === 'ditolak') return 'ditolak';
    if (uj.status === 'dibatalkan' || j?.status === 'Batal') return 'dibatalkan';
    if (uj.status === 'baru') return 'masuk';
    if (!j || j.status === 'Persiapan') return 'diterima';
    if (['Produksi', 'QC'].includes(j.status)) return 'berjalan';
    if (j.status === 'Siap BAST') return uj.natara_result === 'lulus' ? 'selesai' : 'siap_inspeksi';
    return 'selesai';
  }
  async function bentuk(env, uj, extra = {}) {
    const j = uj.job_id ? await one(env, `SELECT * FROM jobs WHERE id=?`, uj.job_id) : null;
    const st = statusNatara(uj, j);
    return { v: 1, ref: uj.ref, status: st, label: LABEL[st], progres: j ? (['QC', 'Siap BAST', 'BAST', 'Ditagih', 'Lunas', 'Selesai'].includes(j.status) ? 100 : num(j.progress)) : 0, keterangan: uj.note || '', nomor_tajama: j?.number || '', ...extra };
  }
  async function kabarNatara(env, ujOrJobId, jenis, pesan, extra = {}) {
    const uj = typeof ujOrJobId === 'object' ? ujOrJobId : await one(env, `SELECT * FROM unit_jobs WHERE job_id=?`, ujOrJobId);
    if (!uj || uj.unit !== 'NK') return;
    await kirim(env, 'NK', '/api/tajama/status', await bentuk(env, uj, { jenis, pesan, ...extra }));
  }
  const mingguKe = (d = new Date()) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`; };

  async function unitApi(req, env, seg) {
    if (req.method !== 'POST') return jerr(405, 'Metode tidak didukung.');
    const v = await verify(req, { unitHeader: 'x-maw-unit', tsHeader: 'x-maw-ts', sigHeader: 'x-maw-sig', expectUnit: 'NK', secret: env.KUNCI_NK });
    if (v.err) return v.err;
    const b = v.b, ref = str(b.ref, 60);
    if (!ref) return jerr(400, 'ref wajib.');
    const sub = seg[2] || '';
    let uj = await one(env, `SELECT * FROM unit_jobs WHERE ref=?`, ref);
    if (!sub) { // SPK baru dari Natara (idempoten per ref)
      if (uj) return json({ ok: true, ...(await bentuk(env, uj)) });
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 100).map((i) => ({ desc: str(i.uraian, 200) || '-', qty: num(i.volume), unit: str(i.satuan, 30) || '', price: num(i.harga) }));
      const nilai = num(b.nilai) || items.reduce((s, i) => s + i.qty * i.price, 0);
      const spk = b.spk || {};
      const project = `${str(b.pekerjaan, 150) || 'Pekerjaan Natara'} — ${str(b.proyek, 120) || ''}`.replace(/ — $/, '');
      const code = await ticket(env, 'PLG');
      const scope = [str(b.lingkup, 2000), b.lokasi && 'Lokasi: ' + str(b.lokasi, 200), b.kontak?.nama && `Kontak lapangan Natara: ${str(b.kontak.nama, 80)}${b.kontak.hp ? ' (' + str(b.kontak.hp, 30) + ')' : ''}`].filter(Boolean).join(' · ');
      const o = await run(env, `INSERT INTO opportunities(code,project,category,scope,source,client_name,value,start_date,pic,notes,stage) VALUES(?,?,?,?,?,?,?,?,?,?,'Menang/SPK')`,
        code, project, 'Lainnya', scope, 'Natara (KENDALI)', 'Natara Konstruksi', nilai, str(spk.mulai, 20), str(b.kontak?.nama, 80), [str(b.catatan, 1000), `Ref KENDALI ${ref}`].filter(Boolean).join('\n'));
      const oid = o.meta.last_row_id;
      const qn = await nextNumber(env, 'PNW');
      const q = await run(env, `INSERT INTO quotes(opp_id,number,items,price,hpp,margin_pct,status,result_note) VALUES(?,?,?,?,0,0,'Menang',?)`, oid, qn, JSON.stringify(items), nilai, `SPK Natara ${str(spk.nomor, 100) || ''}`);
      const jn = await nextNumber(env, 'SPK');
      const jr = await run(env, `INSERT INTO jobs(number,opp_id,quote_id,client_spk_no,contract_value,partner_cost,start_date,due_date) VALUES(?,?,?,?,?,0,?,?)`, jn, oid, q.meta.last_row_id, str(spk.nomor, 100), nilai, str(spk.mulai, 20), str(spk.selesai, 20));
      const jid = jr.meta.last_row_id;
      await ensureJobLink(env, jid);
      await run(env, `INSERT INTO unit_jobs(ref,unit,job_id,opp_id,quote_id,status,payload) VALUES(?,?,?,?,?,'baru',?)`, ref, 'NK', jid, oid, q.meta.last_row_id, JSON.stringify(b).slice(0, 100000));
      await audit(env, null, 'spk_natara', 'job', jid, `SPK Natara ${str(spk.nomor, 100) || ''} (ref ${ref}) masuk dari KENDALI — menunggu konfirmasi Head BU`);
      uj = await one(env, `SELECT * FROM unit_jobs WHERE ref=?`, ref);
      return json({ ok: true, ...(await bentuk(env, uj)) });
    }
    if (!uj && sub === 'hapus') return json({ ok: true, dihapus: true, ref }); // sudah tidak ada (idempoten)
    if (!uj) return jerr(404, 'Pekerjaan tidak ditemukan di TAJAMA.');
    if (sub === 'status') return json({ ok: true, ...(await bentuk(env, uj)) });
    if (sub === 'komplain') {
      const k = b.komplain || {}; const kid = str(k.id, 40);
      if (!kid) return jerr(400, 'id komplain wajib.');
      if (k.status === 'ditutup') {
        await run(env, `UPDATE unit_complaints SET status='Ditutup', closed_note=?, updated_at=datetime('now') WHERE ref=? AND kid=?`, str(k.catatan, 1000), ref, kid);
        await audit(env, null, 'komplain_ditutup', 'job', uj.job_id, `Komplain Natara ${kid} ditutup oleh ${str(k.oleh, 80) || 'Natara'}`);
      } else {
        await run(env, `INSERT OR IGNORE INTO unit_complaints(ref,kid,job_id,text,by_name,at) VALUES(?,?,?,?,?,?)`, ref, kid, uj.job_id, str(k.teks, 2000) || '-', str(k.oleh, 80), str(k.tanggal, 40) || nowIso());
        await audit(env, null, 'komplain_natara', 'job', uj.job_id, `Komplain Natara ${kid}: ${str(k.teks, 300) || ''}`);
      }
      return json({ ok: true });
    }
    if (sub === 'inspeksi') {
      const lulus = b.hasil === 'lulus';
      const j = await one(env, `SELECT * FROM jobs WHERE id=?`, uj.job_id);
      await run(env, `UPDATE unit_jobs SET natara_result=?, updated_at=datetime('now') WHERE ref=?`, lulus ? 'lulus' : 'tidak_lulus', ref);
      await run(env, `INSERT INTO job_updates(job_id,kind,result,note) VALUES(?,?,?,?)`, uj.job_id, 'inspeksi_natara', lulus ? 'Lulus' : 'Tidak lulus', [str(b.catatan, 1000), b.oleh && 'oleh ' + str(b.oleh, 80)].filter(Boolean).join(' — '));
      if (!lulus && j && ['QC', 'Siap BAST'].includes(j.status)) await run(env, `UPDATE jobs SET status='Produksi', progress=90, updated_at=datetime('now') WHERE id=?`, uj.job_id);
      await audit(env, null, 'inspeksi_natara', 'job', uj.job_id, `Inspeksi QC Natara: ${lulus ? 'LULUS' : 'TIDAK LULUS'}${b.catatan ? ' — ' + str(b.catatan, 300) : ''}`);
      return json({ ok: true });
    }
    // Natara mengubah SPK (kapan saja): nilai, jadwal, lingkup, item. Status pekerjaan TAJAMA tidak diubah.
    if (sub === 'ubah') {
      const j = await one(env, `SELECT * FROM jobs WHERE id=?`, uj.job_id);
      const lama = (() => { try { return JSON.parse(uj.payload || '{}'); } catch { return {}; } })();
      const g = { ...lama, ...b };
      const items = (Array.isArray(g.items) ? g.items : []).slice(0, 100).map((i) => ({ desc: str(i.uraian, 200) || '-', qty: num(i.volume), unit: str(i.satuan, 30) || '', price: num(i.harga) }));
      const nilai = num(g.nilai) || items.reduce((s2, i) => s2 + i.qty * i.price, 0);
      const spk = g.spk || {};
      const project = `${str(g.pekerjaan, 150) || 'Pekerjaan Natara'} — ${str(g.proyek, 120) || ''}`.replace(/ — $/, '');
      const scope = [str(g.lingkup, 2000), g.lokasi && 'Lokasi: ' + str(g.lokasi, 200), g.kontak?.nama && `Kontak lapangan Natara: ${str(g.kontak.nama, 80)}${g.kontak.hp ? ' (' + str(g.kontak.hp, 30) + ')' : ''}`].filter(Boolean).join(' · ');
      await run(env, `UPDATE opportunities SET project=?, scope=?, value=?, start_date=?, pic=?, notes=?, updated_at=datetime('now') WHERE id=?`,
        project, scope, nilai, str(spk.mulai, 20), str(g.kontak?.nama, 80), [str(g.catatan, 1000), `Ref KENDALI ${ref}`].filter(Boolean).join('\n'), uj.opp_id);
      await run(env, `UPDATE quotes SET items=?, price=?, margin_pct=CASE WHEN ?>0 THEN (?-hpp)*100.0/? ELSE 0 END WHERE id=?`, JSON.stringify(items), nilai, nilai, nilai, nilai, uj.quote_id);
      if (j) await run(env, `UPDATE jobs SET client_spk_no=?, contract_value=?, start_date=COALESCE(NULLIF(?,''),start_date), due_date=COALESCE(NULLIF(?,''),due_date), updated_at=datetime('now') WHERE id=?`,
        str(spk.nomor, 100), nilai, str(spk.mulai, 20), str(spk.selesai, 20), uj.job_id);
      await run(env, `UPDATE unit_jobs SET payload=?, updated_at=datetime('now') WHERE ref=?`, JSON.stringify(g).slice(0, 100000), ref);
      await audit(env, null, 'spk_natara_diubah', 'job', uj.job_id, `SPK Natara ${str(spk.nomor, 100) || ref} diubah dari KENDALI (nilai ${nilai.toLocaleString('id-ID')})`);
      return json({ ok: true, ...(await bentuk(env, await one(env, `SELECT * FROM unit_jobs WHERE ref=?`, ref))) });
    }
    // Natara menghapus SPK (kapan saja). Pekerjaan, peluang, penawaran, update & komplain dihapus.
    // Tagihan ke Natara untuk pekerjaan ini dihapus; catatan kas (kas masuk / bayar mitra) tetap disimpan tanpa tautan pekerjaan.
    if (sub === 'hapus') {
      const jid = uj.job_id;
      const j = jid ? await one(env, `SELECT number FROM jobs WHERE id=?`, jid) : null;
      if (h.cekHapusJob) { const c = await h.cekHapusJob(env, jid); if (c.blok) return jerr(409, c.pesan); }
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM client_visible WHERE (kind='update' AND ref_id IN (SELECT id FROM job_updates WHERE job_id=?)) OR (kind='file' AND ref_id IN (SELECT id FROM attachments WHERE entity='job' AND entity_id=?))`).bind(jid, jid),
        env.DB.prepare(`DELETE FROM attachments WHERE entity='job' AND entity_id=?`).bind(jid),
        env.DB.prepare(`DELETE FROM job_updates WHERE job_id=?`).bind(jid),
        env.DB.prepare(`DELETE FROM job_links WHERE job_id=?`).bind(jid),
        env.DB.prepare(`DELETE FROM finance_entries WHERE job_id=? AND kind='tagihan'`).bind(jid),
        env.DB.prepare(`UPDATE finance_entries SET job_id=NULL, note=TRIM('[Pekerjaan Natara ' || ? || ' dihapus] ' || COALESCE(note,'')) WHERE job_id=?`).bind(j?.number || ref, jid),
        env.DB.prepare(`UPDATE material_requests SET job_id=NULL WHERE job_id=?`).bind(jid),
        env.DB.prepare(`UPDATE drawing_requests SET job_id=NULL WHERE job_id=?`).bind(jid),
        env.DB.prepare(`DELETE FROM unit_complaints WHERE ref=?`).bind(ref),
        env.DB.prepare(`DELETE FROM jobs WHERE id=?`).bind(jid),
        env.DB.prepare(`DELETE FROM quotes WHERE id=?`).bind(uj.quote_id),
        env.DB.prepare(`DELETE FROM opportunities WHERE id=?`).bind(uj.opp_id),
        env.DB.prepare(`DELETE FROM unit_jobs WHERE ref=?`).bind(ref),
        env.DB.prepare(`DELETE FROM outbox WHERE done=0 AND target='NK' AND body LIKE ?`).bind(`%"ref":${JSON.stringify(ref)}%`),
      ]);
      await audit(env, null, 'spk_natara_dihapus', 'job', jid, `SPK Natara ${j?.number || ''} (ref ${ref}) dihapus dari KENDALI`);
      return json({ ok: true, dihapus: true, ref });
    }
    if (sub === 'batal') {
      await run(env, `UPDATE unit_jobs SET status='dibatalkan', note=?, updated_at=datetime('now') WHERE ref=?`, str(b.alasan, 500), ref);
      await run(env, `UPDATE jobs SET status='Batal', updated_at=datetime('now') WHERE id=? AND status NOT IN ('BAST','Ditagih','Lunas','Selesai')`, uj.job_id);
      await audit(env, null, 'batal_natara', 'job', uj.job_id, `Dibatalkan Natara: ${str(b.alasan, 300) || ''}`);
      return json({ ok: true });
    }
    return jerr(404, 'Tidak dikenal.');
  }

  // Dipanggil setelah aksi pekerjaan internal TAJAMA berhasil (jobRoute).
  async function setelahAksiJob(env, user, j, action, b, note) {
    const uj = await one(env, `SELECT * FROM unit_jobs WHERE job_id=?`, j.id);
    if (!uj || uj.unit !== 'NK' || uj.status !== 'diterima') return;
    if (action === 'start') return kabarNatara(env, uj, 'berjalan', 'Produksi TAJAMA dimulai');
    if (action === 'progress') {
      const last = await one(env, `SELECT id FROM job_updates WHERE job_id=? AND kind='progres' ORDER BY id DESC LIMIT 1`, j.id);
      const pr = Math.max(0, Math.min(100, num(b.progress)));
      return kabarNatara(env, uj, 'update', `Update progres ${pr}%`, { progres: pr, update: { id: 'U' + (last?.id || Date.now()), minggu: mingguKe(), tanggal: today(), progres: pr, catatan: note || '', kendala: str(b.kendala, 1000) || '', foto: [] } });
    }
    if (action === 'to_qc') return kabarNatara(env, uj, 'berjalan', 'Produksi selesai, masuk QC TAJAMA');
    if (action === 'qc_fail') return kabarNatara(env, uj, 'berjalan', 'QC TAJAMA: ada perbaikan');
    if (action === 'qc_pass') return kabarNatara(env, uj, 'siap_inspeksi', 'Lolos QC TAJAMA — mohon inspeksi QC Natara', { qc_tajama: { catatan: note || 'Lolos QC TAJAMA', oleh: user.name, tanggal: today() } });
  }
  async function cekBast(env, j) {
    const uj = await one(env, `SELECT * FROM unit_jobs WHERE job_id=?`, j.id);
    if (uj && uj.unit === 'NK' && uj.natara_result !== 'lulus') bad('Pekerjaan Natara: BAST menunggu hasil inspeksi QC Natara LULUS di KENDALI.');
  }
  async function cekMulai(env, j) {
    const uj = await one(env, `SELECT * FROM unit_jobs WHERE job_id=?`, j.id);
    if (uj && uj.status === 'baru') bad('SPK Natara belum dikonfirmasi Head BU TAJAMA.');
    if (uj && ['ditolak', 'dibatalkan'].includes(uj.status)) bad('Pekerjaan ini sudah ditolak/dibatalkan.');
  }
  async function detailJob(env, jobId) {
    const uj = await one(env, `SELECT ref,unit,status,note,natara_result,created_at,decided_at FROM unit_jobs WHERE job_id=?`, jobId);
    if (!uj) return null;
    const complaints = await all(env, `SELECT c.*,u.name AS responder FROM unit_complaints c LEFT JOIN users u ON u.id=c.responded_by WHERE c.job_id=? ORDER BY c.id DESC`, jobId);
    return { ...uj, complaints };
  }
  async function natRoute(req, env, user, jobId) { // POST /api/jobs/:id/natara
    const b = await body(req);
    const uj = await one(env, `SELECT * FROM unit_jobs WHERE job_id=?`, jobId);
    if (!uj) notFound('Bukan pekerjaan dari Natara');
    const note = str(b.note, 1000);
    if (b.action === 'accept' || b.action === 'reject') {
      if (!has(user, 'oppDecide')) forbid('Hanya Head BU TAJAMA');
      if (uj.status !== 'baru') bad('SPK sudah diputuskan');
      if (b.action === 'reject') {
        if (!note) bad('Tulis alasan penolakan');
        await run(env, `UPDATE unit_jobs SET status='ditolak', note=?, decided_by=?, decided_at=datetime('now'), updated_at=datetime('now') WHERE job_id=?`, note, user.id, jobId);
        await run(env, `UPDATE jobs SET status='Batal', updated_at=datetime('now') WHERE id=?`, jobId);
        await audit(env, user, 'tolak_spk_natara', 'job', jobId, `SPK Natara ditolak — ${note}`);
        await kabarNatara(env, { ...uj, status: 'ditolak', note }, 'ditolak', `SPK ditolak TAJAMA: ${note}`, { keterangan: note });
        return json({ ok: true });
      }
      const pid = b.partner_id ? Number(b.partner_id) : null;
      if (pid && !(await one(env, `SELECT id FROM partners WHERE id=?`, pid))) bad('Mitra tidak ditemukan');
      await run(env, `UPDATE jobs SET partner_id=?, partner_cost=?, start_date=COALESCE(?,start_date), due_date=COALESCE(?,due_date), updated_at=datetime('now') WHERE id=?`, pid, Math.max(0, num(b.partner_cost)), str(b.start_date, 20), str(b.due_date, 20), jobId);
      await run(env, `UPDATE quotes SET partner_id=?, hpp=?, margin_pct=CASE WHEN price>0 THEN (price-?)*100.0/price ELSE 0 END WHERE id=?`, pid, Math.max(0, num(b.partner_cost)), Math.max(0, num(b.partner_cost)), uj.quote_id);
      await run(env, `UPDATE unit_jobs SET status='diterima', note=?, decided_by=?, decided_at=datetime('now'), updated_at=datetime('now') WHERE job_id=?`, note, user.id, jobId);
      await audit(env, user, 'terima_spk_natara', 'job', jobId, `SPK Natara diterima${note ? ' — ' + note : ''}`);
      await kabarNatara(env, { ...uj, status: 'diterima', note }, 'diterima', `SPK diterima TAJAMA${note ? ': ' + note : ''}`);
      return json({ ok: true });
    }
    if (b.action === 'respond') {
      if (!['super_admin', 'head_bu', 'produksi'].includes(user.role)) forbid();
      const c = await one(env, `SELECT * FROM unit_complaints WHERE id=? AND job_id=?`, Number(b.complaint_id), jobId);
      if (!c) notFound('Komplain tidak ditemukan');
      if (c.status === 'Ditutup') bad('Komplain sudah ditutup Natara');
      if (!note) bad('Tulis tanggapan / tindakan perbaikan');
      await run(env, `UPDATE unit_complaints SET status='Ditanggapi', response=?, responded_by=?, responded_at=datetime('now'), updated_at=datetime('now') WHERE id=?`, note, user.id, c.id);
      await audit(env, user, 'tanggapi_komplain', 'job', jobId, `Tanggapan komplain ${c.kid}: ${note}`);
      await kabarNatara(env, uj, 'komplain_respon', `Komplain ${c.kid} ditanggapi TAJAMA`, { komplain: { id: c.kid, respon: note, oleh: user.name } });
      return json({ ok: true });
    }
    if (b.action === 'resync') {
      if (!['super_admin', 'head_bu'].includes(user.role)) forbid();
      await kabarNatara(env, uj, 'status', 'Sinkron status dari TAJAMA');
      return json({ ok: true });
    }
    bad('Tindakan tidak dikenal');
  }
  async function inboxItems(env, user, add, is) {
    if (is('head_bu')) add(await all(env, `SELECT u.job_id id,j.number,o.project,u.created_at FROM unit_jobs u JOIN jobs j ON j.id=u.job_id JOIN opportunities o ON o.id=u.opp_id WHERE u.status='baru'`), 'SPK baru dari Natara — konfirmasi', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
    if (is('produksi', 'head_bu')) add(await all(env, `SELECT c.job_id id,c.kid,c.text,c.created_at,j.number FROM unit_complaints c JOIN jobs j ON j.id=c.job_id WHERE c.status='Terbuka'`), 'Komplain dari Natara', (x) => `${x.number} · ${x.text}`, (x) => `#/pekerjaan/${x.id}`);
    if (is('produksi')) {
      add(await all(env, `SELECT j.id,j.number,o.project,j.updated_at,(SELECT MAX(created_at) FROM job_updates u WHERE u.job_id=j.id AND u.kind IN ('progres','mulai')) last FROM jobs j JOIN opportunities o ON o.id=j.opp_id WHERE j.status='Produksi'`).then((rs) => rs.filter((x) => !x.last || Date.parse(x.last.replace(' ', 'T') + 'Z') < Date.now() - 7 * 864e5)), 'Update mingguan belum dibuat (> 7 hari)', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
      add(await all(env, `SELECT j.id,j.number,o.project,u.updated_at FROM unit_jobs u JOIN jobs j ON j.id=u.job_id JOIN opportunities o ON o.id=u.opp_id WHERE u.natara_result='tidak_lulus' AND j.status='Produksi'`), 'Inspeksi QC Natara tidak lulus — perbaiki', (x) => `${x.number} · ${x.project}`, (x) => `#/pekerjaan/${x.id}`);
    }
    if (is('head_bu')) add(await all(env, `SELECT id,number,updated_at FROM material_requests WHERE status='Menunggu ACC'`), 'ACC request material', (x) => x.number, () => '#/material');
    if (is('admin_tajama')) add(await all(env, `SELECT id,number,updated_at FROM material_requests WHERE status='Disetujui'`), 'Teruskan request material ke Bangun Nusa', (x) => x.number, () => '#/material');
    if (is('produksi')) {
      add(await all(env, `SELECT id,number,status,updated_at FROM material_requests WHERE status IN ('Draft','Dikembalikan')`), 'Lengkapi request material', (x) => `${x.number} (${x.status})`, () => '#/material');
      add(await all(env, `SELECT id,number,updated_at FROM material_requests WHERE status='Barang sampai'`), 'Material sampai — konfirmasi diterima', (x) => x.number, () => '#/material');
    }
    if (is('head_bu', 'admin_tajama')) add(await all(env, `SELECT id,number,updated_at FROM material_requests WHERE status='Negosiasi harga'`), 'Tanggapi penawaran harga Bangun Nusa', (x) => x.number, () => '#/material');
  }

  // ---------------- 2) Request material ke Bangun Nusa ----------------
  const MR = {
    create: ['super_admin', 'head_bu', 'produksi'],
    approve: ['super_admin', 'head_bu'],
    forward: ['super_admin', 'admin_tajama'],
    receive: ['super_admin', 'head_bu', 'produksi'],
    view: ['super_admin', 'head_bu', 'produksi', 'admin_tajama', 'finance', 'manajemen', 'komersial'],
  };
  const BN_MAP = { masuk: 'Terkirim ke Bangun Nusa', nego: 'Negosiasi harga', diterima: 'Diterima Bangun Nusa', sebagian: 'Diterima sebagian', ditolak: 'Ditolak Bangun Nusa', dibatalkan: 'Dibatalkan', selesai: 'Selesai', ada_selisih: 'Selesai (ada selisih)' };
  async function bnCall(env, path, payload) {
    const secret = env.BANGUN_NUSA_KEY;
    if (!secret) bad('Website TAJAMA belum tersambung ke Bangun Nusa (secret BANGUN_NUSA_KEY belum diisi).');
    const raw = JSON.stringify(payload); const ts = String(Math.floor(Date.now() / 1000));
    let r;
    try { r = await fetch(String(env.BANGUN_NUSA_URL || 'https://bangun-nusa.natarakonstruksi.workers.dev').replace(/\/+$/, '') + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-bn-unit': 'TJM', 'x-bn-ts': ts, 'x-bn-sig': await hmacHex(secret, `${ts}.${raw}`) }, body: raw, signal: AbortSignal.timeout(10000) }); }
    catch (e) { bad('Bangun Nusa tidak dapat dihubungi: ' + (e.message || e)); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) bad(d.message || d.pesan || `Bangun Nusa menjawab HTTP ${r.status}`);
    return d;
  }
  function terapkanBn(m, s) {
    const bn = { nomor: str(s.nomor, 40) || m.bn?.nomor || '', status: s.status || '', label: s.label || '', keterangan: s.keterangan || '', nilai_diterima: num(s.nilai_diterima), items: Array.isArray(s.items) ? s.items : [], pengiriman: Array.isArray(s.pengiriman) ? s.pengiriman : [] };
    let st = BN_MAP[bn.status] || m.status;
    if (['diterima', 'sebagian', 'masuk'].includes(bn.status)) { if (bn.pengiriman.some((k) => k.status === 'sampai')) st = 'Barang sampai'; else if (bn.pengiriman.some((k) => k.status === 'dikirim')) st = 'Dalam pengiriman'; }
    return { bn, status: st };
  }
  const hist = (m, user, action, note) => JSON.stringify([...parse(m.history || '[]', []), { at: nowIso(), by: user?.name || 'Bangun Nusa', action, note: note || '' }].slice(-40));
  async function simpanMr(env, id, fields) {
    const keys = Object.keys(fields);
    await run(env, `UPDATE material_requests SET ${keys.map((k) => k + '=?').join(',')}, updated_at=datetime('now') WHERE id=?`, ...keys.map((k) => fields[k]), id);
  }
  function itemsMr(list) {
    const out = (Array.isArray(list) ? list : []).slice(0, 80).map((i) => ({ kode: str(i.kode, 60) || '', nama: str(i.nama, 160) || '', spesifikasi: str(i.spesifikasi, 300) || '', satuan: str(i.satuan, 30) || '', qty: num(i.qty), harga: Math.max(0, Math.round(num(i.harga))) })).filter((i) => i.nama && i.qty > 0);
    if (!out.length) bad('Isi minimal satu barang dengan jumlah > 0');
    return out;
  }
  async function mrRoute(req, env, user, seg, m) {
    if (!MR.view.includes(user.role)) forbid();
    if (seg[1] === 'katalog' && m === 'GET') { try { const d = await bnCall(env, '/api/unit/katalog', {}); return json({ ok: true, materials: d.materials || [] }); } catch (e) { return json({ ok: false, message: e.message, materials: [] }); } }
    const id = seg[1] ? Number(seg[1]) : null;
    if (!id && m === 'GET') return json(await all(env, `SELECT r.*,u.name AS creator,j.number AS job_number FROM material_requests r LEFT JOIN users u ON u.id=r.created_by LEFT JOIN jobs j ON j.id=r.job_id ORDER BY r.id DESC LIMIT 300`));
    if (!id && m === 'POST') {
      if (!MR.create.includes(user.role)) forbid();
      const b = await body(req);
      const number = await ticket(env, 'MRT');
      const r = await run(env, `INSERT INTO material_requests(number,job_id,project,address,needed_date,contact,notes,items,status,created_by,history) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        number, b.job_id ? Number(b.job_id) : null, str(b.project, 200) || 'TAJAMA Workshop', str(b.address, 300), str(b.needed_date, 20), str(b.contact, 60), str(b.notes, 1000), JSON.stringify(itemsMr(b.items)), b.submit ? 'Menunggu ACC' : 'Draft', user.id, hist({}, user, b.submit ? 'BUAT & AJUKAN' : 'BUAT'));
      await audit(env, user, 'buat', 'material', r.meta.last_row_id, `Request material ${number}`);
      return json({ ok: true, id: r.meta.last_row_id });
    }
    const mr = await one(env, `SELECT * FROM material_requests WHERE id=?`, id);
    if (!mr) notFound();
    if (!seg[2] && m === 'PUT') {
      if (!(MR.create.includes(user.role) || (mr.forwarded_at && MR.forward.includes(user.role)))) forbid();
      const b = await body(req);
      const draft = ['Draft', 'Dikembalikan'].includes(mr.status);
      const items = itemsMr(b.items);
      const f = { job_id: b.job_id ? Number(b.job_id) : null, project: str(b.project, 200) || 'TAJAMA Workshop', address: str(b.address, 300), needed_date: str(b.needed_date, 20), contact: str(b.contact, 60), notes: str(b.notes, 1000), items: JSON.stringify(items) };
      if (mr.forwarded_at) {
        // Sudah di Bangun Nusa: perubahan ikut dikirim; daftar barang hanya dikirim bila berubah.
        const kunci = (x) => JSON.stringify((x || []).map((i) => [i.kode || '', i.nama, i.satuan, Number(i.qty), Number(i.harga), i.spesifikasi || '']));
        const kirim = { ref: mr.number, proyek: f.project, alamat_kirim: f.address || '', tgl_dibutuhkan: f.needed_date || '', pemesan: { nama: '', kontak: f.contact || '' }, catatan: f.notes || '', oleh: user.name };
        const lamaC = await one(env, `SELECT name,phone FROM users WHERE id=?`, mr.created_by); kirim.pemesan.nama = lamaC?.name || ''; if (!kirim.pemesan.kontak) kirim.pemesan.kontak = lamaC?.phone || '';
        if (kunci(parse(mr.items, [])) !== kunci(items)) kirim.items = items.map((i) => ({ ...(i.kode ? { kode: i.kode } : {}), nama: i.nama, satuan: i.satuan, qty: i.qty, harga: i.harga, spesifikasi: i.spesifikasi }));
        const t = terapkanBn(mr, await bnCall(env, '/api/unit/order/ubah', kirim));
        await simpanMr(env, id, { ...f, status: t.status, bn: JSON.stringify(t.bn), history: hist(mr, user, 'UBAH DI BANGUN NUSA', kirim.items ? 'Daftar barang diganti' : 'Keterangan diubah') });
      } else {
        await simpanMr(env, id, { ...f, status: b.submit && draft ? 'Menunggu ACC' : mr.status, return_note: b.submit && draft ? null : mr.return_note, history: hist(mr, user, b.submit && draft ? 'UBAH & AJUKAN' : 'UBAH') });
      }
      await audit(env, user, 'ubah', 'material', id, `Request material ${mr.number} diubah`);
      return json({ ok: true });
    }
    if (!seg[2] && m === 'DELETE') {
      // Hapus kapan saja; bila sudah diteruskan, order di Bangun Nusa ikut dihapus lebih dulu.
      if (!(MR.create.includes(user.role) || MR.forward.includes(user.role))) forbid();
      if (mr.forwarded_at) { try { await bnCall(env, '/api/unit/order/hapus', { ref: mr.number }); } catch (e) { bad(`Belum terhapus: Bangun Nusa gagal dihubungi (${e.message}). Coba lagi.`); } }
      await run(env, `DELETE FROM material_requests WHERE id=?`, id);
      await audit(env, user, 'hapus', 'material', id, `Request material ${mr.number} dihapus${mr.forwarded_at ? ' (juga di Bangun Nusa)' : ''}`);
      return json({ ok: true });
    }
    if (seg[2] === 'action' && m === 'POST') {
      const b = await body(req); const note = str(b.note, 1000);
      const a = b.action;
      if (a === 'submit') { if (!MR.create.includes(user.role)) forbid(); if (!['Draft', 'Dikembalikan'].includes(mr.status)) bad('Sudah diajukan'); await simpanMr(env, id, { status: 'Menunggu ACC', return_note: null, history: hist(mr, user, 'AJUKAN', note) }); }
      else if (a === 'approve') { if (!MR.approve.includes(user.role)) forbid('Hanya Head BU TAJAMA'); if (mr.status !== 'Menunggu ACC') bad('Tidak menunggu ACC'); await simpanMr(env, id, { status: 'Disetujui', approved_by: user.id, approved_at: nowIso(), history: hist(mr, user, 'ACC HEAD BU', note) }); }
      else if (a === 'return' || a === 'reject') {
        const ok = (mr.status === 'Menunggu ACC' && MR.approve.includes(user.role)) || (mr.status === 'Disetujui' && MR.forward.includes(user.role));
        if (!ok) forbid(); if (!note) bad('Tulis alasannya');
        await simpanMr(env, id, { status: a === 'return' ? 'Dikembalikan' : 'Ditolak', return_note: note, history: hist(mr, user, a === 'return' ? 'KEMBALIKAN' : 'TOLAK', note) });
      } else if (a === 'forward') {
        if (!MR.forward.includes(user.role)) forbid('Hanya Admin TAJAMA'); if (mr.status !== 'Disetujui') bad('Belum di-ACC Head BU');
        const mode = b.payment_mode === 'rekap_bulanan' ? 'rekap_bulanan' : 'per_order';
        const creator = await one(env, `SELECT name,phone FROM users WHERE id=?`, mr.created_by);
        const res = await bnCall(env, '/api/unit/order', { ref: mr.number, proyek: mr.project, alamat_kirim: mr.address || '', tgl_dibutuhkan: mr.needed_date || '', pemesan: { nama: creator?.name || '', kontak: mr.contact || creator?.phone || '' }, catatan: [mr.notes, note].filter(Boolean).join(' · '), cara_bayar: mode, items: parse(mr.items, []).map((i) => ({ ...(i.kode ? { kode: i.kode } : {}), nama: i.nama, satuan: i.satuan, qty: i.qty, harga: i.harga, spesifikasi: i.spesifikasi })) });
        const t = terapkanBn({ ...mr, status: 'Terkirim ke Bangun Nusa' }, res);
        await simpanMr(env, id, { status: t.status, payment_mode: mode, forwarded_by: user.id, forwarded_at: nowIso(), bn: JSON.stringify(t.bn), history: hist(mr, user, 'TERUSKAN KE BANGUN NUSA', `${mode === 'rekap_bulanan' ? 'Rekap bulanan' : 'Per order'}${res.nomor ? ' · ' + res.nomor : ''}`) });
      } else if (a === 'refresh') {
        if (!mr.forwarded_at) bad('Belum diteruskan ke Bangun Nusa');
        const t = terapkanBn(mr, await bnCall(env, '/api/unit/order/status', { ref: mr.number }));
        await simpanMr(env, id, { status: t.status, bn: JSON.stringify(t.bn) });
      } else if (a === 'nego') {
        if (!['super_admin', 'head_bu', 'admin_tajama'].includes(user.role)) forbid(); if (mr.status !== 'Negosiasi harga') bad('Tidak ada penawaran harga');
        const jawab = ['setuju', 'tawar', 'batal'].includes(b.jawab) ? b.jawab : bad('Pilih jawaban');
        if (jawab !== 'setuju' && !note) bad('Tulis catatan untuk Bangun Nusa');
        const items = (Array.isArray(b.items) ? b.items : []).map((x) => ({ item_id: Number(x.item_id), harga: Math.round(num(x.harga)) })).filter((x) => x.item_id && x.harga > 0);
        const t = terapkanBn(mr, await bnCall(env, '/api/unit/order/nego', { ref: mr.number, aksi: jawab, catatan: note, oleh: user.name, items }));
        await simpanMr(env, id, { status: t.status, bn: JSON.stringify(t.bn), history: hist(mr, user, { setuju: 'SETUJU HARGA BN', tawar: 'TAWAR BALIK', batal: 'BATAL — HARGA TIDAK SEPAKAT' }[jawab], note) });
      } else bad('Tindakan tidak dikenal');
      await audit(env, user, a, 'material', id, note);
      return json({ ok: true });
    }
    if (seg[2] === 'receive' && m === 'POST') {
      if (!MR.receive.includes(user.role)) forbid();
      const fd = await req.formData();
      const sj = str(fd.get('surat_jalan'), 60);
      const bn = parse(mr.bn || '{}', {});
      if (!(bn.pengiriman || []).some((k) => k.surat_jalan === sj)) bad('Surat jalan tidak ditemukan');
      const files = fd.getAll('files').filter((f) => typeof f !== 'string' && f.size);
      if (!files.length) bad('Foto barang diterima wajib diunggah');
      const catatan = str(fd.get('note'), 500);
      for (const f of files) await saveFile(env, f, 'material', id, `Penerimaan ${sj}`, user.id);
      const qtys = parse(String(fd.get('items') || '[]'), []);
      const res = await bnCall(env, '/api/unit/order/terima', { ref: mr.number, surat_jalan: sj, penerima: user.name, catatan, items: (Array.isArray(qtys) ? qtys : []).map((x) => ({ item_id: Number(x.item_id), qty_diterima: num(x.qty_diterima) })) });
      const t = terapkanBn(mr, res);
      const rc = [...parse(mr.receipts || '[]', []), { surat_jalan: sj, at: nowIso(), by: user.name, note: catatan }];
      await simpanMr(env, id, { status: t.status, bn: JSON.stringify(t.bn), receipts: JSON.stringify(rc), history: hist(mr, user, 'DITERIMA', `${sj}${catatan ? ' · ' + catatan : ''}`) });
      await audit(env, user, 'terima', 'material', id, `Material diterima ${sj}`);
      return json({ ok: true });
    }
    notFound();
  }
  async function bnStatus(req, env) { // POST /api/bangun-nusa/status (dari Bangun Nusa)
    const v = await verify(req, { unitHeader: 'x-bn-unit', tsHeader: 'x-bn-ts', sigHeader: 'x-bn-sig', expectUnit: 'BN', secret: env.BANGUN_NUSA_KEY });
    if (v.err) return v.err;
    const s = v.b;
    const mr = await one(env, `SELECT * FROM material_requests WHERE number=?`, str(s.ref, 60) || '');
    if (!mr) return json({ ok: true, ignored: true });
    const t = terapkanBn(mr, s);
    await simpanMr(env, mr.id, { status: t.status, bn: JSON.stringify(t.bn), history: s.pesan ? hist(mr, null, 'BANGUN NUSA', String(s.pesan).slice(0, 300)) : mr.history });
    await audit(env, null, 'bn_' + (s.jenis || 'status'), 'material', mr.id, String(s.pesan || t.status).slice(0, 300));
    return json({ ok: true });
  }

  return { unitApi, setelahAksiJob, cekBast, cekMulai, detailJob, natRoute, inboxItems, mrRoute, bnStatus, prosesOutbox };
}
