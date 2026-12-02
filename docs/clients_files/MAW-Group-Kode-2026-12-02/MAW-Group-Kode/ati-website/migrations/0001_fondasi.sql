-- ATI (Akademi Tukang Indonesia) — Migrasi 0001: fondasi website ATI.
-- Akun & sesi, data tukang (profil, level, nilai per skill), asesmen, pelatihan, permintaan tukang dari unit
-- (Natara/KENDALI), penugasan, masalah lapangan + evaluasi pekanan, request material ke Bangun Nusa, kotak keluar.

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
  ('tentang', 'Akademi Tukang Indonesia (ATI) melatih, menstandarkan, dan menyalurkan tukang konstruksi yang terampil dan terverifikasi.'),
  ('alamat', ''), ('telepon', ''), ('whatsapp', '');

-- Daftar keahlian (bisa ditambah di Pengaturan)
CREATE TABLE IF NOT EXISTS skills (
  nama   TEXT PRIMARY KEY COLLATE NOCASE,
  urutan INTEGER NOT NULL DEFAULT 100,
  aktif  INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO skills (nama, urutan) VALUES
  ('Pasangan Batu & Plester', 1), ('Pembesian', 2), ('Bekisting', 3), ('Pengecoran', 4), ('Keramik & Granit', 5),
  ('Pengecatan', 6), ('Kayu & Kusen', 7), ('Plafon & Gypsum', 8), ('Rangka Atap / Baja Ringan', 9), ('Listrik', 10),
  ('Plumbing', 11), ('Pengelasan', 12), ('Aluminium & Kaca', 13), ('Waterproofing', 14), ('Lainnya', 99);

-- Data tukang. Level: Pemula | Terampil | Mahir | Mandor. Nilai per skill di tukang_skill (0–100).
CREATE TABLE IF NOT EXISTS tukang (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ati_id           TEXT NOT NULL UNIQUE,
  nama             TEXT NOT NULL,
  no_hp            TEXT NOT NULL DEFAULT '',
  umur             INTEGER,
  domisili         TEXT NOT NULL DEFAULT '',
  jenis_tenaga     TEXT NOT NULL DEFAULT 'TUKANG',     -- BURUH, HELPER, TUKANG, TUKANG AHLI, KEPALA TUKANG, MANDOR
  level            TEXT NOT NULL DEFAULT 'Pemula' CHECK (level IN ('Pemula','Terampil','Mahir','Mandor')),
  ketersediaan     TEXT NOT NULL DEFAULT 'HARIAN',     -- FULL TIME, HARIAN, BORONGAN, TIDAK TERSEDIA
  tarif_harian     INTEGER NOT NULL DEFAULT 0,
  tarif_lembur     INTEGER NOT NULL DEFAULT 0,
  pengalaman_tahun REAL,
  riwayat_kerja    TEXT NOT NULL DEFAULT '',
  portofolio       TEXT NOT NULL DEFAULT '',
  tgl_masuk        TEXT,
  tgl_keluar       TEXT,
  status           TEXT NOT NULL DEFAULT 'AKTIF',      -- AKTIF, NONAKTIF, BLACKLIST
  catatan          TEXT NOT NULL DEFAULT '',
  level_lama       TEXT NOT NULL DEFAULT '',           -- jenjang L0–L6 dari KENDALI (arsip)
  kendali_id       TEXT UNIQUE,                        -- id data tukang di KENDALI
  dibuat           TEXT NOT NULL DEFAULT (datetime('now')),
  diubah           TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tukang_status ON tukang(status, level);

CREATE TABLE IF NOT EXISTS tukang_skill (
  tukang_id INTEGER NOT NULL REFERENCES tukang(id) ON DELETE CASCADE,
  skill     TEXT NOT NULL COLLATE NOCASE,
  nilai     INTEGER NOT NULL DEFAULT 0 CHECK (nilai BETWEEN 0 AND 100),
  sumber    TEXT NOT NULL DEFAULT 'manual',            -- manual | asesmen | pelatihan | impor
  diubah    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tukang_id, skill)
);

-- Asesmen: mutu 40%, produktivitas 25%, disiplin 15%, K3 10%, kerja sama 10% (tiap kriteria 1–5) → skor 0–100.
CREATE TABLE IF NOT EXISTS asesmen (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tukang_id     INTEGER NOT NULL REFERENCES tukang(id) ON DELETE CASCADE,
  tanggal       TEXT NOT NULL,
  proyek        TEXT NOT NULL DEFAULT '',
  skill         TEXT NOT NULL DEFAULT '',
  mutu          REAL NOT NULL, produktivitas REAL NOT NULL, disiplin REAL NOT NULL, k3 REAL NOT NULL, kerjasama REAL NOT NULL,
  skor          REAL NOT NULL,
  penilai       TEXT NOT NULL DEFAULT '',
  catatan       TEXT NOT NULL DEFAULT '',
  kendali_id    TEXT UNIQUE,
  dibuat_oleh   INTEGER,
  dibuat        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_asesmen_tukang ON asesmen(tukang_id, tanggal);

CREATE TABLE IF NOT EXISTS pelatihan (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nama        TEXT NOT NULL,
  skill       TEXT NOT NULL DEFAULT '',
  mulai       TEXT,
  selesai     TEXT,
  instruktur  TEXT NOT NULL DEFAULT '',
  lokasi      TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'RENCANA',         -- RENCANA, BERJALAN, SELESAI
  catatan     TEXT NOT NULL DEFAULT '',
  kendali_key TEXT UNIQUE,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS pelatihan_peserta (
  pelatihan_id INTEGER NOT NULL REFERENCES pelatihan(id) ON DELETE CASCADE,
  tukang_id    INTEGER NOT NULL REFERENCES tukang(id) ON DELETE CASCADE,
  hasil        TEXT NOT NULL DEFAULT 'TERDAFTAR',      -- TERDAFTAR, LULUS, REMEDIAL, TIDAK LULUS
  nilai        INTEGER,
  sertifikat   TEXT NOT NULL DEFAULT '',
  catatan      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (pelatihan_id, tukang_id)
);

-- Permintaan tukang dari unit (Natara lewat KENDALI). kebutuhan = JSON [{skill, jenis, level_min, jumlah}]
CREATE TABLE IF NOT EXISTS permintaan (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor       TEXT NOT NULL,
  unit_kode   TEXT NOT NULL,
  ref         TEXT NOT NULL,
  proyek      TEXT NOT NULL DEFAULT '',
  lokasi      TEXT NOT NULL DEFAULT '',
  paket       TEXT NOT NULL DEFAULT '',
  kebutuhan   TEXT NOT NULL DEFAULT '[]',
  mulai       TEXT,
  selesai     TEXT,
  pemohon     TEXT NOT NULL DEFAULT '',
  kontak      TEXT NOT NULL DEFAULT '',
  catatan     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'Masuk',           -- Masuk, Diproses, Terpenuhi sebagian, Terpenuhi, Selesai, Ditolak, Dibatalkan
  keterangan  TEXT NOT NULL DEFAULT '',
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  diubah      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (unit_kode, ref)
);
CREATE TABLE IF NOT EXISTS penugasan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  permintaan_id INTEGER NOT NULL REFERENCES permintaan(id) ON DELETE CASCADE,
  tukang_id     INTEGER NOT NULL REFERENCES tukang(id),
  skill         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'Ditugaskan',     -- Ditugaskan, Selesai, Ditarik
  catatan       TEXT NOT NULL DEFAULT '',
  dibuat        TEXT NOT NULL DEFAULT (datetime('now')),
  diubah        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_penugasan_tukang ON penugasan(tukang_id, status);

-- Masalah lapangan (3 kategori) + evaluasi pekanan
CREATE TABLE IF NOT EXISTS masalah (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tanggal     TEXT NOT NULL,
  kategori    TEXT NOT NULL,                           -- Kendala pekerjaan | Masalah tim | Masalah perseorangan tukang
  proyek      TEXT NOT NULL DEFAULT '',
  tukang_id   INTEGER REFERENCES tukang(id),
  uraian      TEXT NOT NULL,
  dampak      TEXT NOT NULL DEFAULT '',
  pic         TEXT NOT NULL DEFAULT '',
  tenggat     TEXT,
  status      TEXT NOT NULL DEFAULT 'OPEN',            -- OPEN, IN PROGRESS, WAITING EVALUATION, CLOSED
  catatan     TEXT NOT NULL DEFAULT '',
  kendali_id  TEXT UNIQUE,
  dibuat_oleh INTEGER,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  diubah      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS evaluasi (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  masalah_id INTEGER NOT NULL REFERENCES masalah(id) ON DELETE CASCADE,
  tanggal    TEXT NOT NULL,
  hasil      TEXT NOT NULL,                            -- Selesai | Masih ada
  akar       TEXT NOT NULL DEFAULT '',
  tindakan   TEXT NOT NULL DEFAULT '',
  catatan    TEXT NOT NULL DEFAULT '',
  penilai    TEXT NOT NULL DEFAULT '',
  kendali_id TEXT UNIQUE,
  dibuat     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Request material ke Bangun Nusa
CREATE TABLE IF NOT EXISTS material_requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor        TEXT NOT NULL UNIQUE,
  keperluan    TEXT NOT NULL DEFAULT '',
  alamat       TEXT NOT NULL DEFAULT '',
  tgl_butuh    TEXT,
  kontak       TEXT NOT NULL DEFAULT '',
  catatan      TEXT NOT NULL DEFAULT '',
  items        TEXT NOT NULL DEFAULT '[]',
  status       TEXT NOT NULL DEFAULT 'Draft',
  cara_bayar   TEXT,
  alasan       TEXT NOT NULL DEFAULT '',
  bn           TEXT NOT NULL DEFAULT '{}',
  riwayat      TEXT NOT NULL DEFAULT '[]',
  dibuat_oleh  INTEGER,
  dibuat       TEXT NOT NULL DEFAULT (datetime('now')),
  diubah       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Kabar keluar ke KENDALI (NK) / Bangun Nusa (BN), dicoba ulang oleh cron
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
