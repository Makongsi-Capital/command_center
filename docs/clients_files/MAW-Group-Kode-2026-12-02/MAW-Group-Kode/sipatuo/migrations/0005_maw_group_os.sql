-- Migrasi 0005: Sipatuo berganti nama menjadi MAW Group OS (holding).
-- Tambah unit AZETTA dan HERFEE; urutan unit mengikuti MAW Group OS.
UPDATE units SET nama = 'MAW Group', jenis = 'Holding & Governance' WHERE kode = 'GRUP';
INSERT OR IGNORE INTO units (kode, nama, slug, jenis, ringkasan, tampil_publik, urutan) VALUES
  ('AZT', 'AZETTA', 'azetta', 'Property Development', 'Pengembangan properti dan aset.', 0, 1),
  ('HRF', 'HERFEE', 'herfee', 'Coffee & Botanical Lab', 'Experience brand kopi dan botani.', 0, 7);
UPDATE units SET urutan = 2, jenis = 'Design & Planning' WHERE kode = 'DAARP';
UPDATE units SET urutan = 3, jenis = 'Construction Execution' WHERE kode = 'NK';
UPDATE units SET urutan = 4, jenis = 'Material Supply' WHERE kode = 'BN';
UPDATE units SET urutan = 5, jenis = 'Manufacturing & Specialist' WHERE kode = 'TJM';
UPDATE units SET urutan = 6, jenis = 'Workforce Development' WHERE kode = 'ATI';
UPDATE public_content SET nilai = 'MAW Group OS' WHERE kunci = 'beranda_judul';
