# Sipatuo — Portal Grup

Portal grup yang menyatukan unit usaha **Natara Konstruksi, TAJAMA, Bangun Nusa, DAARP Architect, dan Akademi Tukang Indonesia (ATI)**.
*Sipatuo* (Bugis) = saling menghidupi.

- **Sisi publik**: beranda grup, halaman tiap unit (`/natara`, `/tajama`, `/bangun-nusa`, `/daarp`, `/ati`), formulir permintaan per unit, halaman kontak.
- **Sisi internal** (`/portal`): satu login untuk semua unit, role per unit, pesan masuk dari formulir publik, link ke sistem unit (KENDALI, dst.).
- **Admin** (`/admin`, khusus Super Admin): kelola pengguna & role, teks halaman unit, konten beranda.

- **Bangun Nusa** (`/bn`): katalog & harga, impor tempel dari Excel/Sheets, stok awal & opname, pembelian supplier, kasir + nota, tagihan internal.
- **Request material** (`/request`): Natara, TAJAMA, ATI mengajukan → ACC atasan unit → diproses BN → dikirim (surat jalan) → dikonfirmasi diterima → tagihan per request atau rekap bulanan → lunas.

Stack: Cloudflare Worker (JavaScript, tanpa build) + D1.

### Hak akses Bangun Nusa

| Aksi | Role |
| --- | --- |
| Katalog & impor, proses request | Kepala Toko, Admin Penjualan |
| Kasir | Kepala Toko, Admin Penjualan, Kasir |
| Opname, pembelian, kirim barang | Kepala Toko, Gudang (kirim juga Admin Penjualan) |
| Cara tagih, rekap bulanan | Kepala Toko, Finance BN |
| ACC request | NK: Head of Operational · TJM: Head BU · ATI: Koordinator · Direksi |
| Tandai tagihan lunas | Finance BN, Kepala Toko, Finance unit peminta |

Stok tidak bisa minus: transaksi yang membuat stok minus dibatalkan seluruhnya. Tagihan dihitung dari jumlah yang **diterima**, bukan yang diminta.

## Struktur

```
src/index.js          router
src/lib/auth.js       hash password (PBKDF2), sesi cookie, cek role, batas login gagal
src/lib/config.js     daftar role per unit & jenis formulir
src/lib/html.js       layout & CSS
src/pages/public.js   halaman publik + formulir
src/pages/portal.js   login, setup awal, portal, pesan masuk, akun
src/pages/admin.js    pengguna, role, unit, konten
src/pages/bn.js       toko Bangun Nusa: katalog, impor, stok, pembelian, kasir, nota
src/pages/request.js  request material, pengiriman, penerimaan, tagihan internal
src/lib/akses.js      aturan akses per unit & role
src/lib/util.js       rupiah, waktu WITA, penomoran dokumen
migrations/           skema D1 (hanya ditambah, tidak diubah)
```

## Deploy (Cloudflare akun Natara)

1. D1 `sipatuo-db` sudah dibuat (id ada di `wrangler.toml`).
2. Workers & Pages → Create → Import a repository → pilih repo `sipatuo`.
   - Build command: *(kosong)*
   - Deploy command: `npx wrangler d1 migrations apply sipatuo-db --remote && npx wrangler deploy`
3. Settings → Variables and Secrets → tambah **Secret** `SETUP_KODE` (isi bebas, simpan sendiri).
4. Buka `https://sipatuo.<subdomain>.workers.dev/setup`, buat akun Super Admin pertama memakai `SETUP_KODE`. Halaman setup otomatis tertutup setelah itu.

Setiap push ke branch `main` otomatis deploy ulang dan menjalankan migrasi baru.

## Pengembangan lokal

```bash
npm install
echo "SETUP_KODE=uji-lokal" > .dev.vars
npm run db:migrate:local
npm run dev        # http://localhost:8787
```

## Aturan

- Migrasi database hanya **menambah** (file baru `0002_...sql`), tidak mengubah file lama.
- Role baru ditambahkan di `src/lib/config.js`.
- Zona waktu tampilan: WITA (Asia/Makassar). Waktu di database disimpan UTC.
