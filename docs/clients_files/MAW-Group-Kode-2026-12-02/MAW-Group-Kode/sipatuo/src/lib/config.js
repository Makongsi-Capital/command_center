// Daftar role per unit dan jenis formulir publik per unit.
// Ubah di sini bila struktur organisasi berubah.

export const ROLES = {
  GRUP: ['Super Admin', 'Direksi'],
  NK: ['Karyawan', 'Head Unit Bisnis', 'Head of Operational', 'Site Manager', 'Admin Teknik', 'Admin Logistik', 'QS', 'Finance'],
  TJM: ['Karyawan', 'Head BU', 'Admin', 'Staf'],
  BN: ['Karyawan', 'Kepala Toko', 'Admin Penjualan', 'Kasir', 'Gudang', 'Pengiriman', 'Finance'],
  AZT: ['Karyawan', 'Head BU', 'Admin', 'Finance'],
  HRF: ['Karyawan', 'Head BU', 'Admin', 'Finance'],
  DAARP: ['Karyawan', 'Head / Principal', 'Kepala Studio', 'Arsitek', 'Drafter', 'Admin', 'Admin Studio', 'Manajemen'],
  ATI: ['Karyawan', 'Koordinator', 'Kepala ATI', 'Admin ATI', 'Instruktur ATI', 'Finance', 'Manajemen'],
};

// Unit yang websitenya menumpang di website unit lain. HERFEE dikelola di dalam website TAJAMA
// (menu HERFEE): login, kunci SSO, dan data ringkasan memakai milik TAJAMA; masuk langsung ke menu HERFEE.
export const INDUK = { HRF: { unit: 'TJM', ke: 'herfee' } };

export const JENIS_FORMULIR = {
  GRUP: ['Kontak umum'],
  NK: ['Permintaan penawaran / kerja sama'],
  TJM: ['Permintaan kerja sama perusahaan', 'Pendaftaran mitra / vendor'],
  BN: ['Permintaan penawaran / pemesanan material'],
  DAARP: ['Konsultasi desain'],
  ATI: ['Pendaftaran tukang / peserta pelatihan'],
  AZT: ['Kontak umum'],
  HRF: ['Kontak umum'],
};

export const STATUS_PESAN = ['baru', 'diproses', 'selesai', 'diabaikan'];
