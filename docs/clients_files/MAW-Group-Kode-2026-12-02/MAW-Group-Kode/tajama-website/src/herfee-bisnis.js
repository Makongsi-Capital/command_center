// HERFEE (Coffee & Botanical Lab) di dalam TAJAMA — Penjualan harian, Klien, dan Pesanan (event / catering / booking ruang).
// Roadmap, gate, backlog & KPI peluncuran tetap di modul HERFEE Launch (herfee_items).
// Ringkasan baca-saja untuk MAW Group OS (unit HRF) dibuat oleh ringkas().
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
export const JENIS_KLIEN = ['Pelanggan', 'Komunitas', 'Korporat', 'Instansi', 'Lainnya'];
export const JENIS_PESANAN = ['Event / gathering', 'Catering / coffee break', 'Booking ruang', 'Pesanan besar', 'Lainnya'];
export const STATUS_PESANAN = ['Baru', 'Dikonfirmasi', 'Selesai', 'Batal'];

export const HERFEE_BISNIS_TABLES = [
  `CREATE TABLE IF NOT EXISTS herfee_sales (tanggal TEXT PRIMARY KEY, transaksi INTEGER NOT NULL DEFAULT 0, omzet REAL NOT NULL DEFAULT 0, hpp REAL, catatan TEXT, updated_by INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS herfee_clients (id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, jenis TEXT NOT NULL DEFAULT 'Pelanggan', kontak TEXT, catatan TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS herfee_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE, client_id INTEGER, judul TEXT NOT NULL, jenis TEXT, tanggal TEXT, peserta INTEGER, nilai REAL NOT NULL DEFAULT 0, dibayar REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'Baru', catatan TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
];

export function makeHerfeeBisnis({ one, all, run, json, bad, forbid, notFound, str, audit, body, ticket, today, VIEW, EDIT, gateTotal, taskTotal }) {
  const uang = (v, label) => {
    if (v === '' || v === null || v === undefined) return 0;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) bad(`${label} harus angka 0 atau lebih`);
    return Math.round(n);
  };
  const bulat = (v, label) => {
    if (v === '' || v === null || v === undefined) return 0;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) bad(`${label} harus bilangan bulat 0 atau lebih`);
    return n;
  };
  const bulanIni = () => today().slice(0, 7);
  const akhirBulan = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };

  async function penjualan(req, env, user, seg, m, url) {
    const tgl = seg[2];
    if (!tgl && m === 'GET') {
      const bulan = MONTH.test(url.searchParams.get('bulan') || '') ? url.searchParams.get('bulan') : bulanIni();
      const rows = await all(env, `SELECT s.*, u.name AS by_name FROM herfee_sales s LEFT JOIN users u ON u.id=s.updated_by WHERE s.tanggal BETWEEN ? AND ? ORDER BY s.tanggal DESC`, `${bulan}-01`, akhirBulan(bulan));
      const t = rows.reduce((a, r) => ({ transaksi: a.transaksi + (r.transaksi || 0), omzet: a.omzet + (r.omzet || 0), hpp: a.hpp + (r.hpp || 0), hppHari: a.hppHari + (r.hpp !== null && r.hpp !== undefined ? 1 : 0), omzetHpp: a.omzetHpp + (r.hpp !== null && r.hpp !== undefined ? r.omzet || 0 : 0) }), { transaksi: 0, omzet: 0, hpp: 0, hppHari: 0, omzetHpp: 0 });
      return json({ bulan, rows, total: { hari: rows.length, transaksi: t.transaksi, omzet: t.omzet, rataTransaksi: t.transaksi ? Math.round(t.omzet / t.transaksi) : 0, cogs: t.omzetHpp ? Math.round((t.hpp / t.omzetHpp) * 1000) / 10 : null }, canEdit: EDIT.includes(user.role) });
    }
    if (!tgl || !DATE.test(tgl)) notFound();
    if (!EDIT.includes(user.role)) forbid();
    if (tgl > today()) bad('Tanggal penjualan tidak boleh di masa depan');
    if (m === 'PUT') {
      const b = await body(req);
      const transaksi = bulat(b.transaksi, 'Jumlah transaksi'), omzet = uang(b.omzet, 'Omzet');
      const hpp = b.hpp === '' || b.hpp === null || b.hpp === undefined ? null : uang(b.hpp, 'HPP');
      if (!transaksi && !omzet) bad('Isi jumlah transaksi atau omzet');
      await run(env, `INSERT INTO herfee_sales(tanggal,transaksi,omzet,hpp,catatan,updated_by,updated_at) VALUES(?,?,?,?,?,?,datetime('now')) ON CONFLICT(tanggal) DO UPDATE SET transaksi=excluded.transaksi, omzet=excluded.omzet, hpp=excluded.hpp, catatan=excluded.catatan, updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
        tgl, transaksi, omzet, hpp, str(b.catatan, 500), user.id);
      await audit(env, user, 'herfee_penjualan', 'herfee', 1, `Penjualan ${tgl}: ${transaksi} trx, Rp ${omzet.toLocaleString('id-ID')}`);
      return json({ ok: true });
    }
    if (m === 'DELETE') {
      const r = await run(env, `DELETE FROM herfee_sales WHERE tanggal=?`, tgl);
      if (!r.meta.changes) notFound();
      await audit(env, user, 'herfee_penjualan_hapus', 'herfee', 1, `Penjualan ${tgl} dihapus`);
      return json({ ok: true });
    }
    notFound();
  }

  async function klien(req, env, user, seg, m) {
    const id = seg[2] ? Number(seg[2]) : null;
    if (!id && m === 'GET') {
      return json(await all(env, `SELECT c.*, COUNT(o.id) AS pesanan, COALESCE(SUM(CASE WHEN o.status!='Batal' THEN o.nilai END),0) AS nilai, MAX(o.tanggal) AS terakhir
        FROM herfee_clients c LEFT JOIN herfee_orders o ON o.client_id=c.id GROUP BY c.id ORDER BY c.nama COLLATE NOCASE`));
    }
    if (!EDIT.includes(user.role)) forbid();
    const isi = async () => {
      const b = await body(req);
      const nama = str(b.nama, 120); if (!nama) bad('Isi nama klien');
      return { nama, jenis: JENIS_KLIEN.includes(b.jenis) ? b.jenis : JENIS_KLIEN[0], kontak: str(b.kontak, 160), catatan: str(b.catatan, 1000) };
    };
    if (!id && m === 'POST') {
      const v = await isi();
      if (await one(env, `SELECT id FROM herfee_clients WHERE nama=? COLLATE NOCASE`, v.nama)) bad(`Klien "${v.nama}" sudah ada`);
      const r = await run(env, `INSERT INTO herfee_clients(nama,jenis,kontak,catatan,created_by) VALUES(?,?,?,?,?)`, v.nama, v.jenis, v.kontak, v.catatan, user.id);
      await audit(env, user, 'herfee_klien', 'herfee', 1, `Klien baru: ${v.nama}`);
      return json({ ok: true, id: r.meta.last_row_id });
    }
    const row = id && (await one(env, `SELECT * FROM herfee_clients WHERE id=?`, id));
    if (!row) notFound();
    if (m === 'PUT') {
      const v = await isi();
      if (await one(env, `SELECT id FROM herfee_clients WHERE nama=? COLLATE NOCASE AND id!=?`, v.nama, id)) bad(`Klien "${v.nama}" sudah ada`);
      await run(env, `UPDATE herfee_clients SET nama=?, jenis=?, kontak=?, catatan=?, updated_at=datetime('now') WHERE id=?`, v.nama, v.jenis, v.kontak, v.catatan, id);
      await audit(env, user, 'herfee_klien', 'herfee', 1, `Klien diubah: ${v.nama}`);
      return json({ ok: true });
    }
    if (m === 'DELETE') {
      const n = await one(env, `SELECT COUNT(*) AS n FROM herfee_orders WHERE client_id=?`, id);
      if (n.n) bad('Klien ini sudah punya pesanan sehingga tidak dapat dihapus');
      await run(env, `DELETE FROM herfee_clients WHERE id=?`, id);
      await audit(env, user, 'herfee_klien_hapus', 'herfee', 1, `Klien dihapus: ${row.nama}`);
      return json({ ok: true });
    }
    notFound();
  }

  async function pesanan(req, env, user, seg, m) {
    const id = seg[2] ? Number(seg[2]) : null;
    if (!id && m === 'GET') {
      return json(await all(env, `SELECT o.*, c.nama AS klien, c.kontak AS klien_kontak, u.name AS creator FROM herfee_orders o LEFT JOIN herfee_clients c ON c.id=o.client_id LEFT JOIN users u ON u.id=o.created_by
        ORDER BY CASE o.status WHEN 'Baru' THEN 0 WHEN 'Dikonfirmasi' THEN 1 WHEN 'Selesai' THEN 2 ELSE 3 END, COALESCE(o.tanggal,'9999') ASC, o.id DESC`));
    }
    if (!EDIT.includes(user.role)) forbid();
    const isi = async (cur) => {
      const b = await body(req);
      const judul = str(b.judul, 160); if (!judul) bad('Isi judul pesanan');
      const clientId = b.client_id ? Number(b.client_id) : null;
      if (clientId && !(await one(env, `SELECT id FROM herfee_clients WHERE id=?`, clientId))) bad('Klien tidak ditemukan');
      const tanggal = b.tanggal ? String(b.tanggal) : null;
      if (tanggal && !DATE.test(tanggal)) bad('Tanggal tidak valid');
      const nilai = uang(b.nilai, 'Nilai pesanan'), dibayar = uang(b.dibayar, 'Jumlah dibayar');
      if (dibayar > nilai) bad('Jumlah dibayar tidak boleh melebihi nilai pesanan');
      const status = b.status === undefined ? cur?.status || 'Baru' : String(b.status);
      if (!STATUS_PESANAN.includes(status)) bad('Status pesanan tidak valid');
      const peserta = b.peserta === '' || b.peserta === null || b.peserta === undefined ? null : bulat(b.peserta, 'Jumlah peserta');
      return { client_id: clientId, judul, jenis: JENIS_PESANAN.includes(b.jenis) ? b.jenis : JENIS_PESANAN[0], tanggal, peserta, nilai, dibayar, status, catatan: str(b.catatan, 2000) };
    };
    if (!id && m === 'POST') {
      const v = await isi(null);
      const number = await ticket(env, 'HRF');
      const r = await run(env, `INSERT INTO herfee_orders(number,client_id,judul,jenis,tanggal,peserta,nilai,dibayar,status,catatan,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        number, v.client_id, v.judul, v.jenis, v.tanggal, v.peserta, v.nilai, v.dibayar, v.status, v.catatan, user.id);
      await audit(env, user, 'herfee_pesanan', 'herfee', 1, `Pesanan ${number}: ${v.judul}`);
      return json({ ok: true, id: r.meta.last_row_id, number });
    }
    const row = id && (await one(env, `SELECT * FROM herfee_orders WHERE id=?`, id));
    if (!row) notFound();
    if (m === 'PUT') {
      const v = await isi(row);
      await run(env, `UPDATE herfee_orders SET client_id=?, judul=?, jenis=?, tanggal=?, peserta=?, nilai=?, dibayar=?, status=?, catatan=?, updated_at=datetime('now') WHERE id=?`,
        v.client_id, v.judul, v.jenis, v.tanggal, v.peserta, v.nilai, v.dibayar, v.status, v.catatan, id);
      await audit(env, user, 'herfee_pesanan', 'herfee', 1, `Pesanan ${row.number} → ${v.status}${v.dibayar !== row.dibayar ? `, dibayar Rp ${v.dibayar.toLocaleString('id-ID')}` : ''}`);
      return json({ ok: true });
    }
    notFound();
  }

  async function route(req, env, user, seg, m, url) {
    if (!VIEW.includes(user.role)) forbid();
    if (seg[1] === 'penjualan') return penjualan(req, env, user, seg, m, url);
    if (seg[1] === 'klien') return klien(req, env, user, seg, m);
    if (seg[1] === 'pesanan') return pesanan(req, env, user, seg, m);
    notFound();
  }

  // Ringkasan HERFEE untuk MAW Group OS (baca saja).
  async function ringkas(env) {
    const bulan = bulanIni();
    const d30 = new Date(Date.now() + 8 * 3600e3 - 29 * 864e5).toISOString().slice(0, 10);
    const q = (s, ...b) => env.DB.prepare(s).bind(...b);
    const [jual, jual30, gate, task, ord, klienN, jualAll, bayar] = await env.DB.batch([
      q(`SELECT COUNT(*) AS hari, COALESCE(SUM(transaksi),0) AS transaksi, COALESCE(SUM(omzet),0) AS omzet FROM herfee_sales WHERE tanggal BETWEEN ? AND ?`, `${bulan}-01`, akhirBulan(bulan)),
      q(`SELECT COALESCE(SUM(omzet),0) AS omzet, COALESCE(SUM(transaksi),0) AS transaksi FROM herfee_sales WHERE tanggal >= ?`, d30),
      q(`SELECT COUNT(*) AS n FROM herfee_items WHERE kind='gate' AND json_extract(data,'$.status')='Lulus'`),
      q(`SELECT COUNT(*) AS n FROM herfee_items WHERE kind='task' AND json_extract(data,'$.status')='Selesai'`),
      q(`SELECT status, COUNT(*) AS n, COALESCE(SUM(nilai),0) AS nilai, COALESCE(SUM(nilai-dibayar),0) AS sisa FROM herfee_orders GROUP BY status`),
      q(`SELECT COUNT(*) AS n FROM herfee_clients`),
      q(`SELECT COALESCE(SUM(omzet),0) AS omzet, COALESCE(SUM(hpp),0) AS hpp FROM herfee_sales`),
      q(`SELECT COALESCE(SUM(dibayar),0) AS dibayar FROM herfee_orders WHERE status!='Batal'`),
    ]);
    const o = Object.fromEntries((ord.results || []).map((r) => [r.status, r]));
    const aktif = ['Baru', 'Dikonfirmasi'];
    return {
      bulan,
      penjualanBulanIni: jual.results[0],
      penjualan30Hari: jual30.results[0],
      gateLulus: gate.results[0].n, gateTotal,
      tugasSelesai: task.results[0].n, tugasTotal: taskTotal,
      pesananAktif: aktif.reduce((a, s) => a + (o[s]?.n || 0), 0),
      nilaiPesananAktif: aktif.reduce((a, s) => a + (o[s]?.nilai || 0), 0),
      piutang: ['Baru', 'Dikonfirmasi', 'Selesai'].reduce((a, s) => a + (o[s]?.sisa || 0), 0),
      klien: klienN.results[0].n,
      omzetTotal: jualAll.results[0].omzet, hppTotal: jualAll.results[0].hpp, pesananDibayar: bayar.results[0].dibayar,
    };
  }

  return { route, ringkas };
}
