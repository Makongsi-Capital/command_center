-- Sipatuo — Migrasi 0004: link aktivasi tidak dipakai lagi.
-- Karyawan masuk memakai password website unitnya (mis. KENDALI). Semua link aktivasi yang belum dipakai dibatalkan.
DELETE FROM aktivasi_akun WHERE dipakai IS NULL;
