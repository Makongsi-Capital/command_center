-- Sipatuo — Migrasi 0003: link aktivasi akun
-- Akun hasil impor dibuat tanpa password yang bisa dipakai. Karyawan membuat password sendiri lewat link aktivasi
-- sekali pakai (berlaku 7 hari). Yang disimpan hanya hash token, bukan token-nya.

CREATE TABLE IF NOT EXISTS aktivasi_akun (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kedaluwarsa TEXT NOT NULL,
  dipakai     TEXT,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  dibuat_oleh INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_aktivasi_user ON aktivasi_akun(user_id);
