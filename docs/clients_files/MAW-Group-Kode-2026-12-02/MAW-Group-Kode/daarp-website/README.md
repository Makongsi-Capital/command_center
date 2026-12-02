# Website DAARP Architect

Cloudflare Worker + D1 + R2, tanpa build step. Studio desain grup MAW yang menyediakan gambar kerja/detail untuk Natara dan TAJAMA.

- **Publik** (`/`): profil studio.
- **Internal** (`/daarp`):
  - **Proyek desain**: 7 tahap baku berbobot (Brief & survei 5, Konsep 15, Pra-rancangan 15, Pengembangan desain 20, DED 30, Review internal 10, Serah terima 5). Progres = bobot tahap Selesai + ½ bobot tahap Berjalan.
  - **Daftar gambar**: nomor, disiplin, revisi (Rev.0, Rev.1, …), berkas di R2 (maks. 50 MB) atau tautan Drive. Draft → Review → Disetujui (Arsitek / Kepala Studio).
  - **Permintaan gambar**: masuk otomatis dari KENDALI (Natara) dan TAJAMA; diterima (jadi proyek baru / digabung ke proyek) atau ditolak.
  - **Serah terima**: paket gambar Disetujui dikirim ke pemohon; penerima menekan **Diterima** atau **Minta revisi** di website-nya; tautan unduh acak tanpa login, hanya untuk berkas yang sudah diserahterimakan.
- **Role**: Kepala Studio (penuh), Arsitek, Drafter, Admin Studio, Manajemen (lihat).
- **Masuk**: password sendiri, atau dari MAW Group OS (SSO, username sama).

## Sambungan

| Arah | Endpoint | Kunci |
| --- | --- | --- |
| KENDALI / TAJAMA → DAARP | `/api/unit/gambar`, `/status`, `/tanggapan`, `/batal` (`x-maw-unit: NK` / `TJM`) | `KUNCI_NK` = `DAARP_KEY` di KENDALI; `KUNCI_TJM` = `DAARP_KEY` di TAJAMA |
| DAARP → KENDALI / TAJAMA | `/api/daarp/status` (`x-maw-unit: DAARP`) | sama |
| MAW Group OS → DAARP | `/api/sipatuo/verify-login`, `/api/sipatuo/ringkasan` | `SSO_SECRET` = `SSO_DAARP` di MAW Group OS |

## Secret Worker `daarp`

`SETUP_KODE`, `SSO_SECRET`, `KUNCI_NK`, `KUNCI_TJM`.

## Deploy

1. D1 `daarp-db` (ID ke `wrangler.toml`), jalankan `migrations/0001_fondasi.sql`; R2 bucket `daarp-berkas`.
2. Workers Builds dari repo ini (nama Worker `daarp`).
3. Isi secret, buka `/setup`.

## Uji lokal

`tests/jalankan-daarp.sh` — DAARP (:8801), KENDALI (:8788), TAJAMA (:8797) bersama; 46 pemeriksaan.
