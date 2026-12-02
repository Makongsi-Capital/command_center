-- Sipatuo — Migrasi 0002: Bangun Nusa
-- Katalog & stok, pembelian supplier, penjualan kasir, request material antar unit, pengiriman, tagihan internal.
-- Stok tidak boleh minus (CHECK); transaksi yang membuat stok minus otomatis dibatalkan.

CREATE TABLE IF NOT EXISTS counters (
  jenis     TEXT NOT NULL,
  periode   TEXT NOT NULL,          -- YYYY-MM (WITA)
  terakhir  INTEGER NOT NULL,
  PRIMARY KEY (jenis, periode)
);

CREATE TABLE IF NOT EXISTS materials (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kode          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama          TEXT NOT NULL,
  kategori      TEXT NOT NULL DEFAULT 'Lainnya',
  satuan        TEXT NOT NULL,
  harga_jual    INTEGER NOT NULL DEFAULT 0 CHECK (harga_jual >= 0),   -- rupiah, sama untuk internal & umum
  stok          REAL NOT NULL DEFAULT 0 CHECK (stok >= 0),
  stok_minimum  REAL NOT NULL DEFAULT 0,
  tampil_publik INTEGER NOT NULL DEFAULT 1,
  aktif         INTEGER NOT NULL DEFAULT 1,
  dibuat        TEXT NOT NULL DEFAULT (datetime('now')),
  diubah        TEXT
);
CREATE INDEX IF NOT EXISTS idx_materials_kategori ON materials(kategori, nama);

CREATE TABLE IF NOT EXISTS stock_movements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id  INTEGER NOT NULL REFERENCES materials(id),
  jenis        TEXT NOT NULL CHECK (jenis IN ('awal','masuk','keluar','penyesuaian')),
  qty          REAL NOT NULL,              -- bertanda: + masuk, - keluar
  stok_setelah REAL NOT NULL,
  ref_jenis    TEXT NOT NULL DEFAULT '',   -- impor, pembelian, penjualan, pengiriman, opname
  ref_id       INTEGER,
  catatan      TEXT NOT NULL DEFAULT '',
  oleh         INTEGER REFERENCES users(id),
  waktu        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mov_material ON stock_movements(material_id, waktu);

CREATE TABLE IF NOT EXISTS purchases (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor     TEXT NOT NULL UNIQUE,
  supplier  TEXT NOT NULL,
  tanggal   TEXT NOT NULL,
  total     INTEGER NOT NULL DEFAULT 0,
  catatan   TEXT NOT NULL DEFAULT '',
  oleh      INTEGER REFERENCES users(id),
  dibuat    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id),
  material_id INTEGER NOT NULL REFERENCES materials(id),
  qty         REAL NOT NULL CHECK (qty > 0),
  harga_beli  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sales (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor    TEXT NOT NULL UNIQUE,
  pembeli  TEXT NOT NULL DEFAULT 'Umum',
  no_hp    TEXT NOT NULL DEFAULT '',
  total    INTEGER NOT NULL,
  bayar    INTEGER NOT NULL,
  kembali  INTEGER NOT NULL,
  metode   TEXT NOT NULL DEFAULT 'Tunai',
  catatan  TEXT NOT NULL DEFAULT '',
  kasir    INTEGER REFERENCES users(id),
  dibuat   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sales_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id      INTEGER NOT NULL REFERENCES sales(id),
  material_id  INTEGER NOT NULL REFERENCES materials(id),
  nama         TEXT NOT NULL,
  satuan       TEXT NOT NULL,
  qty          REAL NOT NULL CHECK (qty > 0),
  harga_satuan INTEGER NOT NULL,
  subtotal     INTEGER NOT NULL
);

-- Request material antar unit
-- status: diajukan → disetujui → diproses → dikirim → diterima → ditagih → lunas  (atau ditolak / dibatalkan)
CREATE TABLE IF NOT EXISTS material_requests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor           TEXT NOT NULL UNIQUE,
  unit_peminta    TEXT NOT NULL REFERENCES units(kode),
  proyek          TEXT NOT NULL,
  alamat_kirim    TEXT NOT NULL DEFAULT '',
  tgl_dibutuhkan  TEXT NOT NULL DEFAULT '',
  catatan         TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'diajukan',
  diminta_oleh    INTEGER REFERENCES users(id),
  disetujui_oleh  INTEGER REFERENCES users(id),
  disetujui_waktu TEXT,
  alasan_tolak    TEXT NOT NULL DEFAULT '',
  diproses_oleh   INTEGER REFERENCES users(id),
  kirim_selesai   INTEGER NOT NULL DEFAULT 0,   -- BN menutup pengiriman walau ada item tidak terpenuhi
  diterima_waktu  TEXT,
  dibuat          TEXT NOT NULL DEFAULT (datetime('now')),
  diubah          TEXT
);
CREATE INDEX IF NOT EXISTS idx_req_unit ON material_requests(unit_peminta, status);

CREATE TABLE IF NOT EXISTS material_request_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id    INTEGER NOT NULL REFERENCES material_requests(id),
  material_id   INTEGER REFERENCES materials(id),   -- NULL bila ditulis bebas, dipetakan BN saat proses
  nama          TEXT NOT NULL,
  satuan        TEXT NOT NULL,
  qty           REAL NOT NULL CHECK (qty > 0),
  harga_satuan  INTEGER NOT NULL DEFAULT 0,
  qty_dikirim   REAL NOT NULL DEFAULT 0,
  qty_diterima  REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS deliveries (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor          TEXT NOT NULL UNIQUE,           -- nomor surat jalan
  request_id     INTEGER NOT NULL REFERENCES material_requests(id),
  pengantar      TEXT NOT NULL DEFAULT '',
  catatan        TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'dikirim', -- dikirim | diterima
  dikirim_oleh   INTEGER REFERENCES users(id),
  dikirim_waktu  TEXT NOT NULL DEFAULT (datetime('now')),
  diterima_oleh  INTEGER REFERENCES users(id),
  diterima_waktu TEXT,
  catatan_terima TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS delivery_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  delivery_id  INTEGER NOT NULL REFERENCES deliveries(id),
  item_id      INTEGER NOT NULL REFERENCES material_request_items(id),
  qty          REAL NOT NULL CHECK (qty > 0),
  qty_diterima REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS unit_billing_settings (
  unit_kode        TEXT PRIMARY KEY REFERENCES units(kode),
  mode             TEXT NOT NULL DEFAULT 'per_request' CHECK (mode IN ('per_request','rekap_bulanan')),
  jatuh_tempo_hari INTEGER NOT NULL DEFAULT 14
);
INSERT OR IGNORE INTO unit_billing_settings (unit_kode) VALUES ('NK'), ('TJM'), ('ATI');

CREATE TABLE IF NOT EXISTS internal_invoices (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor         TEXT NOT NULL UNIQUE,
  ke_unit       TEXT NOT NULL REFERENCES units(kode),
  mode          TEXT NOT NULL,
  periode       TEXT NOT NULL DEFAULT '',      -- YYYY-MM untuk rekap bulanan
  total         INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'belum', -- belum | lunas
  jatuh_tempo   TEXT NOT NULL,
  dibuat        TEXT NOT NULL DEFAULT (datetime('now')),
  dibuat_oleh   INTEGER REFERENCES users(id),
  dibayar_waktu TEXT,
  dibayar_oleh  INTEGER REFERENCES users(id),
  catatan_bayar TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS internal_invoice_requests (
  invoice_id INTEGER NOT NULL REFERENCES internal_invoices(id),
  request_id INTEGER NOT NULL UNIQUE REFERENCES material_requests(id),
  nilai      INTEGER NOT NULL
);
