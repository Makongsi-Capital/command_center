-- Keuangan proyek desain: nilai kontrak (fee desain) dan pembayaran yang diterima.
ALTER TABLE proyek ADD COLUMN nilai_kontrak INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS pembayaran (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  proyek_id   INTEGER NOT NULL REFERENCES proyek(id) ON DELETE CASCADE,
  tanggal     TEXT NOT NULL,
  jumlah      INTEGER NOT NULL CHECK (jumlah > 0),
  keterangan  TEXT NOT NULL DEFAULT '',
  dibuat_oleh INTEGER,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pembayaran_proyek ON pembayaran(proyek_id, tanggal);
