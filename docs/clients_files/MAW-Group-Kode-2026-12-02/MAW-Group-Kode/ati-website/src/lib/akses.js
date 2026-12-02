// Role & hak akses website ATI. Kepala ATI = akses penuh (user.superAdmin).
export const ROLES = ['Kepala ATI', 'Admin ATI', 'Instruktur ATI', 'Finance', 'Manajemen'];
export const LEVELS = ['Pemula', 'Terampil', 'Mahir', 'Mandor'];
export const JENIS = ['BURUH', 'HELPER', 'TUKANG', 'TUKANG AHLI', 'KEPALA TUKANG', 'MANDOR'];
export const KETERSEDIAAN = ['FULL TIME', 'HARIAN', 'BORONGAN', 'TIDAK TERSEDIA'];
export const STATUS_TUKANG = ['AKTIF', 'NONAKTIF', 'BLACKLIST'];
export const KATEGORI_MASALAH = ['Kendala pekerjaan', 'Masalah tim', 'Masalah perseorangan tukang'];

const A = {
  tukang: ['Admin ATI'],                         // tambah/ubah data tukang
  nilai: ['Instruktur ATI'],                     // asesmen & nilai skill
  pelatihan: ['Instruktur ATI', 'Admin ATI'],
  salurkan: ['Admin ATI'],                       // proses permintaan & tugaskan tukang
  masalah: ['Admin ATI', 'Instruktur ATI'],      // catat & tangani masalah lapangan
  evaluasi: ['Instruktur ATI'],                  // evaluasi pekanan (Kepala ATI menutup)
  mrBuat: ['Admin ATI', 'Instruktur ATI'],
  mrAcc: [],                                     // hanya Kepala ATI
  mrTerus: ['Admin ATI'],
  mrTerima: ['Admin ATI', 'Instruktur ATI'],
};
export const boleh = (user, aksi) => user.superAdmin || (A[aksi] || []).includes(user.role);

// Skor asesmen 0–100 dari 5 kriteria (1–5)
export const skorAsesmen = (a) => (a.mutu / 5) * 40 + (a.produktivitas / 5) * 25 + (a.disiplin / 5) * 15 + (a.k3 / 5) * 10 + (a.kerjasama / 5) * 10;
export const grade = (n) => (n > 90 ? 'MASTER' : n >= 80 ? 'SENIOR' : n >= 70 ? 'MANDIRI' : 'PEMBINAAN');
// Saran level dari rata-rata nilai skill & jenis tenaga
export const saranLevel = (rata, jenis) => (['MANDOR', 'KEPALA TUKANG'].includes(jenis) && rata >= 80 ? 'Mandor' : rata >= 80 ? 'Mahir' : rata >= 65 ? 'Terampil' : 'Pemula');
// Peta jenjang L0–L6 (KENDALI) → level ATI
export const dariLevelLama = (l) => ({ L0: 'Pemula', L1: 'Pemula', L2: 'Terampil', L3: 'Mahir', L4: 'Mahir', L5: 'Mandor', L6: 'Mandor' })[String(l || '').toUpperCase()] || 'Pemula';
export const urutLevel = (l) => LEVELS.indexOf(l);
