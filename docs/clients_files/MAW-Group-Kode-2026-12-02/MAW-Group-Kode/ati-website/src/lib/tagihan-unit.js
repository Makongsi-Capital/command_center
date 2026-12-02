import { htmlCetakTagihan } from './cetak-tagihan.js';
// Tagihan antar unit MAW Group + kas sederhana — modul bersama Bangun Nusa, ATI, dan DAARP.
//
// Alur: unit penyedia menekan "Tagihkan" pada transaksi → tagihan dikirim ke unit pemesan → unit pemesan
// membayar di menu Keuangan dan melampirkan bukti transfer → pengeluaran (pemesan) dan pemasukan (penyedia)
// langsung tercatat di kas masing-masing. Penyedia masih bisa menolak bukti (kas kedua sisi dibalik)
// atau membatalkan tagihan yang belum dibayar.
//
// Protokol (semua unit sama): POST {unit}/api/tagihan-unit, header x-maw-unit / x-maw-ts / x-maw-sig
// (= hex HMAC-SHA256(kunci pasangan, `${ts}.${body}`); header x-bn-* juga diterima). Isi: { aksi, ... }
//   baru  (penyedia → pemesan)  { nomor, ref_jenis, ref, judul, nominal, keterangan, jatuh_tempo, rekening }
//   batal (penyedia → pemesan)  { nomor, alasan }
//   tolak (penyedia → pemesan)  { nomor, alasan }
//   bayar (pemesan → penyedia)  { nomor, tanggal, nominal, rekening_asal, catatan, bukti:{ nama, tipe, data(base64) } }
//
// Konfigurasi K (per website): { saya, namaSaya, base, html(body)→Response, mitra:{ KODE:{ nama, url(env) (boleh async), kunci(env), binding } },
//   bolehLihat(user), bolehKelola(user), layout({judul,isi,user,aktif}), pesanFlash(url), esc, rupiah, waktu, tanggalWita,
//   setelahDibayar?(env,row), setelahDibalik?(env,row) }

const enc = new TextEncoder();
const JENDELA = 300;
export const MAKS_BUKTI = 1_200_000; // byte
const STATUS_PILL = { Ditagihkan: 'ditagih', Dibayar: 'lunas', 'Bukti ditolak': 'ditolak', Dibatalkan: 'dibatalkan' };
const KATEGORI = ['Antar unit', 'Gaji & upah', 'Operasional', 'Material', 'Peralatan', 'Transport', 'Pendapatan jasa', 'Penjualan', 'Lainnya'];

async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const samaAman = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const jsonRes = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const str = (v, n = 300) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
const bulat = (v) => { const n = Math.round(Number(String(v ?? '').replace(/[^\d-]/g, ''))); return Number.isFinite(n) ? n : 0; };
const tgl = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');

export function keBase64(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function dariBase64(t) { const s = atob(String(t || '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

// Tabel dibuat otomatis (idempoten) — tidak perlu menjalankan SQL manual saat deploy.
let tabelSiap = false;
export async function pastikanTabel(env) {
  if (tabelSiap) return;
  const sql = MIGRASI.split(';').map((x) => x.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').trim()).filter(Boolean);
  await env.DB.batch(sql.map((x) => env.DB.prepare(x)));
  // Kolom tambahan (abaikan galat bila sudah ada)
  try { await env.DB.prepare('ALTER TABLE tu_tagihan ADD COLUMN dicek INTEGER NOT NULL DEFAULT 0').run(); } catch { /* sudah ada */ }
  tabelSiap = true;
}

// ---------- Riwayat aktivitas (dibaca MAW Group: siapa menagih/membayar/menolak/membatalkan) ----------
async function catatLog(env, user, aksi, t, nominal, ket = '') {
  try {
    await env.DB.prepare('INSERT INTO tu_log (aksi, nomor, mitra, nominal, oleh, ket) VALUES (?,?,?,?,?,?)')
      .bind(aksi, String(t.nomor || ''), String(t.unit || ''), Math.round(Number(nominal ?? t.nominal) || 0), String(user?.nama || user?.name || user?.username || 'Sistem').slice(0, 100), String(ket || '').slice(0, 300)).run();
  } catch { /* riwayat tidak boleh menggagalkan transaksi */ }
}
export async function daftarLog(env) {
  await pastikanTabel(env);
  try { return (await env.DB.prepare('SELECT waktu, aksi, nomor, mitra, nominal, oleh, ket FROM tu_log ORDER BY id DESC LIMIT 150').all()).results; } catch { return []; }
}

// ---------- Kirim ke unit lain (langsung; bila gagal disimpan di tu_outbox) ----------
async function panggil(env, K, unit, body) {
  const m = K.mitra[unit];
  const secret = m && String(m.kunci(env) || '');
  if (!secret) throw new Error(`${K.namaSaya} belum tersambung ke ${m?.nama || unit}.`);
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000));
  const headers = { 'content-type': 'application/json', 'x-maw-unit': K.saya, 'x-maw-ts': ts, 'x-maw-sig': await hmacHex(secret, `${ts}.${raw}`) };
  const base = String((await m.url(env)) || '').replace(/\/+$/, '');
  if (!base) throw new Error(`Alamat website ${m.nama} belum diatur.`);
  const svc = m.binding ? env[m.binding] : null;
  let r;
  try { r = svc && typeof svc.fetch === 'function' ? await svc.fetch(base + '/api/tagihan-unit', { method: 'POST', headers, body: raw }) : await fetch(base + '/api/tagihan-unit', { method: 'POST', headers, body: raw, signal: AbortSignal.timeout(20000) }); }
  catch (e) { throw new Error(`${m.nama} tidak dapat dihubungi: ${e?.message || e}`); }
  let d = {}; try { d = await r.json(); } catch { /* kosong */ }
  if (!r.ok || d.ok === false) throw new Error(d.message || `${m.nama} menjawab HTTP ${r.status}`);
  return d;
}
async function kirim(env, K, unit, body) {
  try { await panggil(env, K, unit, body); return { ok: true }; }
  catch (e) {
    await env.DB.prepare('INSERT INTO tu_outbox (tujuan, body, galat) VALUES (?, ?, ?)').bind(unit, JSON.stringify(body), String(e.message || e).slice(0, 300)).run();
    return { ok: false, pesan: String(e.message || e) };
  }
}
export async function prosesOutbox(env, K, batas = 10) {
  await pastikanTabel(env);
  let rows = [];
  try { rows = (await env.DB.prepare('SELECT * FROM tu_outbox WHERE terkirim IS NULL AND percobaan < 30 ORDER BY id LIMIT ?').bind(batas).all()).results; } catch { return; }
  for (const o of rows) {
    try { await panggil(env, K, o.tujuan, JSON.parse(o.body)); await env.DB.prepare("UPDATE tu_outbox SET terkirim = datetime('now'), body = '{}' WHERE id = ?").bind(o.id).run(); }
    catch (e) { await env.DB.prepare('UPDATE tu_outbox SET percobaan = percobaan + 1, galat = ? WHERE id = ?').bind(String(e.message || e).slice(0, 300), o.id).run(); }
  }
}

// ---------- Kas ----------
async function catatKas(env, { tanggal, arah, kategori, uraian, nominal, sumber, sumber_id = null, bukti_id = null, oleh = null }) {
  const r = await env.DB.prepare('INSERT INTO kas (tanggal, arah, kategori, uraian, nominal, sumber, sumber_id, bukti_id, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(tanggal, arah, kategori, str(uraian, 300), nominal, sumber, sumber_id, bukti_id, oleh).run();
  return r.meta.last_row_id;
}
async function simpanBerkas(env, nama, tipe, data) {
  const r = await env.DB.prepare('INSERT INTO tu_berkas (nama, tipe, ukuran, data) VALUES (?,?,?,?)').bind(str(nama, 150) || 'bukti', str(tipe, 80) || 'application/octet-stream', data.byteLength, data).run();
  return r.meta.last_row_id;
}
const tipeAman = (t) => /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/i.test(String(t || ''));

// Ringkasan untuk dashboard Direksi MAW.
export async function ringkasKas(env, bulan) {
  await pastikanTabel(env);
  try {
    const k = await env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN arah='masuk' THEN nominal END),0) AS masuk, COALESCE(SUM(CASE WHEN arah='keluar' THEN nominal END),0) AS keluar,
      COALESCE(SUM(CASE WHEN arah='masuk' AND substr(tanggal,1,7)=? THEN nominal END),0) AS masukBulan, COALESCE(SUM(CASE WHEN arah='keluar' AND substr(tanggal,1,7)=? THEN nominal END),0) AS keluarBulan FROM kas`).bind(bulan, bulan).first();
    const t = await env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN arah='keluar' AND status IN ('Ditagihkan','Bukti ditolak') THEN nominal END),0) AS piutang,
      COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') THEN nominal END),0) AS utang,
      COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' THEN bayar_nominal END),0) AS diterima,
      COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' AND substr(bayar_tanggal,1,7)=? THEN bayar_nominal END),0) AS diterimaBulan,
      COALESCE(SUM(CASE WHEN arah='masuk' AND status='Dibayar' THEN bayar_nominal END),0) AS dibayar,
      COALESCE(SUM(CASE WHEN arah='masuk' AND status='Dibayar' AND substr(bayar_tanggal,1,7)=? THEN bayar_nominal END),0) AS dibayarBulan FROM tu_tagihan`).bind(bulan, bulan).first();
    return { kasMasuk: k.masuk, kasKeluar: k.keluar, kasMasukBulan: k.masukBulan, kasKeluarBulan: k.keluarBulan, piutangAntarUnit: t.piutang, utangAntarUnit: t.utang,
      antarDiterima: t.diterima, antarDiterimaBulan: t.diterimaBulan, antarDibayar: t.dibayar, antarDibayarBulan: t.dibayarBulan };
  } catch { return null; }
}

// Daftar tagihan yang dibuat unit ini (untuk halaman Antar Unit di MAW).
export async function daftarTagihan(env) {
  await pastikanTabel(env);
  try {
    return (await env.DB.prepare(`SELECT nomor, unit, ref_jenis, ref_lokal, judul, nominal, status, jatuh_tempo, bayar_tanggal, bayar_nominal, dicek, substr(dibuat,1,10) AS tanggal
      FROM tu_tagihan WHERE arah='keluar' AND status != 'Dibatalkan' ORDER BY id DESC LIMIT 300`).all()).results;
  } catch { return []; }
}
// Jumlah hal yang perlu ditindaklanjuti Finance: tagihan masuk belum dibayar + pembayaran masuk yang buktinya belum dicek.
export async function hitungPerlu(env, hariIni) {
  await pastikanTabel(env);
  try {
    const r = await env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') THEN 1 END),0) AS bayar,
      COALESCE(SUM(CASE WHEN arah='masuk' AND status IN ('Ditagihkan','Bukti ditolak') AND jatuh_tempo != '' AND jatuh_tempo < ? THEN 1 END),0) AS telat,
      COALESCE(SUM(CASE WHEN arah='keluar' AND status='Dibayar' AND dicek=0 THEN 1 END),0) AS cek,
      COALESCE(SUM(CASE WHEN arah='keluar' AND status IN ('Ditagihkan','Bukti ditolak') AND jatuh_tempo != '' AND jatuh_tempo < ? THEN 1 END),0) AS piutangTelat FROM tu_tagihan`).bind(hariIni, hariIni).first();
    return { ...r, total: r.bayar + r.cek };
  } catch { return { bayar: 0, telat: 0, cek: 0, piutangTelat: 0, total: 0 }; }
}
// Dipakai saat unit pemesan menghapus transaksi: tolak bila sudah ada pembayaran; tagihan yang belum dibayar dibatalkan.
export async function cekHapusTransaksi(env, K, unit, ref, kolom = 'ref') {
  await pastikanTabel(env);
  const col = kolom === 'ref_lokal' ? 'ref_lokal' : 'ref';
  const { results } = await env.DB.prepare(`SELECT * FROM tu_tagihan WHERE arah='keluar' AND unit=? AND ${col}=? AND status != 'Dibatalkan'`).bind(unit, String(ref)).all();
  const lunas = results.filter((t) => t.status === 'Dibayar');
  if (lunas.length) return { blok: true, pesan: `Sudah ada pembayaran (${lunas.map((t) => t.nomor).join(', ')}). Minta ${K.namaSaya} menolak bukti/membatalkan tagihannya dulu.` };
  for (const t of results) {
    await env.DB.prepare("UPDATE tu_tagihan SET status='Dibatalkan', alasan_tolak='Transaksi dihapus pemesan', diubah=datetime('now') WHERE id=?").bind(t.id).run();
    await catatLog(env, { nama: `${K.mitra[unit]?.nama || unit} (hapus transaksi)` }, 'Membatalkan', t, t.nominal, 'Transaksi dihapus pemesan');
    await kirim(env, K, unit, { aksi: 'batal', nomor: t.nomor, alasan: 'Transaksi dihapus' });
  }
  return { blok: false, dibatalkan: results.length };
}

// ---------- API masuk ----------
export async function terimaApi(env, request, K) {
  await pastikanTabel(env);
  const h = (n) => request.headers.get(`x-maw-${n}`) ?? request.headers.get(`x-bn-${n}`) ?? '';
  const unit = String(h('unit')).toUpperCase(), ts = Number(h('ts') || 0), sig = String(h('sig'));
  const m = K.mitra[unit];
  const secret = m ? String(m.kunci(env) || '') : '';
  if (!secret) return jsonRes({ ok: false, message: 'Unit belum tersambung.' }, 401);
  const raw = await request.text();
  if (raw.length > 2_500_000) return jsonRes({ ok: false, message: 'Terlalu besar.' }, 413);
  if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > JENDELA || !samaAman(await hmacHex(secret, `${ts}.${raw}`), sig)) return jsonRes({ ok: false, message: 'Tanda tangan tidak sah.' }, 401);
  let b; try { b = JSON.parse(raw || '{}'); } catch { return jsonRes({ ok: false, message: 'Isi bukan JSON.' }, 400); }
  const nomor = str(b.nomor, 60);
  if (!nomor) return jsonRes({ ok: false, message: 'Nomor tagihan kosong.' }, 400);
  const aksi = String(b.aksi || '');

  if (aksi === 'baru') {
    const nominal = bulat(b.nominal);
    if (nominal <= 0) return jsonRes({ ok: false, message: 'Nominal tidak valid.' }, 400);
    const ada = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='masuk' AND unit=? AND nomor=?").bind(unit, nomor).first();
    if (ada && ada.status === 'Dibayar') return jsonRes({ ok: true, status: ada.status });
    await env.DB.prepare(`INSERT INTO tu_tagihan (arah, nomor, unit, ref_jenis, ref, judul, nominal, keterangan, jatuh_tempo, rekening, status)
      VALUES ('masuk',?,?,?,?,?,?,?,?,?,'Ditagihkan') ON CONFLICT(arah, unit, nomor) DO UPDATE SET ref_jenis=excluded.ref_jenis, ref=excluded.ref, judul=excluded.judul,
      nominal=excluded.nominal, keterangan=excluded.keterangan, jatuh_tempo=excluded.jatuh_tempo, rekening=excluded.rekening, status='Ditagihkan', diubah=datetime('now')`)
      .bind(nomor, unit, str(b.ref_jenis, 30), str(b.ref, 80), str(b.judul, 200), nominal, str(b.keterangan, 1000), tgl(b.jatuh_tempo), str(b.rekening, 300)).run();
    return jsonRes({ ok: true, status: 'Ditagihkan' });
  }
  if (aksi === 'batal' || aksi === 'tolak') {
    const t = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='masuk' AND unit=? AND nomor=?").bind(unit, nomor).first();
    if (!t) return jsonRes({ ok: true, ignored: true });
    if (t.kas_id) await env.DB.prepare('DELETE FROM kas WHERE id = ?').bind(t.kas_id).run();
    const st = aksi === 'batal' ? 'Dibatalkan' : 'Bukti ditolak';
    await env.DB.prepare("UPDATE tu_tagihan SET status=?, alasan_tolak=?, kas_id=NULL, diubah=datetime('now') WHERE id=?").bind(st, str(b.alasan, 500), t.id).run();
    return jsonRes({ ok: true, status: st });
  }
  if (aksi === 'bayar') {
    const t = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='keluar' AND unit=? AND nomor=?").bind(unit, nomor).first();
    if (!t) return jsonRes({ ok: false, message: `Tagihan ${nomor} tidak ditemukan di ${K.namaSaya}.` }, 404);
    if (t.status === 'Dibatalkan') return jsonRes({ ok: false, message: 'Tagihan sudah dibatalkan penagih.' }, 409);
    if (t.status === 'Dibayar') return jsonRes({ ok: true, status: 'Dibayar' });
    const nominal = bulat(b.nominal) || t.nominal, tanggal = tgl(b.tanggal) || K.tanggalWita();
    let buktiId = null;
    if (b.bukti?.data) {
      const data = dariBase64(b.bukti.data);
      if (data.byteLength > MAKS_BUKTI * 1.05) return jsonRes({ ok: false, message: 'Bukti terlalu besar.' }, 413);
      buktiId = await simpanBerkas(env, b.bukti.nama, tipeAman(b.bukti.tipe) ? b.bukti.tipe : 'application/octet-stream', data);
    }
    const kasId = await catatKas(env, { tanggal, arah: 'masuk', kategori: 'Antar unit', uraian: `Pembayaran ${t.nomor} dari ${K.mitra[unit].nama} — ${t.judul}`, nominal, sumber: 'tagihan_unit', sumber_id: t.id, bukti_id: buktiId });
    await env.DB.prepare(`UPDATE tu_tagihan SET status='Dibayar', dicek=0, bayar_tanggal=?, bayar_nominal=?, rekening_asal=?, catatan_bayar=?, bukti_id=?, kas_id=?, alasan_tolak='', diubah=datetime('now') WHERE id=?`)
      .bind(tanggal, nominal, str(b.rekening_asal, 200), str(b.catatan, 500), buktiId, kasId, t.id).run();
    if (K.setelahDibayar) await K.setelahDibayar(env, { ...t, bayar_tanggal: tanggal, bayar_nominal: nominal, catatan_bayar: str(b.catatan, 500) });
    return jsonRes({ ok: true, status: 'Dibayar' });
  }
  return jsonRes({ ok: false, message: 'Aksi tidak dikenal.' }, 400);
}

// ---------- Halaman & aksi (dipanggil router; hasil null = bukan rute modul ini) ----------
export async function rute(env, user, request, url, p, K) {
  const B = K.base + '/keuangan';
  if (!(p === B || p.startsWith(B + '/'))) return null;
  if (!K.bolehLihat(user)) return new Response('Anda tidak punya akses ke Keuangan.', { status: 403 });
  await pastikanTabel(env);
  const G = request.method === 'GET', P = request.method === 'POST';
  const kelola = K.bolehKelola(user);
  let r;
  if (G && p === B) return halaman(env, user, url, K);
  if (G && (r = p.match(/\/bukti\/(\d+)$/))) {
    const f = await env.DB.prepare('SELECT nama, tipe, data FROM tu_berkas WHERE id = ?').bind(Number(r[1])).first();
    if (!f) return new Response('Tidak ditemukan', { status: 404 });
    return new Response(f.data, { headers: { 'content-type': tipeAman(f.tipe) ? f.tipe : 'application/octet-stream', 'content-disposition': `inline; filename="${String(f.nama).replace(/[^\w.\- ]/g, '_')}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
  }
  if (G && (r = p.match(/\/tagihan\/(\d+)\/cetak$/))) {
    const t = await env.DB.prepare('SELECT * FROM tu_tagihan WHERE id = ?').bind(Number(r[1])).first();
    if (!t) return new Response('Tidak ditemukan', { status: 404 });
    const kami = K.namaUnit || K.saya, mitra = String(K.mitra[t.unit]?.nama || t.unit).replace(/\s*\(KENDALI\)/, '');
    return new Response(htmlCetakTagihan({ nomor: t.nomor, dari: t.arah === 'keluar' ? kami : mitra, ke: t.arah === 'keluar' ? mitra : kami, tanggal: String(t.dibuat || '').slice(0, 10), judul: t.judul,
      ref: t.ref_lokal || '', keterangan: t.keterangan, nominal: t.nominal, jatuhTempo: t.jatuh_tempo, rekening: t.rekening, status: t.status, bayarTanggal: t.bayar_tanggal, bayarNominal: t.bayar_nominal,
      rekeningAsal: t.rekening_asal, logo: t.arah === 'keluar' && K.logoUrl ? K.logoUrl : '' }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
  }
  if (!P) return null;
  if (!kelola) return ke(B, 'err', 'Hanya Finance/pimpinan yang dapat mengelola keuangan.');
  if (p === B + '/tagihan') return buat(env, user, request, K);
  if ((r = p.match(/\/tagihan\/(\d+)\/(bayar|tolak|batal)$/))) return ({ bayar, tolak, batal })[r[2]](env, user, Number(r[1]), request, K);
  if ((r = p.match(/\/tagihan\/(\d+)\/sesuai$/))) {
    await env.DB.prepare("UPDATE tu_tagihan SET dicek=1, diubah=datetime('now') WHERE id=? AND arah='keluar' AND status='Dibayar'").bind(Number(r[1])).run();
    { const t = await env.DB.prepare('SELECT * FROM tu_tagihan WHERE id=?').bind(Number(r[1])).first(); if (t) await catatLog(env, user, 'Bukti sesuai', t, t.bayar_nominal); }
    return ke(B, 'ok', 'Bukti pembayaran dikonfirmasi sesuai.');
  }
  if (p === B + '/kas') return kasManual(env, user, request, K);
  if ((r = p.match(/\/kas\/(\d+)\/hapus$/))) {
    await env.DB.prepare("DELETE FROM kas WHERE id = ? AND sumber = 'manual'").bind(Number(r[1])).run();
    return ke(B, 'ok', 'Catatan kas dihapus.');
  }
  if (p === B + '/rekening') {
    const v = str((await request.formData()).get('rekening'), 300);
    await env.DB.prepare("INSERT INTO pengaturan (kunci, nilai) VALUES ('rekening_tagihan', ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai").bind(v).run();
    return ke(B, 'ok', 'Rekening penerimaan disimpan.');
  }
  return null;
}

const ke = (path, jenis, pesan) => new Response(null, { status: 303, headers: { location: `${path}${path.includes('?') ? '&' : '?'}${jenis}=${encodeURIComponent(pesan)}` } });
const kembaliAman = (v, def) => (/^\/[a-z]/.test(String(v || '')) && !String(v).startsWith('//') ? String(v) : def);
async function nomorBaru(env, K) {
  const ym = K.tanggalWita().slice(2, 7).replace('-', '');
  const aw = K.awalan || K.saya; // awalan nomor (mis. Ruaka Studio memakai RS; kode unit tetap DAARP)
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM tu_tagihan WHERE arah='keluar' AND nomor LIKE ?").bind(`TG-${aw}-${ym}-%`).first()).n + 1;
  return `TG-${aw}-${ym}-${String(n).padStart(3, '0')}`;
}

async function buat(env, user, request, K) {
  const f = await request.formData();
  const kembali = kembaliAman(f.get('kembali'), K.base + '/keuangan');
  const unit = String(f.get('unit') || '').toUpperCase();
  if (!K.mitra[unit]) return ke(kembali, 'err', 'Unit tujuan tidak dikenal.');
  const nominal = bulat(f.get('nominal'));
  if (nominal <= 0) return ke(kembali, 'err', 'Isi nominal tagihan.');
  const rek = (await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci='rekening_tagihan'").first())?.nilai || '';
  const t = { nomor: await nomorBaru(env, K), unit, ref_jenis: str(f.get('ref_jenis'), 30), ref: str(f.get('ref'), 80), ref_lokal: str(f.get('ref_lokal'), 80), judul: str(f.get('judul'), 200) || 'Tagihan', nominal, keterangan: str(f.get('keterangan'), 1000), jatuh_tempo: tgl(f.get('jatuh_tempo')), rekening: rek };
  await env.DB.prepare(`INSERT INTO tu_tagihan (arah, nomor, unit, ref_jenis, ref, ref_lokal, judul, nominal, keterangan, jatuh_tempo, rekening, status, dibuat_oleh) VALUES ('keluar',?,?,?,?,?,?,?,?,?,?,'Ditagihkan',?)`)
    .bind(t.nomor, unit, t.ref_jenis, t.ref, t.ref_lokal, t.judul, nominal, t.keterangan, t.jatuh_tempo, rek, user.id).run();
  await catatLog(env, user, 'Menagih', t, nominal, t.judul);
  const k = await kirim(env, K, unit, { aksi: 'baru', nomor: t.nomor, ref_jenis: t.ref_jenis, ref: t.ref, judul: t.judul, nominal, keterangan: t.keterangan, jatuh_tempo: t.jatuh_tempo, rekening: rek });
  return ke(kembali, k.ok ? 'ok' : 'err', k.ok ? `Tagihan ${t.nomor} dikirim ke ${K.mitra[unit].nama}.` : `Tagihan ${t.nomor} tersimpan, tetapi belum terkirim (${k.pesan}). Akan dicoba ulang otomatis.`);
}

async function bayar(env, user, id, request, K) {
  const B = K.base + '/keuangan';
  const t = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE id=? AND arah='masuk'").bind(id).first();
  if (!t) return ke(B, 'err', 'Tagihan tidak ditemukan.');
  if (!['Ditagihkan', 'Bukti ditolak'].includes(t.status)) return ke(B, 'err', 'Tagihan ini tidak menunggu pembayaran.');
  const f = await request.formData();
  const file = f.get('bukti');
  if (!file || typeof file === 'string' || !file.size) return ke(B, 'err', 'Lampirkan bukti transfer.');
  if (file.size > MAKS_BUKTI) return ke(B, 'err', 'Bukti transfer maksimal 1,2 MB (foto otomatis diperkecil bila browser mendukung; atau unggah PDF/foto layar).');
  if (!tipeAman(file.type)) return ke(B, 'err', 'Bukti harus berupa foto (JPG/PNG/WebP) atau PDF.');
  const data = new Uint8Array(await file.arrayBuffer());
  const nominal = bulat(f.get('nominal')) || t.nominal, tanggal = tgl(f.get('tanggal')) || K.tanggalWita();
  const rekAsal = str(f.get('rekening_asal'), 200), catatan = str(f.get('catatan'), 500);
  const buktiId = await simpanBerkas(env, file.name, file.type, data);
  const kasId = await catatKas(env, { tanggal, arah: 'keluar', kategori: 'Antar unit', uraian: `Bayar ${t.nomor} ke ${K.mitra[t.unit]?.nama || t.unit} — ${t.judul}`, nominal, sumber: 'tagihan_unit', sumber_id: t.id, bukti_id: buktiId, oleh: user.id });
  await env.DB.prepare(`UPDATE tu_tagihan SET status='Dibayar', bayar_tanggal=?, bayar_nominal=?, rekening_asal=?, catatan_bayar=?, bukti_id=?, kas_id=?, alasan_tolak='', diubah=datetime('now') WHERE id=?`)
    .bind(tanggal, nominal, rekAsal, catatan, buktiId, kasId, id).run();
  await catatLog(env, user, 'Membayar', t, nominal, t.judul);
  const k = await kirim(env, K, t.unit, { aksi: 'bayar', nomor: t.nomor, tanggal, nominal, rekening_asal: rekAsal, catatan, bukti: { nama: file.name, tipe: file.type, data: keBase64(data) } });
  return ke(B, 'ok', `Pembayaran ${t.nomor} tercatat${k.ok ? ` dan diterima ${K.mitra[t.unit]?.nama || t.unit}` : ` (pemberitahuan ke ${K.mitra[t.unit]?.nama || t.unit} dicoba ulang otomatis)`}.`);
}

async function tolak(env, user, id, request, K) {
  const B = K.base + '/keuangan';
  const t = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE id=? AND arah='keluar'").bind(id).first();
  if (!t || t.status !== 'Dibayar') return ke(B, 'err', 'Hanya tagihan yang sudah dibayar yang buktinya bisa ditolak.');
  const alasan = str((await request.formData()).get('alasan'), 500) || 'Bukti tidak sesuai';
  if (t.kas_id) await env.DB.prepare('DELETE FROM kas WHERE id = ?').bind(t.kas_id).run();
  await env.DB.prepare("UPDATE tu_tagihan SET status='Bukti ditolak', alasan_tolak=?, kas_id=NULL, diubah=datetime('now') WHERE id=?").bind(alasan, id).run();
  if (K.setelahDibalik) await K.setelahDibalik(env, t);
  await catatLog(env, user, 'Menolak bukti', t, t.bayar_nominal, alasan);
  const k = await kirim(env, K, t.unit, { aksi: 'tolak', nomor: t.nomor, alasan });
  return ke(B, 'ok', `Bukti ${t.nomor} ditolak; pemasukan dibatalkan${k.ok ? '' : ' (pemberitahuan dicoba ulang otomatis)'}.`);
}

async function batal(env, user, id, request, K) {
  const B = K.base + '/keuangan';
  const t = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE id=? AND arah='keluar'").bind(id).first();
  if (!t || !['Ditagihkan', 'Bukti ditolak'].includes(t.status)) return ke(B, 'err', 'Tagihan yang sudah dibayar tidak bisa dibatalkan (tolak buktinya dulu).');
  const alasan = str((await request.formData()).get('alasan'), 500);
  await env.DB.prepare("UPDATE tu_tagihan SET status='Dibatalkan', alasan_tolak=?, diubah=datetime('now') WHERE id=?").bind(alasan, id).run();
  await catatLog(env, user, 'Membatalkan', t, t.nominal, alasan);
  const k = await kirim(env, K, t.unit, { aksi: 'batal', nomor: t.nomor, alasan });
  return ke(B, 'ok', `Tagihan ${t.nomor} dibatalkan${k.ok ? '' : ' (pemberitahuan dicoba ulang otomatis)'}.`);
}

async function kasManual(env, user, request, K) {
  const B = K.base + '/keuangan';
  const f = await request.formData();
  const nominal = bulat(f.get('nominal')), arah = f.get('arah') === 'masuk' ? 'masuk' : 'keluar';
  if (nominal <= 0) return ke(B, 'err', 'Isi nominal.');
  let buktiId = null; const file = f.get('bukti');
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > MAKS_BUKTI || !tipeAman(file.type)) return ke(B, 'err', 'Bukti harus foto/PDF maksimal 1,2 MB.');
    buktiId = await simpanBerkas(env, file.name, file.type, new Uint8Array(await file.arrayBuffer()));
  }
  const kat = KATEGORI.includes(String(f.get('kategori'))) ? String(f.get('kategori')) : 'Lainnya';
  await catatKas(env, { tanggal: tgl(f.get('tanggal')) || K.tanggalWita(), arah, kategori: kat, uraian: str(f.get('uraian'), 300), nominal, sumber: 'manual', bukti_id: buktiId, oleh: user.id });
  return ke(B, 'ok', 'Kas tercatat.');
}

// Skrip kecil (dilayani /tu.js): memperkecil foto bukti sebelum diunggah.
export const SKRIP = `document.addEventListener('change',async function(e){var i=e.target;if(!i.matches||!i.matches('input[type=file][data-kompres]'))return;var f=i.files&&i.files[0];if(!f||!/^image\\//.test(f.type)||f.size<900000||!window.DataTransfer)return;try{var b=await createImageBitmap(f);var s=Math.min(1,1600/Math.max(b.width,b.height));var c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);var bl=await new Promise(function(r){c.toBlob(r,'image/jpeg',0.82)});if(!bl)return;var d=new DataTransfer();d.items.add(new File([bl],f.name.replace(/\\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));i.files=d.files;}catch(x){}});`;
export const skripRespon = () => new Response(SKRIP, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

// ---------- Tampilan ----------
function pill(K, s) { return `<span class="pill ${STATUS_PILL[s] || ''}">${K.esc(s)}</span>`; }

function formBayar(K, t) {
  const B = K.base + '/keuangan';
  return `<details><summary>Bayar &amp; lampirkan bukti</summary>
    <form method="post" action="${B}/tagihan/${t.id}/bayar" enctype="multipart/form-data" style="margin-top:10px">
      ${t.rekening ? `<p class="small">Transfer ke: <b>${K.esc(t.rekening)}</b></p>` : ''}
      <div class="row"><div class="f" style="flex:1;min-width:140px"><label>Tanggal bayar</label><input type="date" name="tanggal" value="${K.tanggalWita()}" required></div>
      <div class="f" style="flex:1;min-width:140px"><label>Nominal</label><input name="nominal" inputmode="numeric" value="${t.nominal}" required></div></div>
      <div class="f"><label>Dari rekening</label><input name="rekening_asal" maxlength="200" placeholder="Bank – no. rekening – atas nama"></div>
      <div class="f"><label>Bukti transfer (foto/PDF)</label><input type="file" name="bukti" accept="image/*,application/pdf" data-kompres required></div>
      <div class="f"><label>Catatan</label><input name="catatan" maxlength="500"></div>
      <button class="btn sm">Bayar &amp; catat pengeluaran</button></form></details>`;
}

async function halaman(env, user, url, K) {
  const B = K.base + '/keuangan', e = K.esc, rp = K.rupiah;
  const kelola = K.bolehKelola(user);
  const bulan = K.tanggalWita().slice(0, 7);
  const rk = (await ringkasKas(env, bulan)) || {};
  const { results: masuk } = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='masuk' ORDER BY CASE WHEN status IN ('Ditagihkan','Bukti ditolak') THEN 0 ELSE 1 END, id DESC LIMIT 100").all();
  const { results: keluar } = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='keluar' ORDER BY CASE WHEN status='Dibayar' AND dicek=0 THEN 0 ELSE 1 END, id DESC LIMIT 100").all();
  const { results: kas } = await env.DB.prepare('SELECT * FROM kas ORDER BY tanggal DESC, id DESC LIMIT 100').all();
  const rek = (await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci='rekening_tagihan'").first())?.nilai || '';
  const nm = (u) => e(K.mitra[u]?.nama || u);
  const bukti = (id) => (id ? `<a href="${B}/bukti/${id}" target="_blank" rel="noopener">Lihat bukti</a>` : '');
  const kami = K.namaUnit || K.namaSaya;
  const wa = (teks) => `<a class="small" href="https://wa.me/?text=${encodeURIComponent(teks)}" target="_blank" rel="noopener" title="Pilih kontak WhatsApp lalu kirim">Kabari via WA</a>`;
  const waTagih = (t) => wa(`Yth. Finance ${String(K.mitra[t.unit]?.nama || t.unit).replace(/\s*\(KENDALI\)/, '')},\n${kami} menagih *${t.nomor}* — ${t.judul}\nNominal: ${rp(t.nominal)}${t.jatuh_tempo ? `\nJatuh tempo: ${t.jatuh_tempo}${telat(t) ? ' (sudah lewat)' : ''}` : ''}${t.rekening ? `\nTransfer ke: ${t.rekening}` : ''}${t.status === 'Bukti ditolak' ? `\nBukti sebelumnya ditolak: ${t.alasan_tolak || '-'}` : ''}\nMohon dibayar lewat menu Keuangan di website Anda dengan melampirkan bukti transfer. Terima kasih.`);
  const waBayar = (t) => wa(`Yth. ${K.mitra[t.unit]?.nama || t.unit},\n${kami} sudah membayar *${t.nomor}* — ${t.judul}\nNominal: ${rp(t.bayar_nominal || t.nominal)} pada ${t.bayar_tanggal || '-'}.\nBukti transfer sudah terlampir di menu Keuangan; mohon dicek. Terima kasih.`);
  const cetak = (t) => (t.status === 'Dibatalkan' ? '' : `<a class="small" href="${B}/tagihan/${t.id}/cetak" target="_blank" rel="noopener">${t.status === 'Dibayar' ? 'Kwitansi' : 'Invoice'}</a>`);
  const hariIni = K.tanggalWita();
  const telat = (t) => ['Ditagihkan', 'Bukti ditolak'].includes(t.status) && t.jatuh_tempo && t.jatuh_tempo < hariIni;
  const tempo = (t) => (t.jatuh_tempo ? (telat(t) ? `<b style="color:#9b2c1f">${e(t.jatuh_tempo)}<br><span class="small">lewat jatuh tempo</span></b>` : e(t.jatuh_tempo)) : '-');
  const perlu = await hitungPerlu(env, hariIni);
  const banner = perlu.total || perlu.piutangTelat ? `<div class="card" style="border-left:4px solid #C0651C;margin-bottom:16px"><h3 style="margin-top:0">Perlu tindakan</h3><ul style="margin:0;padding-left:18px">
    ${perlu.bayar ? `<li><b>${perlu.bayar}</b> tagihan dari unit lain menunggu dibayar${perlu.telat ? ` — <b style="color:#9b2c1f">${perlu.telat} lewat jatuh tempo</b>` : ''}.</li>` : ''}
    ${perlu.cek ? `<li><b>${perlu.cek}</b> pembayaran masuk menunggu dicek buktinya (tekan <b>Bukti sesuai</b> atau <b>Tolak bukti</b>).</li>` : ''}
    ${perlu.piutangTelat ? `<li><b>${perlu.piutangTelat}</b> tagihan Anda ke unit lain sudah lewat jatuh tempo.</li>` : ''}</ul></div>` : '';
  const isi = `${K.pesanFlash(url)}<script src="/tu.js" defer></script>${banner}
  <div class="kpis">
    <div class="kpi"><b>${rp(rk.kasMasukBulan || 0)}</b><span class="muted">Kas masuk bulan ini</span></div>
    <div class="kpi"><b>${rp(rk.kasKeluarBulan || 0)}</b><span class="muted">Kas keluar bulan ini</span></div>
    <div class="kpi"><b>${rp(rk.utangAntarUnit || 0)}</b><span class="muted">Tagihan masuk belum dibayar</span></div>
    <div class="kpi"><b>${rp(rk.piutangAntarUnit || 0)}</b><span class="muted">Tagihan ke unit belum dibayar</span></div>
  </div>
  <div class="card"><h3>Tagihan masuk dari unit lain</h3>
    ${masuk.length ? `<div class="tablewrap"><table><tr><th>Tagihan</th><th>Dari</th><th class="r">Nominal</th><th>Jatuh tempo</th><th>Status</th><th></th></tr>${masuk.map((t) => `<tr>
      <td><b>${e(t.nomor)}</b><br><span class="small">${e(t.judul)}${t.keterangan ? ` — ${e(t.keterangan)}` : ''}</span></td><td>${nm(t.unit)}</td><td class="r">${rp(t.nominal)}</td><td>${tempo(t)}</td>
      <td>${pill(K, t.status)}${t.alasan_tolak ? `<br><span class="small">${e(t.alasan_tolak)}</span>` : ''}${t.status === 'Dibayar' ? `<br><span class="small">${e(t.bayar_tanggal || '')} · ${rp(t.bayar_nominal)}</span>` : ''}</td>
      <td>${['Ditagihkan', 'Bukti ditolak'].includes(t.status) && kelola ? formBayar(K, t) : bukti(t.bukti_id)} ${cetak(t)}${t.status === 'Dibayar' ? ' · ' + waBayar(t) : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Belum ada tagihan dari unit lain.</p>'}
  </div>
  <div class="card" style="margin-top:16px"><h3>Tagihan ke unit lain</h3>
    <p class="small muted">Dibuat dari tombol <b>Tagihkan</b> di halaman transaksi (order, permintaan, dll.).</p>
    ${keluar.length ? `<div class="tablewrap"><table><tr><th>Tagihan</th><th>Kepada</th><th class="r">Nominal</th><th>Jatuh tempo</th><th>Status</th><th></th></tr>${keluar.map((t) => `<tr>
      <td><b>${e(t.nomor)}</b><br><span class="small">${e(t.judul)}${t.ref_lokal ? ` · ${e(t.ref_lokal)}` : ''}</span></td><td>${nm(t.unit)}</td><td class="r">${rp(t.nominal)}</td><td>${tempo(t)}</td>
      <td>${pill(K, t.status)}${t.status === 'Dibayar' && !t.dicek ? ' <span class="pill ditagih">Bukti belum dicek</span>' : ''}${t.status === 'Dibayar' ? `<br><span class="small">${e(t.bayar_tanggal || '')} · ${rp(t.bayar_nominal)}${t.rekening_asal ? ` · ${e(t.rekening_asal)}` : ''}</span>` : ''}${t.alasan_tolak ? `<br><span class="small">${e(t.alasan_tolak)}</span>` : ''}</td>
      <td>${bukti(t.bukti_id)} ${cetak(t)}${['Ditagihkan', 'Bukti ditolak'].includes(t.status) ? ' · ' + waTagih(t) : ''}${kelola && t.status === 'Dibayar' && !t.dicek ? `<form method="post" action="${B}/tagihan/${t.id}/sesuai" style="margin:6px 0"><button class="btn sm">Bukti sesuai</button></form>` : ''}${kelola && t.status === 'Dibayar' ? `<details><summary>Tolak bukti</summary><form method="post" action="${B}/tagihan/${t.id}/tolak"><input name="alasan" placeholder="Alasan" maxlength="500" required><button class="btn sm danger" style="margin-top:6px">Tolak bukti</button></form></details>` : ''}
        ${kelola && ['Ditagihkan', 'Bukti ditolak'].includes(t.status) ? `<form method="post" action="${B}/tagihan/${t.id}/batal"><button class="btn sm ghost">Batalkan</button></form>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Belum ada tagihan.</p>'}
  </div>
  <div class="card" style="margin-top:16px"><h3>Kas</h3>
    ${kelola ? `<details><summary>Catat kas manual</summary><form method="post" action="${B}/kas" enctype="multipart/form-data" style="margin-top:10px">
      <div class="row"><div class="f" style="flex:1;min-width:130px"><label>Tanggal</label><input type="date" name="tanggal" value="${K.tanggalWita()}"></div>
      <div class="f" style="flex:1;min-width:130px"><label>Arah</label><select name="arah"><option value="masuk">Masuk</option><option value="keluar">Keluar</option></select></div>
      <div class="f" style="flex:1;min-width:130px"><label>Kategori</label><select name="kategori">${KATEGORI.map((k) => `<option>${k}</option>`).join('')}</select></div>
      <div class="f" style="flex:1;min-width:130px"><label>Nominal</label><input name="nominal" inputmode="numeric" required></div></div>
      <div class="f"><label>Uraian</label><input name="uraian" maxlength="300"></div>
      <div class="f"><label>Bukti (opsional)</label><input type="file" name="bukti" accept="image/*,application/pdf" data-kompres></div>
      <button class="btn sm">Simpan</button></form></details>` : ''}
    ${kas.length ? `<div class="tablewrap"><table><tr><th>Tanggal</th><th>Uraian</th><th>Kategori</th><th class="r">Masuk</th><th class="r">Keluar</th><th></th></tr>${kas.map((k) => `<tr>
      <td>${e(k.tanggal)}</td><td>${e(k.uraian || '-')}</td><td>${e(k.kategori)}</td><td class="r">${k.arah === 'masuk' ? rp(k.nominal) : ''}</td><td class="r">${k.arah === 'keluar' ? rp(k.nominal) : ''}</td>
      <td>${bukti(k.bukti_id)}${kelola && k.sumber === 'manual' ? `<form method="post" action="${B}/kas/${k.id}/hapus" style="display:inline"><button class="btn sm ghost">Hapus</button></form>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Belum ada catatan kas.</p>'}
  </div>
  ${kelola ? `<div class="card" id="rekening" style="margin-top:16px${rek ? '' : ';border-left:4px solid #9b2c1f'}"><h3>Rekening penerimaan</h3><p class="small ${rek ? 'muted' : ''}" ${rek ? '' : 'style="color:#9b2c1f"'}>${rek ? 'Dicantumkan di setiap tagihan yang dikirim ke unit lain.' : 'Belum diisi — isi dulu agar unit yang ditagih tahu harus transfer ke mana.'}</p>
    <form method="post" action="${B}/rekening" class="row"><input name="rekening" value="${e(rek)}" maxlength="300" placeholder="Bank – no. rekening – atas nama" style="flex:1;min-width:220px"><button class="btn sm">Simpan</button></form></div>` : ''}`;
  return K.html(K.layout({ judul: 'Keuangan', isi, user, aktif: B }));
}

// Kartu "Tagihan" untuk halaman transaksi: daftar tagihan untuk transaksi itu + formulir Tagihkan.
// o = { unit, ref_jenis, ref, ref_lokal, judul, nominal, kembali }
export async function kartuTagihkan(env, user, K, o) {
  await pastikanTabel(env);
  if (!K.bolehLihat(user) || !K.mitra[o.unit]) return '';
  const e = K.esc, rp = K.rupiah, B = K.base + '/keuangan';
  const { results } = await env.DB.prepare("SELECT * FROM tu_tagihan WHERE arah='keluar' AND unit=? AND ref=? ORDER BY id").bind(o.unit, String(o.ref)).all();
  const aktif = results.filter((t) => t.status !== 'Dibatalkan');
  const total = aktif.reduce((s, t) => s + t.nominal, 0), dibayar = aktif.filter((t) => t.status === 'Dibayar').reduce((s, t) => s + t.nominal, 0);
  const sisa = Math.max(0, (o.nominal || 0) - total);
  const rekKosong = !((await env.DB.prepare("SELECT nilai FROM pengaturan WHERE kunci='rekening_tagihan'").first())?.nilai || '').trim();
  return `<div class="card" style="margin-top:16px"><h3>Tagihan ke ${e(K.mitra[o.unit].nama)}</h3>
    ${results.length ? `<table><tr><th>No.</th><th class="r">Nominal</th><th>Status</th><th></th></tr>${results.map((t) => `<tr><td>${e(t.nomor)}<br><span class="small">${e(t.judul)}</span></td><td class="r">${rp(t.nominal)}</td><td>${pill(K, t.status)}</td><td>${t.bukti_id ? `<a href="${B}/bukti/${t.bukti_id}" target="_blank" rel="noopener">Bukti</a>` : ''}</td></tr>`).join('')}
      <tr><th>Ditagihkan</th><th class="r">${rp(total)}</th><th colspan="2">dibayar ${rp(dibayar)}</th></tr></table>` : '<p class="muted">Belum ditagihkan.</p>'}
    ${K.bolehKelola(user) ? `<details${results.length ? '' : ' open'}><summary>Tagihkan</summary><form method="post" action="${B}/tagihan" style="margin-top:10px">
      <input type="hidden" name="unit" value="${e(o.unit)}"><input type="hidden" name="ref_jenis" value="${e(o.ref_jenis)}"><input type="hidden" name="ref" value="${e(o.ref)}">
      <input type="hidden" name="ref_lokal" value="${e(o.ref_lokal || '')}"><input type="hidden" name="kembali" value="${e(o.kembali)}">
      <div class="f"><label>Judul</label><input name="judul" value="${e(o.judul || '')}" maxlength="200" required></div>
      <div class="row"><div class="f" style="flex:1;min-width:140px"><label>Nominal</label><input name="nominal" inputmode="numeric" value="${sisa || ''}" required></div>
      <div class="f" style="flex:1;min-width:140px"><label>Jatuh tempo</label><input type="date" name="jatuh_tempo"></div></div>
      <div class="f"><label>Keterangan (mis. termin 1 dari 2)</label><input name="keterangan" maxlength="1000"></div>
      ${rekKosong ? `<p class="small" style="color:#9b2c1f;margin:6px 0">Rekening penerimaan belum diisi — unit ${e(K.mitra[o.unit].nama)} tidak tahu harus transfer ke mana. <a href="${B}#rekening">Isi di menu Keuangan</a>.</p>` : ''}
      <button class="btn sm">Tagihkan ke ${e(K.mitra[o.unit].nama)}</button></form></details>` : ''}
  </div>`;
}

export const MIGRASI = `-- Tagihan antar unit MAW Group + kas sederhana (modul bersama).
CREATE TABLE IF NOT EXISTS tu_tagihan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  arah TEXT NOT NULL CHECK (arah IN ('keluar','masuk')),
  nomor TEXT NOT NULL,
  unit TEXT NOT NULL,
  ref_jenis TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL DEFAULT '',
  ref_lokal TEXT NOT NULL DEFAULT '',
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
CREATE INDEX IF NOT EXISTS idx_tu_ref ON tu_tagihan(unit, ref);
CREATE TABLE IF NOT EXISTS tu_berkas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL DEFAULT '',
  tipe TEXT NOT NULL DEFAULT '',
  ukuran INTEGER NOT NULL DEFAULT 0,
  data BLOB,
  dibuat TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS kas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tanggal TEXT NOT NULL,
  arah TEXT NOT NULL CHECK (arah IN ('masuk','keluar')),
  kategori TEXT NOT NULL DEFAULT '',
  uraian TEXT NOT NULL DEFAULT '',
  nominal INTEGER NOT NULL CHECK (nominal > 0),
  sumber TEXT NOT NULL DEFAULT 'manual',
  sumber_id INTEGER,
  bukti_id INTEGER,
  dibuat_oleh INTEGER,
  dibuat TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kas_tanggal ON kas(tanggal);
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
INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES ('rekening_tagihan', '');
`;
