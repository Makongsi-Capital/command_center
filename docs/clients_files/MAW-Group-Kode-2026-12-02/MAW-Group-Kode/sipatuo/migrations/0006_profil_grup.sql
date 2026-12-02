-- Migrasi 0006: isi profil grup di halaman publik MAW Group yang bisa diubah di Unit & Konten.
INSERT OR IGNORE INTO public_content (kunci, nilai) VALUES ('angka', ''), ('keunggulan', ''), ('visi', '');
