CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nama           TEXT NOT NULL,
  password_hash  TEXT NOT NULL,                  -- 'tanpa$' = hanya masuk lewat MAW Group OS
  role           TEXT NOT NULL,                  -- Kepala ATI, Admin ATI, Instruktur ATI, Finance, Manajemen
  no_hp          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'aktif',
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
CREATE TABLE IF NOT EXISTS sso_jti (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS counters (jenis TEXT NOT NULL, periode TEXT NOT NULL, terakhir INTEGER NOT NULL, PRIMARY KEY (jenis, periode));
CREATE TABLE IF NOT EXISTS pengaturan (kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL DEFAULT '');
INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES
  ('tentang', 'DAARP Architect menyediakan perancangan arsitektur dan gambar kerja detail (DED) untuk proyek Natara, TAJAMA, dan klien grup MAW.'),
  ('alamat', ''), ('telepon', ''), ('whatsapp', '');

-- Daftar keahlian (bisa ditambah di Pengaturan)
-- Proyek desain. sumber: NK / TJM (dari permintaan unit) / INTERNAL / EKSTERNAL
CREATE TABLE IF NOT EXISTS proyek (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kode        TEXT NOT NULL UNIQUE,
  nama        TEXT NOT NULL,
  klien       TEXT NOT NULL DEFAULT '',
  sumber      TEXT NOT NULL DEFAULT 'INTERNAL',
  lokasi      TEXT NOT NULL DEFAULT '',
  lingkup     TEXT NOT NULL DEFAULT '',
  pic_id      INTEGER REFERENCES users(id),
  mulai       TEXT,
  target      TEXT,
  status      TEXT NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif','Ditunda','Selesai','Batal')),
  catatan     TEXT NOT NULL DEFAULT '',
  dibuat_oleh INTEGER,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  diubah      TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Tahapan desain per proyek (bobot dalam %, total 100)
CREATE TABLE IF NOT EXISTS tahap (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  proyek_id INTEGER NOT NULL REFERENCES proyek(id) ON DELETE CASCADE,
  urutan    INTEGER NOT NULL,
  nama      TEXT NOT NULL,
  bobot     REAL NOT NULL DEFAULT 0,
  status    TEXT NOT NULL DEFAULT 'Belum' CHECK (status IN ('Belum','Berjalan','Selesai')),
  rencana   TEXT,
  selesai   TEXT,
  catatan   TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_tahap_proyek ON tahap(proyek_id, urutan);
-- Daftar gambar (deliverable) per proyek; revisi naik setiap berkas baru diunggah
CREATE TABLE IF NOT EXISTS gambar (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  proyek_id INTEGER NOT NULL REFERENCES proyek(id) ON DELETE CASCADE,
  nomor     TEXT NOT NULL,
  judul     TEXT NOT NULL,
  disiplin  TEXT NOT NULL DEFAULT 'Arsitektur',
  revisi    INTEGER NOT NULL DEFAULT 0,
  status    TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Review','Disetujui')),
  berkas_id INTEGER,
  tautan    TEXT NOT NULL DEFAULT '',
  catatan   TEXT NOT NULL DEFAULT '',
  diubah    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (proyek_id, nomor)
);
-- Berkas di R2. token = kunci unduh untuk penerima serah terima (tanpa login)
CREATE TABLE IF NOT EXISTS berkas (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  kunci     TEXT NOT NULL UNIQUE,
  nama      TEXT NOT NULL,
  ukuran    INTEGER NOT NULL DEFAULT 0,
  mime      TEXT NOT NULL DEFAULT 'application/octet-stream',
  token     TEXT NOT NULL UNIQUE,
  diunggah_oleh INTEGER,
  dibuat    TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Riwayat revisi gambar
CREATE TABLE IF NOT EXISTS gambar_revisi (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  gambar_id INTEGER NOT NULL REFERENCES gambar(id) ON DELETE CASCADE,
  revisi    INTEGER NOT NULL,
  berkas_id INTEGER,
  tautan    TEXT NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL DEFAULT '',
  oleh      TEXT NOT NULL DEFAULT '',
  dibuat    TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Permintaan gambar dari unit (Natara lewat KENDALI, TAJAMA)
CREATE TABLE IF NOT EXISTS permintaan (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor      TEXT NOT NULL,
  unit_kode  TEXT NOT NULL,
  ref        TEXT NOT NULL,
  judul      TEXT NOT NULL,
  proyek     TEXT NOT NULL DEFAULT '',
  lokasi     TEXT NOT NULL DEFAULT '',
  jenis      TEXT NOT NULL DEFAULT '',
  uraian     TEXT NOT NULL DEFAULT '',
  tautan_ref TEXT NOT NULL DEFAULT '',
  tgl_butuh  TEXT,
  pemohon    TEXT NOT NULL DEFAULT '',
  kontak     TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'Masuk' CHECK (status IN ('Masuk','Diproses','Dikirim','Revisi diminta','Selesai','Ditolak','Dibatalkan')),
  keterangan TEXT NOT NULL DEFAULT '',
  proyek_id  INTEGER REFERENCES proyek(id),
  dibuat     TEXT NOT NULL DEFAULT (datetime('now')),
  diubah     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (unit_kode, ref)
);
-- Paket serah terima gambar ke unit
CREATE TABLE IF NOT EXISTS serah_terima (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor         TEXT NOT NULL UNIQUE,
  proyek_id     INTEGER NOT NULL REFERENCES proyek(id),
  permintaan_id INTEGER REFERENCES permintaan(id),
  unit_kode     TEXT NOT NULL,
  penerima      TEXT NOT NULL DEFAULT '',
  catatan       TEXT NOT NULL DEFAULT '',
  items         TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'Dikirim' CHECK (status IN ('Draft','Dikirim','Diterima','Revisi diminta')),
  tanggapan     TEXT NOT NULL DEFAULT '',
  ditanggapi_oleh TEXT NOT NULL DEFAULT '',
  dikirim       TEXT,
  ditanggapi    TEXT,
  dibuat_oleh   INTEGER,
  dibuat        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS outbox (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  tujuan    TEXT NOT NULL,
  path      TEXT NOT NULL,
  body      TEXT NOT NULL,
  percobaan INTEGER NOT NULL DEFAULT 0,
  terkirim  TEXT,
  galat     TEXT NOT NULL DEFAULT '',
  dibuat    TEXT NOT NULL DEFAULT (datetime('now'))
);
