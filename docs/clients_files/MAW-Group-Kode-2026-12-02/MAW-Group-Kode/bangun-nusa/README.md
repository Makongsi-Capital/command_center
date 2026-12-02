# Bangun Nusa

Website toko material grup Sipatuo (Cloudflare Worker + D1, tanpa build step).

- **Publik**: katalog & harga, kontak.
- **Internal** (`/bn`): order dari unit (Natara, TAJAMA, ATI) — terima / terima sebagian dengan keterangan / tolak,
  siapkan barang & surat jalan, berangkat, sampai, konfirmasi diterima dari website unit; kasir penjualan umum;
  katalog & impor dari Excel; stok & opname; pembelian supplier; tagihan internal (per order atau rekap bulanan).
- **Masuk**: password sendiri, atau dari Sipatuo (SSO, username sama). Sipatuo juga bisa memeriksa password Bangun Nusa.
- **Role**: Kepala Toko (akses penuh, kelola pengguna & pengaturan), Admin Penjualan, Kasir, Gudang, Pengiriman, Finance.

Alur antar website: `docs/API-UNIT.md`.

## Secret (Cloudflare → Worker → Settings → Variables and Secrets)

| Nama | Isi |
| --- | --- |
| `SETUP_KODE` | kode sekali pakai untuk membuat Kepala Toko pertama di `/setup` |
| `SSO_SECRET` | sama dengan secret `SSO_BN` di Worker Sipatuo |
| `KUNCI_NK`, `KUNCI_TJM`, `KUNCI_ATI` | kunci per unit, sama dengan `BANGUN_NUSA_KEY` di website unit |

## Deploy

1. Buat database D1 `bangun-nusa-db`, salin ID-nya ke `wrangler.toml`.
2. `npm run db:migrate` (atau jalankan isi `migrations/0001_fondasi.sql` di konsol D1).
3. Hubungkan repo ke Workers Builds (deploy command `npx wrangler deploy`).
4. Isi secret di atas, buka `/setup`.
5. Di Sipatuo: isi alamat website unit Bangun Nusa, tambahkan secret `SSO_BN`, dan Service Binding `UNIT_BN` → `bangun-nusa`.

## Uji lokal

```
npm install
./tests/jalankan.sh
```
