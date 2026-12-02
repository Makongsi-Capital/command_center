-- Sipatuo — Portal Grup
-- Migrasi 0001: fondasi (unit, user, role, sesi, formulir publik, konten, audit)

CREATE TABLE IF NOT EXISTS units (
  kode          TEXT PRIMARY KEY,            -- GRUP, NK, TJM, BN, DAARP, ATI
  nama          TEXT NOT NULL,
  slug          TEXT NOT NULL UNIQUE,
  jenis         TEXT NOT NULL,               -- bidang usaha
  ringkasan     TEXT NOT NULL DEFAULT '',    -- 1 kalimat untuk kartu di beranda
  deskripsi     TEXT NOT NULL DEFAULT '',    -- isi halaman unit
  layanan       TEXT NOT NULL DEFAULT '',    -- satu layanan per baris
  kontak        TEXT NOT NULL DEFAULT '',
  app_url       TEXT NOT NULL DEFAULT '',    -- sistem internal unit (KENDALI, TAJAMA, ...)
  tampil_publik INTEGER NOT NULL DEFAULT 1,
  urutan        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash  TEXT NOT NULL,
  nama           TEXT NOT NULL,
  email          TEXT NOT NULL DEFAULT '',
  no_hp          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'aktif',   -- aktif | nonaktif
  dibuat         TEXT NOT NULL DEFAULT (datetime('now')),
  login_terakhir TEXT
);

CREATE TABLE IF NOT EXISTS user_roles (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  unit_kode TEXT NOT NULL REFERENCES units(kode),
  role      TEXT NOT NULL,
  UNIQUE (user_id, unit_kode, role)
);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  kedaluwarsa TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS inquiries (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  jenis          TEXT NOT NULL,
  unit_kode      TEXT NOT NULL REFERENCES units(kode),
  nama           TEXT NOT NULL,
  perusahaan     TEXT NOT NULL DEFAULT '',
  no_hp          TEXT NOT NULL DEFAULT '',
  email          TEXT NOT NULL DEFAULT '',
  isi            TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'baru',   -- baru | diproses | selesai | diabaikan
  catatan        TEXT NOT NULL DEFAULT '',
  ditangani_oleh INTEGER REFERENCES users(id),
  dibuat         TEXT NOT NULL DEFAULT (datetime('now')),
  diubah         TEXT
);
CREATE INDEX IF NOT EXISTS idx_inquiries_unit ON inquiries(unit_kode, status);

CREATE TABLE IF NOT EXISTS public_content (
  kunci      TEXT PRIMARY KEY,
  nilai      TEXT NOT NULL,
  diubah     TEXT,
  diubah_oleh INTEGER REFERENCES users(id)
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

-- ---------- Data awal ----------
INSERT OR IGNORE INTO units (kode, nama, slug, jenis, ringkasan, deskripsi, layanan, kontak, app_url, tampil_publik, urutan) VALUES
('GRUP', 'Sipatuo', 'grup', 'Grup usaha', 'Ekosistem usaha membangun dari desain sampai material.', '', '', '', '', 0, 0),
('NK', 'Natara Konstruksi', 'natara', 'Kontraktor',
 'Membangun dengan arah — pelaksanaan konstruksi bangunan dan infrastruktur.',
 'Natara Konstruksi adalah kontraktor yang mengerjakan pembangunan dari persiapan lahan sampai serah terima, dengan kendali mutu, biaya, dan waktu yang tercatat di setiap tahap.',
 'Konstruksi bangunan gedung dan perumahan
Renovasi dan pekerjaan tambah-kurang
Manajemen proyek dan pelaporan progres', 'WA 0852-5525-1771 · Instagram @natara.konstruksi',
 'https://kendali-natara-v2.natarakonstruksi.workers.dev', 1, 1),
('TJM', 'TAJAMA', 'tajama', 'Kemitraan pelaksanaan pekerjaan',
 'Menghubungkan perusahaan yang punya pekerjaan dengan mitra dan vendor pelaksana.',
 'TAJAMA menerima pekerjaan dari perusahaan dan menyalurkannya ke mitra serta vendor yang sesuai, lalu memantau pelaksanaannya sampai selesai.',
 'Kerja sama pelaksanaan pekerjaan untuk perusahaan
Pendaftaran mitra dan vendor
Pemantauan progres untuk klien', '', '', 1, 2),
('BN', 'Bangun Nusa', 'bangun-nusa', 'Toko material',
 'Toko material bangunan untuk umum dan untuk proyek-proyek grup.',
 'Bangun Nusa menyediakan material bangunan untuk pembeli umum dan memasok kebutuhan material proyek Natara, TAJAMA, dan ATI.',
 'Penjualan material bangunan
Pengiriman ke lokasi proyek
Penawaran harga untuk kebutuhan proyek', '', '', 1, 3),
('DAARP', 'DAARP Architect', 'daarp', 'Konsultan arsitektur',
 'Perancangan arsitektur dari konsep sampai gambar kerja.',
 'DAARP Architect mengerjakan desain arsitektur rumah, gedung, dan kawasan, dan desainnya dapat dilanjutkan ke tahap konstruksi bersama unit lain di grup.',
 'Konsep dan desain arsitektur
Gambar kerja dan detail
Pendampingan saat pembangunan', '', '', 1, 4),
('ATI', 'Akademi Tukang Indonesia', 'ati', 'Pelatihan dan penyaluran tukang',
 'Melatih dan menyalurkan tukang terampil untuk proyek.',
 'Akademi Tukang Indonesia (ATI) melatih tukang dan menyalurkannya ke proyek, termasuk proyek-proyek unit lain di grup.',
 'Pelatihan keterampilan tukang
Penyaluran tukang ke proyek
Pendaftaran peserta pelatihan', '', '', 1, 5);

INSERT OR IGNORE INTO public_content (kunci, nilai) VALUES
('beranda_judul', 'Satu ekosistem untuk membangun'),
('beranda_subjudul', 'Dari desain, material, tenaga terampil, sampai konstruksi — unit-unit Sipatuo saling menopang untuk menyelesaikan proyek Anda.'),
('tentang', 'Sipatuo berasal dari bahasa Bugis yang berarti saling menghidupi. Nama ini mencerminkan cara kerja grup: setiap unit usaha memasok, mendukung, dan menguatkan unit lainnya.'),
('kontak_umum', 'Makassar, Sulawesi Selatan');
