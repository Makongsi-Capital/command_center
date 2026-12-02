# MAW Group — Paket Serah Terima Kode (2 Desember 2026)

Paket ini berisi seluruh kode sumber ekosistem website MAW Group. Semua aplikasi berjalan di **Cloudflare Workers + D1** (SQLite), dengan R2/KV untuk berkas pada beberapa unit.

> **Sumber kebenaran adalah GitHub.** Zip ini adalah salinan kerja per tanggal di atas. Sebelum mengubah apa pun, tarik versi terbaru dari repo GitHub masing-masing (lihat tabel), lalu bandingkan.

## Isi paket

| Folder | Aplikasi | Worker (Cloudflare) | URL live | Repo GitHub |
|---|---|---|---|---|
| `sipatuo/` | **MAW Group OS** — portal holding/Direksi, SSO ke semua unit | `maw-group` | https://maw-group.natarakonstruksi.workers.dev | natarakonstruksi-bit/sipatuo |
| `kendali-natara-v2/` | **KENDALI** — project control Natara Konstruksi (SPA) | `kendali-natara-v2` | https://kendali-natara-v2.natarakonstruksi.workers.dev | natarakonstruksi-bit/kendali-natara-v2 |
| `ati-website/` | **ATI** — Akademi Tukang Indonesia (data tukang, pelatihan, laporan ke Direksi) | `ati` | https://ati.natarakonstruksi.workers.dev | natarakonstruksi-bit/ati-website |
| `bangun-nusa/` | **Bangun Nusa** — material/supply antar unit | `bangun-nusa` | https://bangun-nusa.natarakonstruksi.workers.dev | natarakonstruksi-bit/bangun-nusa |
| `daarp-website/` | **Ruaka Studio** (dulu DAARP Architect; kode unit internal tetap `DAARP`) | `daarp` | https://daarp.natarakonstruksi.workers.dev | natarakonstruksi-bit/daarp-website |
| `tajama-website/` | **TAJAMA Workspace** | `tajama-website` | https://tajama-website.tajama.workers.dev | **tajamaworkspaceindonesia/tajama-website** (produksi). Repo natarakonstruksi-bit/tajama-website hanya fork. |
| `_bersama/tema/` | Berkas bersama yang disalin ke tiap unit: tema, profil, tagihan antar unit, cetak tagihan | — | — | — |
| `_pengujian/` | Skrip uji end-to-end lintas unit (Node.js) | — | — | — |

Setiap folder aplikasi punya `README.md` sendiri. KENDALI punya dokumentasi tambahan: `DEPLOY-CHECKLIST.md`, `ALUR-KENDALI.md`, `ROLE-MATRIX.md`, `CHANGELOG.md`, dan lainnya.

## Arsitektur singkat

```
                 MAW Group OS (sipatuo) — portal Direksi + SSO
                 │  tiket SSO bertanda tangan (SSO_<KODE>)
   ┌─────────────┼──────────────┬──────────────┬──────────────┐
 KENDALI (NK)   ATI           Bangun Nusa (BN)  Ruaka (DAARP)  TAJAMA (TJM)
   └── komunikasi antar unit: POST JSON bertanda tangan HMAC-SHA256 ──┘
```

- **SSO:** MAW membuat tiket bertanda tangan dengan rahasia `SSO_<KODE>`. Unit memverifikasinya dengan `SSO_SECRET` miliknya, yang nilainya **harus sama**.
- **MAW → unit (data ringkasan, laporan, tanggapan Direksi):**
  - Header: `x-sipatuo-ts` dan `x-sipatuo-sig`.
  - Tanda tangan: `HMAC(SSO_<KODE>, "${ts}.${body}")`.
- **Unit ↔ unit:**
  - Header: `x-maw-unit`, `x-maw-ts`, `x-maw-sig`.
  - Kunci: `KUNCI_NK` / `ATI_KEY`, `BANGUN_NUSA_KEY`, `KUNCI_TJM` / `TAJAMA_KEY`, `DAARP_KEY`.
  - Pasangan kunci di kedua sisi harus bernilai sama.
- **Service binding:** `UNIT_NK`, `UNIT_BN`, `UNIT_ATI`, `UNIT_DAARP` (lihat `wrangler.*`). Worker dalam satu akun Cloudflare saling memanggil lewat binding ini. Bila binding tidak tersedia, pemanggilan jatuh ke HTTPS biasa.
- **Outbox:** pesan antar unit yang gagal dikirim disimpan dan dicoba ulang oleh cron. Jadwalnya ada di `triggers.crons` tiap `wrangler.*`.

## Rahasia (secrets) — TIDAK disertakan

Semua `.dev.vars` (berisi kunci) **sengaja dikeluarkan** dari paket. Setiap aplikasi diberi `.dev.vars.example` yang hanya berisi nama variabelnya. Nilai produksi diatur di Cloudflare → Workers → *nama worker* → Settings → Variables and Secrets, atau dengan `wrangler secret put NAMA`. Minta nilainya langsung ke pemilik akun, jangan lewat chat atau email terbuka.

| Aplikasi | Secret / variabel |
|---|---|
| sipatuo (MAW) | `SETUP_KODE`, `SSO_NK`, `SSO_BN`, `SSO_ATI`, `SSO_DAARP`, `SSO_TJM` |
| kendali-natara-v2 | `SSO_SECRET`, `ATI_KEY`, `BANGUN_NUSA_KEY`, `DAARP_KEY`, `TAJAMA_KEY`, URL unit (`*_URL`), email (`EMAIL_*`), `APP_BASE_URL` |
| ati-website | `SETUP_KODE`, `SSO_SECRET`, `KUNCI_NK`, `BANGUN_NUSA_KEY` (+ URL di `wrangler.toml [vars]`) |
| bangun-nusa | `SETUP_KODE`, `SSO_SECRET`, `KUNCI_NK`, `KUNCI_ATI`, `KUNCI_TJM`, … (`KUNCI_<KODE unit>`) |
| daarp-website | `SETUP_KODE`, `SSO_SECRET`, `KUNCI_NK`, `KUNCI_TJM`, `DAARP_URL`, `TAJAMA_URL` |
| tajama-website | `SETUP_CODE`, `SSO_SECRET`, `KUNCI_NK`, `BANGUN_NUSA_KEY`, `DAARP_KEY`, `KENDALI_URL`, `BANGUN_NUSA_URL`, `DAARP_URL`, `FORM_LIMIT` |

ID database D1, bucket R2, dan namespace KV ada di masing-masing `wrangler.toml` / `wrangler.jsonc`.

## Menjalankan di komputer lokal

Butuh Node.js 20+.

```bash
cd ati-website                                         # atau aplikasi lain
npm install                                            # memasang wrangler
cp .dev.vars.example .dev.vars                         # isi nilai uji (bebas, asal pasangan antar unit sama)
npx wrangler d1 migrations apply <database_name> --local
npx wrangler dev --port 8799
```

Port yang dipakai skrip uji:

| Aplikasi | Port |
|---|---|
| MAW | 8789 |
| KENDALI | 8788 |
| Bangun Nusa | 8790 |
| ATI | 8799 |
| Ruaka/DAARP | 8801 |
| TAJAMA | 8797 |

Dengan port ini, URL antar unit di `.dev.vars` atau `[vars]` diarahkan ke `http://127.0.0.1:<port>`.

**Catatan `_pengujian/`:** skrip ditulis untuk lingkungan pengembang dengan path tetap `/home/claude/<repo>`. Ubah path di bagian atas skrip bila dijalankan di tempat lain. Kunci uji di dalam skrip sudah diganti dengan `KUNCI-UJI-LOKAL-GANTI`. Isi dengan nilai yang sama seperti di `.dev.vars` lokal Anda. Hasil uji terakhir, semua lulus:

| Rangkaian uji | Jumlah lulus |
|---|---|
| ATI | 57 |
| Bangun Nusa | 53 |
| Ruaka | 46 |
| TAJAMA e2e | 264 |
| Tagihan antar unit | 38 + 20 + 17 |
| Sinkron lintas unit | 35 |

## Deploy

Setiap Worker terhubung ke repo GitHub-nya lewat **Cloudflare Workers Builds**. Push ke branch `main` otomatis memicu build dan deploy (`wrangler deploy`). Tidak ada langkah build tambahan, karena kode berupa JavaScript ES module murni.

**Migrasi database tidak berjalan otomatis saat deploy.** Ada dua cara:

- Beberapa tabel baru dibuat atau dilengkapi otomatis saat pertama dipakai (`CREATE TABLE IF NOT EXISTS`, lalu cek `PRAGMA table_info`). Contohnya `pelatihan_laporan` di ATI.
- Untuk migrasi di folder `migrations/`, jalankan manual:
  ```
  npx wrangler d1 migrations apply <database_name> --remote
  ```

## Pembaruan terakhir (2 Desember 2026)

- **ATI — Laporan Pelatihan ke Direksi:**
  - Isinya kegiatan, manfaat, output, yang didapat, kendala, tindak lanjut, biaya, dokumentasi, dan galeri foto (tautan file Google Drive, maksimal 8).
  - Laporan tampil di MAW → Holding → Laporan Pelatihan.
  - Direksi bisa memberi tanggapan, yang dikirim balik ke ATI.
  - Tersedia halaman cetak/PDF.
- **ATI — Hapus tukang:**
  - Untuk data contoh atau salah input.
  - Ditolak bila tukang sudah punya penugasan atau masalah lapangan.
  - Salinan di KENDALI ikut dihapus, atau dinonaktifkan bila sudah dipakai di absensi/upah (`POST /api/ati/tukang/hapus`).
- **KENDALI 3.4.52:** tagihan antar unit tampil paling atas di menu keuangan.
- **Ganti nama DAARP → Ruaka Studio** di tampilan. Kode unit internal tetap `DAARP`.
