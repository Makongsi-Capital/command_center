// Peran & hak akses website DAARP Architect.
export const ROLES = ['Kepala Studio', 'Arsitek', 'Drafter', 'Admin Studio', 'Manajemen'];
export const STATUS_PROYEK = ['Aktif', 'Ditunda', 'Selesai', 'Batal'];
export const DISIPLIN = ['Arsitektur', 'Struktur', 'MEP', 'Interior', 'Lansekap', 'Lainnya'];
export const JENIS_GAMBAR = ['Gambar kerja / DED', 'Gambar konsep', 'Gambar perizinan (PBG)', 'Gambar detail tambahan', 'Revisi gambar', 'As-built', 'Lainnya'];
export const TAHAP_BAKU = [['Brief & survei', 5], ['Konsep', 15], ['Pra-rancangan', 15], ['Pengembangan desain', 20], ['Gambar kerja (DED)', 30], ['Review internal', 10], ['Serah terima', 5]];
// Kepala Studio selalu boleh (superAdmin).
const A = {
  proyek: ['Arsitek', 'Admin Studio'],       // buat/ubah proyek & tahapan
  gambar: ['Arsitek', 'Drafter'],            // tambah gambar, unggah revisi
  setujui: ['Arsitek'],                      // tandai gambar Disetujui (review)
  permintaan: ['Arsitek', 'Admin Studio'],   // terima/tolak permintaan unit
  kirim: ['Arsitek', 'Admin Studio'],        // kirim paket serah terima
  keuangan: ['Admin Studio'],                // nilai kontrak & pembayaran proyek
};
// Yang boleh melihat keuangan proyek (selain yang boleh mengubah).
export const lihatKeuangan = (user) => !!user && (user.superAdmin || ['Admin Studio', 'Manajemen'].includes(user.role));
export const boleh = (user, aksi) => !!user && (user.superAdmin || (A[aksi] || []).includes(user.role));
export const label = { NK: 'Natara', TJM: 'TAJAMA', INTERNAL: 'Internal Ruaka Studio', EKSTERNAL: 'Klien eksternal' };
