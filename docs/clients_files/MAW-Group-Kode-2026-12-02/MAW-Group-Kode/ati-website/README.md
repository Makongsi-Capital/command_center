# Website ATI — Akademi Tukang Indonesia

Cloudflare Worker + D1, tanpa build step. Satu sumber data tukang untuk grup MAW.

- **Publik** (`/`): profil ATI dan daftar keahlian.
- **Internal** (`/ati`):
  - **Tukang**: profil, level (Pemula / Terampil / Mahir / Mandor), nilai skill 0–100, penempatan, kehadiran & upah (dibaca dari KENDALI).
  - **Asesmen**: mutu 40%, produktivitas 25%, disiplin 15%, K3 10%, kerja sama 10%. Nilai skill = rata-rata 3 asesmen terakhir.
  - **Pelatihan**: peserta, hasil (LULUS menaikkan nilai skill).
  - **Permintaan tukang**: dari Site Manager Natara di KENDALI → Admin ATI menugaskan tukang → kabar balik ke KENDALI.
  - **Masalah lapangan**: kendala pekerjaan / masalah tim / masalah perseorangan, evaluasi pekanan, ditutup Kepala ATI.
  - **Request material** ke Bangun Nusa: dibuat Admin/Instruktur, ACC Kepala ATI, diteruskan Admin ATI, negosiasi harga, konfirmasi diterima.
- **Role**: Kepala ATI (akses penuh), Admin ATI, Instruktur ATI, Finance, Manajemen (lihat saja).
- **Masuk**: password sendiri, atau dari MAW Group OS (SSO, username sama).

KENDALI tetap memegang absensi & upah. Master tukang di KENDALI menjadi salinan yang dikirim ATI (`/api/ati/tukang`),
sehingga Site Manager tetap memilih tukang di laporan harian.

## Sambungan

| Arah | Endpoint | Tanda tangan |
| --- | --- | --- |
| KENDALI → ATI | `/api/unit/permintaan`, `/status`, `/selesai`, `/batal` | `x-maw-*`, kunci `KUNCI_NK` (= `ATI_KEY` di KENDALI) |
| ATI → KENDALI | `/api/ati/status`, `/api/ati/tukang`, `/api/ati/kehadiran`, `/api/ati/ekspor` | `x-maw-unit: ATI` |
| ATI ↔ Bangun Nusa | `/api/unit/order*` · balasan `/api/bangun-nusa/status` | `x-bn-*`, kunci `BANGUN_NUSA_KEY` (= `KUNCI_ATI` di BN) |
| MAW Group OS → ATI | `/api/sipatuo/verify-login`, `/api/sipatuo/ringkasan` | `x-sipatuo-*`, `SSO_SECRET` (= `SSO_ATI`) |

## Secret (Cloudflare → Worker `ati` → Settings → Variables and Secrets)

| Nama | Isi |
| --- | --- |
| `SETUP_KODE` | kode sekali pakai untuk membuat Kepala ATI pertama di `/setup` |
| `SSO_SECRET` | sama dengan secret `SSO_ATI` di MAW Group OS |
| `KUNCI_NK` | sama dengan secret `ATI_KEY` di KENDALI |
| `BANGUN_NUSA_KEY` | sama dengan secret `KUNCI_ATI` di Bangun Nusa |

## Deploy

1. Buat D1 `ati-db`, salin ID-nya ke `wrangler.toml`, jalankan `migrations/0001_fondasi.sql`.
2. Hubungkan repo ke Workers Builds (nama Worker `ati`, deploy `npx wrangler deploy`).
3. Isi secret, buka `/setup`, buat Kepala ATI.
4. Pengaturan → Impor dari KENDALI (aman diulang).

## Uji lokal

`tests/jalankan-ati.sh` menjalankan ATI (:8799), KENDALI (:8788), dan Bangun Nusa (:8790) bersama lalu menguji alurnya (51 pemeriksaan).
