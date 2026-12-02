-- Bangun Nusa — Migrasi 0001: fondasi website toko material grup.
-- Akun & sesi, unit pemesan (Natara, TAJAMA, ATI), katalog & stok, pembelian, kasir,
-- order antar unit (masuk lewat API), pengiriman, tagihan internal, kotak keluar notifikasi.

CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama           TEXT NOT NULL,
  password_hash  TEXT NOT NULL,                  -- 'tanpa$' = hanya masuk lewat Sipatuo
  role           TEXT NOT NULL,                  -- Kepala Toko, Admin Penjualan, Kasir, Gudang, Pengiriman, Finance
  no_hp          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'aktif',  -- aktif | nonaktif
  dibuat         TEXT NOT NULL DEFAULT (datetime('now')),
  login_terakhir TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kedaluwarsa TEXT NOT NULL,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  aksi    TEXT NOT NULL,
  detail  TEXT NOT NULL DEFAULT '',
  ip      TEXT NOT NULL DEFAULT '',
  waktu   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_aksi ON audit_log(aksi, waktu);

-- Tiket SSO Sipatuo yang sudah dipakai (sekali pakai)
CREATE TABLE IF NOT EXISTS sso_jti (
  jti TEXT PRIMARY KEY,
  exp INTEGER NOT NULL
);

-- Unit yang boleh memesan. app_url = alamat website unit untuk pemberitahuan status.
CREATE TABLE IF NOT EXISTS units (
  kode             TEXT PRIMARY KEY,
  nama             TEXT NOT NULL,
  app_url          TEXT NOT NULL DEFAULT '',
  cara_bayar       TEXT NOT NULL DEFAULT 'per_order' CHECK (cara_bayar IN ('per_order','rekap_bulanan')),
  jatuh_tempo_hari INTEGER NOT NULL DEFAULT 14,
  aktif            INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO units (kode, nama, app_url) VALUES
  ('NK',  'Natara Konstruksi', 'https://kendali-natara-v2.natarakonstruksi.workers.dev'),
  ('TJM', 'TAJAMA', ''),
  ('ATI', 'Akademi Tukang Indonesia', '');

CREATE TABLE IF NOT EXISTS pengaturan (
  kunci TEXT PRIMARY KEY,
  nilai TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES
  ('alamat', ''), ('telepon', ''), ('whatsapp', ''), ('jam_buka', 'Senin–Sabtu 08.00–17.00 WITA'),
  ('tentang', 'Bangun Nusa menyediakan material bangunan untuk proyek grup dan pembeli umum, dengan harga yang sama untuk semua.');

CREATE TABLE IF NOT EXISTS counters (
  jenis     TEXT NOT NULL,
  periode   TEXT NOT NULL,
  terakhir  INTEGER NOT NULL,
  PRIMARY KEY (jenis, periode)
);

CREATE TABLE IF NOT EXISTS materials (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kode          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama          TEXT NOT NULL,
  kategori      TEXT NOT NULL DEFAULT 'Lainnya',
  satuan        TEXT NOT NULL,
  harga_jual    INTEGER NOT NULL DEFAULT 0 CHECK (harga_jual >= 0),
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
  qty          REAL NOT NULL,
  stok_setelah REAL NOT NULL,
  ref_jenis    TEXT NOT NULL DEFAULT '',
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

-- Order dari website unit (KENDALI, TAJAMA, ATI)
-- status: masuk → diterima | sebagian | ditolak | dibatalkan → selesai | ada_selisih
CREATE TABLE IF NOT EXISTS orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor           TEXT NOT NULL UNIQUE,               -- nomor Bangun Nusa
  unit_kode       TEXT NOT NULL REFERENCES units(kode),
  ref_unit        TEXT NOT NULL,                      -- nomor/ID request di website unit
  proyek          TEXT NOT NULL DEFAULT '',
  alamat_kirim    TEXT NOT NULL DEFAULT '',
  tgl_dibutuhkan  TEXT NOT NULL DEFAULT '',
  pemesan_nama    TEXT NOT NULL DEFAULT '',
  pemesan_kontak  TEXT NOT NULL DEFAULT '',
  catatan         TEXT NOT NULL DEFAULT '',
  cara_bayar      TEXT NOT NULL DEFAULT 'per_order',
  status          TEXT NOT NULL DEFAULT 'masuk',
  keterangan      TEXT NOT NULL DEFAULT '',           -- alasan tolak / keterangan terima sebagian
  diputus_oleh    INTEGER REFERENCES users(id),
  diputus_waktu   TEXT,
  selesai_waktu   TEXT,
  dibuat          TEXT NOT NULL DEFAULT (datetime('now')),
  diubah          TEXT,
  UNIQUE (unit_kode, ref_unit)
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, dibuat);

CREATE TABLE IF NOT EXISTS order_items (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        INTEGER NOT NULL REFERENCES orders(id),
  material_id     INTEGER REFERENCES materials(id),   -- NULL bila barang belum ada di katalog
  nama            TEXT NOT NULL,
  satuan          TEXT NOT NULL,
  qty_diminta     REAL NOT NULL CHECK (qty_diminta > 0),
  qty_disanggupi  REAL NOT NULL DEFAULT 0,
  harga_satuan    INTEGER NOT NULL DEFAULT 0,
  qty_dikirim     REAL NOT NULL DEFAULT 0,
  qty_diterima    REAL NOT NULL DEFAULT 0,
  keterangan      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_order_items ON order_items(order_id);

-- Pengiriman: disiapkan → dikirim → sampai → diterima
CREATE TABLE IF NOT EXISTS deliveries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor           TEXT NOT NULL UNIQUE,               -- nomor surat jalan
  order_id        INTEGER NOT NULL REFERENCES orders(id),
  status          TEXT NOT NULL DEFAULT 'disiapkan',
  pengantar       TEXT NOT NULL DEFAULT '',
  kendaraan       TEXT NOT NULL DEFAULT '',
  perkiraan_tiba  TEXT NOT NULL DEFAULT '',
  catatan         TEXT NOT NULL DEFAULT '',
  disiapkan_oleh  INTEGER REFERENCES users(id),
  disiapkan_waktu TEXT NOT NULL DEFAULT (datetime('now')),
  dikirim_waktu   TEXT,
  sampai_waktu    TEXT,
  catatan_sampai  TEXT NOT NULL DEFAULT '',
  diterima_waktu  TEXT,
  diterima_nama   TEXT NOT NULL DEFAULT '',
  catatan_terima  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_deliv_order ON deliveries(order_id);
CREATE TABLE IF NOT EXISTS delivery_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  delivery_id  INTEGER NOT NULL REFERENCES deliveries(id),
  item_id      INTEGER NOT NULL REFERENCES order_items(id),
  qty          REAL NOT NULL CHECK (qty > 0),
  qty_diterima REAL
);

-- Riwayat setiap order (ditampilkan di detail & dikirim ke unit)
CREATE TABLE IF NOT EXISTS order_events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id  INTEGER NOT NULL REFERENCES orders(id),
  jenis     TEXT NOT NULL,
  pesan     TEXT NOT NULL DEFAULT '',
  oleh      TEXT NOT NULL DEFAULT '',
  waktu     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_events_order ON order_events(order_id, id);

-- Pemberitahuan ke website unit; dicoba ulang oleh cron sampai terkirim (maks. 10 kali)
CREATE TABLE IF NOT EXISTS outbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  unit_kode  TEXT NOT NULL,
  body       TEXT NOT NULL,
  percobaan  INTEGER NOT NULL DEFAULT 0,
  terkirim   TEXT,
  galat      TEXT NOT NULL DEFAULT '',
  dibuat     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_outbox_belum ON outbox(terkirim, percobaan);

CREATE TABLE IF NOT EXISTS internal_invoices (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor         TEXT NOT NULL UNIQUE,
  ke_unit       TEXT NOT NULL REFERENCES units(kode),
  mode          TEXT NOT NULL,
  periode       TEXT NOT NULL DEFAULT '',
  total         INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'belum',      -- belum | lunas
  jatuh_tempo   TEXT NOT NULL,
  dibuat        TEXT NOT NULL DEFAULT (datetime('now')),
  dibuat_oleh   INTEGER REFERENCES users(id),
  dibayar_waktu TEXT,
  dibayar_oleh  INTEGER REFERENCES users(id),
  catatan_bayar TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS internal_invoice_orders (
  invoice_id INTEGER NOT NULL REFERENCES internal_invoices(id),
  order_id   INTEGER NOT NULL UNIQUE REFERENCES orders(id),
  nilai      INTEGER NOT NULL
);
