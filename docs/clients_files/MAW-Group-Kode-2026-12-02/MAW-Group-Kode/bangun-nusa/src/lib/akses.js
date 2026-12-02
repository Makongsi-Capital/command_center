// Role & hak akses di website Bangun Nusa. Kepala Toko = akses penuh (user.superAdmin).

export const ROLES = ['Kepala Toko', 'Admin Penjualan', 'Kasir', 'Gudang', 'Pengiriman', 'Finance'];

export const punya = (user, unit, roles = null) =>
  user.superAdmin || user.roles.some((r) => r.unit_kode === unit && (!roles || roles.includes(r.role)));

export const BN = {
  lihat: null,                                           // semua role
  katalog: ['Kepala Toko', 'Admin Penjualan'],
  gudang: ['Kepala Toko', 'Gudang'],
  kasir: ['Kepala Toko', 'Admin Penjualan', 'Kasir'],
  putus: ['Kepala Toko', 'Admin Penjualan'],              // terima / sebagian / tolak order unit
  siapkan: ['Kepala Toko', 'Admin Penjualan', 'Gudang'],  // siapkan barang & surat jalan
  antar: ['Kepala Toko', 'Gudang', 'Pengiriman'],         // tandai dikirim & sampai
  tagihan: ['Kepala Toko', 'Finance'],
};
export const bolehBN = (user, aksi) => punya(user, 'BN', BN[aksi]);
