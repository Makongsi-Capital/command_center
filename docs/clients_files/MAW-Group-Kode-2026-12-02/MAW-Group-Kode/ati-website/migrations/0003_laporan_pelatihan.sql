-- Laporan pelatihan ke Direksi (juga dibuat otomatis saat pertama dipakai).
CREATE TABLE IF NOT EXISTS pelatihan_laporan (
  pelatihan_id INTEGER PRIMARY KEY REFERENCES pelatihan(id) ON DELETE CASCADE,
  kegiatan TEXT NOT NULL DEFAULT '', manfaat TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '', didapat TEXT NOT NULL DEFAULT '',
  kendala TEXT NOT NULL DEFAULT '', tindak_lanjut TEXT NOT NULL DEFAULT '', dokumentasi TEXT NOT NULL DEFAULT '', biaya INTEGER,
  status TEXT NOT NULL DEFAULT 'DRAF', penyusun TEXT NOT NULL DEFAULT '', dikirim_pada TEXT, dibaca_oleh TEXT NOT NULL DEFAULT '', dibaca_pada TEXT,
  catatan_direksi TEXT NOT NULL DEFAULT '', diubah TEXT NOT NULL DEFAULT (datetime('now')), foto TEXT NOT NULL DEFAULT ''
);
