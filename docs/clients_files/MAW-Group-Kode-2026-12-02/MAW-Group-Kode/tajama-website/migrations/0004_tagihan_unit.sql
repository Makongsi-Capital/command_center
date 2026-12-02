-- Tagihan antar unit MAW Group (TAJAMA)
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
CREATE TABLE IF NOT EXISTS tu_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tujuan TEXT NOT NULL,
  body TEXT NOT NULL,
  percobaan INTEGER NOT NULL DEFAULT 0,
  terkirim TEXT,
  galat TEXT NOT NULL DEFAULT '',
  dibuat TEXT NOT NULL DEFAULT (datetime('now'))
);
