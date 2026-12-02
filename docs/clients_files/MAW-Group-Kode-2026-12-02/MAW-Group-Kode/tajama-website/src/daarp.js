// TAJAMA ↔ DAARP Architect: permintaan gambar kerja/detail, serah terima gambar (Diterima / Minta revisi).
// Tanda tangan x-maw-unit / x-maw-ts / x-maw-sig = hex HMAC-SHA256(DAARP_KEY, `${ts}.${body}`).
// DAARP_KEY di TAJAMA = KUNCI_TJM di website DAARP. TAJAMA → DAARP: /api/unit/gambar*, DAARP → TAJAMA: /api/daarp/status.
const enc = new TextEncoder();
async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const safeEq = (a, b) => a.length === b.length && ![...a].reduce((r, c, i) => r | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0);
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const STATUS = { Masuk: 'Terkirim ke DAARP', Diproses: 'Dikerjakan DAARP', Dikirim: 'Gambar dikirim', 'Revisi diminta': 'Revisi diminta', Selesai: 'Selesai', Ditolak: 'Ditolak DAARP', Dibatalkan: 'Dibatalkan' };
export const JENIS = ['Gambar kerja / DED', 'Gambar konsep', 'Gambar perizinan (PBG)', 'Gambar detail tambahan', 'Revisi gambar', 'As-built', 'Lainnya'];
const P = { view: ['super_admin', 'head_bu', 'produksi', 'komersial', 'admin_tajama', 'manajemen', 'finance'], create: ['super_admin', 'head_bu', 'produksi', 'komersial'], review: ['super_admin', 'head_bu', 'produksi'] };

export function makeDaarp({ one, all, run, json, bad, forbid, notFound, str, audit, body, ticket }) {
  const base = (env) => String(env.DAARP_URL || 'https://daarp.natarakonstruksi.workers.dev').replace(/\/+$/, '');
  async function call(env, path, payload) {
    const secret = String(env.DAARP_KEY || '');
    if (!secret) bad('TAJAMA belum tersambung ke website DAARP (secret DAARP_KEY belum diisi).');
    const b = JSON.stringify(payload || {}), ts = String(Math.floor(Date.now() / 1000));
    let r;
    try { r = await fetch(base(env) + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-maw-unit': 'TJM', 'x-maw-ts': ts, 'x-maw-sig': await hmacHex(secret, `${ts}.${b}`) }, body: b, signal: AbortSignal.timeout(15000) }); }
    catch (e) { bad(`Website Ruaka Studio tidak dapat dihubungi: ${e?.message || e}`); }
    let d = {}; try { d = await r.json(); } catch { /* kosong */ }
    if (!r.ok || d.ok === false) bad(d.message || `Website Ruaka Studio menjawab HTTP ${r.status}`);
    return d;
  }
  const hist = (row, user, action, note) => { const h = parse(row.history, []); h.push({ at: new Date().toISOString(), by: user?.name || user || '', action, note: note || '' }); return JSON.stringify(h.slice(-40)); };
  // Terapkan kabar/jawaban DAARP. versi: kabar yang lebih lama dari yang tersimpan diabaikan.
  function terapkan(row, s) {
    const lama = parse(row.daarp, {});
    if (Number(s.versi) && Number(lama.versi) > Number(s.versi)) return { status: row.status, daarp: row.daarp };
    const dd = { nomor: String(s.nomor || lama.nomor || ''), status: String(s.status || ''), keterangan: String(s.keterangan || ''), versi: Number(s.versi) || Date.now(), proyek: s.proyek || lama.proyek || null,
      serahTerima: (Array.isArray(s.serahTerima) ? s.serahTerima : []).slice(0, 50).map((x) => ({ nomor: String(x.nomor || ''), status: String(x.status || ''), catatan: String(x.catatan || ''), dikirim: String(x.dikirim || ''), tanggapan: String(x.tanggapan || ''), ditanggapiOleh: String(x.ditanggapiOleh || ''),
        gambar: (Array.isArray(x.gambar) ? x.gambar : []).slice(0, 300).map((g) => ({ nomor: String(g.nomor || ''), judul: String(g.judul || ''), disiplin: String(g.disiplin || ''), revisi: Number(g.revisi) || 0, url: /^https?:\/\//i.test(String(g.url || '')) ? String(g.url) : '' })) })) };
    return { status: STATUS[dd.status] || row.status, daarp: JSON.stringify(dd) };
  }
  async function simpan(env, id, f) { const k = Object.keys(f); await run(env, `UPDATE drawing_requests SET ${k.map((x) => x + '=?').join(',')}, updated_at=datetime('now') WHERE id=?`, ...k.map((x) => f[x]), id); }

  async function route(req, env, user, seg, m) {
    if (!P.view.includes(user.role)) forbid();
    const id = seg[1] ? Number(seg[1]) : null;
    if (!id && m === 'GET') return json(await all(env, `SELECT d.*, u.name AS creator, j.number AS job_number, o.project AS job_project FROM drawing_requests d LEFT JOIN users u ON u.id=d.created_by LEFT JOIN jobs j ON j.id=d.job_id LEFT JOIN opportunities o ON o.id=j.opp_id ORDER BY d.id DESC LIMIT 300`));
    if (!id && m === 'POST') {
      if (!P.create.includes(user.role)) forbid();
      const b = await body(req);
      const title = str(b.title, 160); if (!title) bad('Isi judul permintaan gambar');
      const number = await ticket(env, 'GBR');
      const link = str(b.ref_link, 500);
      const r = await run(env, `INSERT INTO drawing_requests(number,job_id,title,jenis,uraian,needed_date,ref_link,status,created_by,history) VALUES(?,?,?,?,?,?,?,'Draft',?,?)`,
        number, b.job_id ? Number(b.job_id) : null, title, JENIS.includes(b.jenis) ? b.jenis : JENIS[0], str(b.uraian, 3000), /^\d{4}-\d{2}-\d{2}$/.test(String(b.needed_date || '')) ? b.needed_date : null, /^https?:\/\//i.test(link) ? link : '', user.id, hist({}, user, 'BUAT'));
      const nid = r.meta.last_row_id;
      await audit(env, user, 'buat', 'gambar', nid, `Permintaan gambar ${number}`);
      if (b.submit) { try { await kirim(env, user, await one(env, `SELECT * FROM drawing_requests WHERE id=?`, nid)); } catch (e) { return json({ ok: true, id: nid, warning: `Tersimpan sebagai draft, belum terkirim: ${e.message}` }); } }
      return json({ ok: true, id: nid });
    }
    const row = await one(env, `SELECT * FROM drawing_requests WHERE id=?`, id);
    if (!row) notFound();
    if (!seg[2] && m === 'PUT') {
      if (!P.create.includes(user.role)) forbid();
      const b = await body(req); const link = str(b.ref_link, 500);
      await simpan(env, id, { job_id: b.job_id ? Number(b.job_id) : null, title: str(b.title, 160) || row.title, jenis: JENIS.includes(b.jenis) ? b.jenis : row.jenis, uraian: str(b.uraian, 3000), needed_date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.needed_date || '')) ? b.needed_date : null, ref_link: /^https?:\/\//i.test(link) ? link : '', history: hist(row, user, 'UBAH') });
      if (row.sent_at) {
        const baru = await one(env, `SELECT * FROM drawing_requests WHERE id=?`, id);
        const job = baru.job_id ? await one(env, `SELECT j.number, o.project FROM jobs j LEFT JOIN opportunities o ON o.id=j.opp_id WHERE j.id=?`, baru.job_id) : null;
        const t = terapkan(baru, { ...(await call(env, '/api/unit/gambar/ubah', { ref: row.number, judul: baru.title, proyek: job ? `${job.number} · ${job.project}` : 'TAJAMA', jenis: baru.jenis, uraian: baru.uraian, tautan: baru.ref_link, tgl_butuh: baru.needed_date || '' })), versi: 0 });
        await simpan(env, id, { ...t, history: hist(baru, user, 'UBAH DI DAARP', '') });
      } else if (b.submit && row.status === 'Draft') await kirim(env, user, await one(env, `SELECT * FROM drawing_requests WHERE id=?`, id));
      await audit(env, user, 'ubah', 'gambar', id, `Permintaan gambar ${row.number} diubah`);
      return json({ ok: true });
    }
    if (!seg[2] && m === 'DELETE') {
      if (!P.create.includes(user.role)) forbid();
      if (row.sent_at) { try { await call(env, '/api/unit/gambar/hapus', { ref: row.number }); } catch (e) { bad(`Belum terhapus: Ruaka Studio gagal dihubungi (${e.message}). Coba lagi.`); } }
      await run(env, `DELETE FROM drawing_requests WHERE id=?`, id);
      await audit(env, user, 'hapus', 'gambar', id, `Permintaan gambar ${row.number} dihapus${row.sent_at ? ' (juga di Ruaka Studio)' : ''}`);
      return json({ ok: true });
    }
    if (seg[2] === 'action' && m === 'POST') {
      const b = await body(req); const a = b.action; const note = str(b.note, 1000);
      if (a === 'submit') { if (!P.create.includes(user.role)) forbid(); if (row.status !== 'Draft') bad('Sudah dikirim'); await kirim(env, user, row); }
      else if (a === 'refresh') { if (!row.sent_at) bad('Belum terkirim ke Ruaka Studio'); const t = terapkan(row, await call(env, '/api/unit/gambar/status', { ref: row.number })); await simpan(env, id, t); }
      else if (a === 'accept' || a === 'revise') {
        if (!P.review.includes(user.role)) forbid('Hanya Head BU / Koordinator Produksi yang menanggapi gambar');
        const nomor = str(b.serah_terima, 60); const stx = (parse(row.daarp, {}).serahTerima || []).find((x) => x.nomor === nomor);
        if (!stx) bad('Paket serah terima tidak ditemukan'); if (stx.status !== 'Dikirim') bad('Paket ini sudah ditanggapi');
        if (a === 'revise' && !note) bad('Tuliskan bagian yang perlu direvisi');
        const t = terapkan(row, await call(env, '/api/unit/gambar/tanggapan', { ref: row.number, serahTerima: nomor, hasil: a === 'accept' ? 'diterima' : 'revisi', catatan: note, oleh: user.name }));
        await simpan(env, id, { ...t, history: hist(row, user, a === 'accept' ? 'GAMBAR DITERIMA' : 'MINTA REVISI', `${nomor}${note ? ': ' + note : ''}`) });
        await audit(env, user, a === 'accept' ? 'terima gambar' : 'minta revisi', 'gambar', id, nomor);
      } else if (a === 'cancel') {
        if (!P.create.includes(user.role)) forbid(); if (['Selesai', 'Ditolak DAARP', 'Dibatalkan'].includes(row.status)) bad('Sudah selesai / dibatalkan');
        if (row.sent_at) { if (!note) bad('Tuliskan alasan pembatalan'); await call(env, '/api/unit/gambar/batal', { ref: row.number, alasan: note }); }
        await simpan(env, id, { status: 'Dibatalkan', history: hist(row, user, 'BATAL', note) });
      } else bad('Aksi tidak dikenal');
      return json({ ok: true });
    }
    notFound();
  }

  async function kirim(env, user, row) {
    const job = row.job_id ? await one(env, `SELECT j.number, o.project, o.client_name AS location FROM jobs j LEFT JOIN opportunities o ON o.id=j.opp_id WHERE j.id=?`, row.job_id) : null;
    const res = await call(env, '/api/unit/gambar', { ref: row.number, judul: row.title, proyek: job ? `${job.number} · ${job.project}` : 'TAJAMA', lokasi: '', jenis: row.jenis, uraian: row.uraian, tautan: row.ref_link, tgl_butuh: row.needed_date || '', pemohon: user.name, kontak: user.phone || '' });
    const t = terapkan(row, res);
    await simpan(env, row.id, { ...t, status: t.status === 'Draft' ? 'Terkirim ke DAARP' : t.status, sent_at: new Date().toISOString(), history: hist(row, user, 'KIRIM KE DAARP', res.nomor || '') });
    await audit(env, user, 'kirim', 'gambar', row.id, `Ke Ruaka Studio ${res.nomor || ''}`);
  }

  // Kabar dari DAARP: POST /api/daarp/status
  async function status(req, env) {
    const secret = String(env.DAARP_KEY || '');
    if (!secret) return json({ ok: false, message: 'Belum tersambung.' }, 401);
    const unit = req.headers.get('x-maw-unit') || '', ts = Number(req.headers.get('x-maw-ts') || 0), sig = String(req.headers.get('x-maw-sig') || '');
    const raw = await req.text();
    if (raw.length > 2000000) return json({ ok: false }, 413);
    if (unit !== 'DAARP' || !ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300 || !safeEq(await hmacHex(secret, `${ts}.${raw}`), sig)) return json({ ok: false, message: 'Tanda tangan tidak sah.' }, 401);
    const s = parse(raw, {}) || {};
    const row = s.ref ? await one(env, `SELECT * FROM drawing_requests WHERE number=?`, String(s.ref)) : null;
    if (!row) return json({ ok: true, ignored: true });
    const t = terapkan(row, s);
    await simpan(env, row.id, s.pesan ? { ...t, history: hist(row, 'Ruaka Studio', 'KABAR RUAKA STUDIO', String(s.pesan).slice(0, 300)) } : t);
    return json({ ok: true });
  }
  return { route, status };
}
