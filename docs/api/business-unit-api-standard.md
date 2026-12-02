# Standar Integrasi Aplikasi Unit MAW Group

**Status:** v2 — diselaraskan dengan paket kode **MAW Group, 2 Desember 2026**
(`docs/clients_files/MAW-Group-Kode-2026-12-02/MAW-Group-Kode/`).
**Kontrak mesin:** [`openapi-business-unit.v1.yaml`](./openapi-business-unit.v1.yaml).
**Sumber niat:** [`../client-vision-maw-group-os.md`](../client-vision-maw-group-os.md).

Dokumen ini menjelaskan **kontrak yang benar-benar berjalan di kode**, bukan usulan topologi.
Draf v1 (Docker + OAuth2 + `/v1/*` + change feed) tidak pernah diimplementasikan dan sudah
diganti. Perbedaan penting dicatat di §12 agar tidak ada yang membangun terhadap endpoint fiktif.

> **Jangan mengubah `docs/clients_files/`.** Semua rujukan ke file kode di bawah bersifat
> baca-saja.

---

## 1. Bentuk sistem yang nyata

```
                     Cloudflare (akun klien)
 ┌──────────────────────────────────────────────────────────────┐
│  maw-group (sipatuo)                                         │
│    D1 sipatuo-db                                             │
│      │ SSO tiket (browser)          │ POST ringkasan (baca)  │
│      ▼                              ▼                        │
│  ┌─────────┐  ┌───────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ KENDALI │  │ Ruaka     │  │ Bangun   │  │ ATI          │  │
│  │ (NK)    │  │ (DAARP)   │  │ Nusa(BN) │  │              │  │
│  └────┬────┘  └─────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │             │             │               │          │
│       └─────────────┴──── HMAC x-maw-* / x-bn-* ──┘          │
│                                                              │
│  tajama-website (TJM + HRF) — D1 + KV                        │
└──────────────────────────────────────────────────────────────┘
```

- Setiap aplikasi adalah **Worker terpisah dengan D1 sendiri**. Tidak ada database bersama.
- **Service Binding** dipakai bila Worker berada di akun Cloudflare yang sama
  (`UNIT_NK`, `UNIT_BN`, `UNIT_ATI`, `UNIT_DAARP`). Bila binding tidak tersedia (mis. TAJAMA di
  akun lain), pemanggilan jatuh ke HTTPS biasa.
- **Tidak ada API gateway publik.** Semua endpoint integrasi berada di Worker yang sama dengan
  website unit.
- **Tidak ada URL versi** (`/v1`). Versi kontrak ditandai di field `v` pada payload balasan yang
  memerlukannya.

### Peta unit

| Kode | Nama tampilan | Worker | D1 | Penyimpanan lain |
|---|---|---|---|---|
| `GRUP` | MAW Group OS | `maw-group` | `sipatuo-db` | — |
| `NK` | Natara Konstruksi | `kendali-natara-v2` | `kendali-natara-db-v2` | R2 `kendali-natara-files-v2` |
| `DAARP` | Ruaka Studio | `daarp` | `daarp-db` | R2 `daarp-berkas` |
| `BN` | Bangun Nusa | `bangun-nusa` | `bangun-nusa-db` | — |
| `TJM` | TAJAMA Workspace | `tajama-website` | `tajama-db` | KV `tajama-files` |
| `ATI` | Akademi Tukang Indonesia | `ati` | `ati-db` | — |
| `HRF` | HERFEE | menumpang `tajama-website` | `tajama-db` | — |
| `AZT` | AZETTA | **belum ada** | — | — |

---

## 2. Tiga kanal integrasi

| Kanal | Pelaku | Tujuan | Autentikasi |
|---|---|---|---|
| **A. SSO** | Browser → unit | Membuktikan identitas pengguna | Tiket HMAC 60 detik, sekali pakai |
| **B. MAW → unit** | `maw-group` → unit | Verifikasi password, ringkasan baca-saja, tanggapan Direksi | HMAC `x-sipatuo-*` |
| **C. Unit ↔ unit** | Worker → Worker | Pekerjaan, gambar, tenaga, material, tagihan, kabar status | HMAC `x-maw-*` atau `x-bn-*` |

Tidak ada OAuth2, JWT, mTLS, atau IdP pusat. Autentikasi integrasi sepenuhnya HMAC per request.

---

## 3. Identitas dan kunci

### 3.1 Akun

- Akun tinggal di **database unit masing-masing** (`users`, `sessions`, `audit_log`).
- **Username adalah kunci identitas lintas aplikasi.** Tidak ada `user_id` global.
- Password di-hash **PBKDF2-SHA256, 100.000 iterasi**, format `pbkdf2$<iterasi>$<salt>$<hash>`.
- Sesi berupa cookie `HttpOnly; Secure; SameSite=Lax`, umur 7 hari (MAW) atau 14 hari (TAJAMA).
- MAW **tidak menyimpan password unit**. Login grup memanggil `verify-login` ke unit.
- Setelah password unit terverifikasi, MAW **membuat akun lokal otomatis** bila belum ada
  (`prosesLogin` di `sipatuo/src/pages/portal.js`). Ini berbeda dari envision yang memakai
  approval manual.

### 3.2 Tiket SSO

Format: `<payload>.<signature>`, keduanya **base64url**.

```json
{
  "v": 1,
  "iss": "sipatuo",
  "aud": "NK",
  "sub": "budi.sm",
  "name": "Budi",
  "iat": 1795000000,
  "exp": 1795000060,
  "jti": "32 karakter hex acak"
}
```

- `signature = HMAC-SHA256(SSO_SECRET_unit, payload)`.
- Umur tiket **60 detik**. `iat`/`exp` diperiksa dengan toleransi ±30 detik.
- **Sekali pakai**: unit menyimpan `jti` di `sso_jti` (atau `sso_tiket_terpakai`) dengan
  `PRIMARY KEY`; `INSERT` yang gagal karena duplikat berarti tiket dipakai ulang dan ditolak.
- Unit mencari `users.username = sub` (case-insensitive). **Tidak membuat akun otomatis.**
- Alur: `GET https://<unit>/sso?t=<tiket>` → verifikasi → buat sesi → `303` ke beranda.
- `HRF` memakai tiket dan kunci `TJM`; tujuan `?ke=herfee` diarahkan ke `/app/#/herfee`.

### 3.3 Matriks kunci HMAC

Nama secret **berbeda di kedua sisi**, tetapi nilainya harus sama.

| Link | Header unit | Secret di pengirim | Secret di penerima |
|---|---|---|---|
| MAW → NK | `x-sipatuo-*` | `SSO_NK` (MAW) | `SSO_SECRET` (KENDALI) |
| MAW → DAARP | `x-sipatuo-*` | `SSO_DAARP` (MAW) | `SSO_SECRET` (Ruaka) |
| MAW → BN | `x-sipatuo-*` | `SSO_BN` (MAW) | `SSO_SECRET` (BN) |
| MAW → ATI | `x-sipatuo-*` | `SSO_ATI` (MAW) | `SSO_SECRET` (ATI) |
| MAW → TJM | `x-sipatuo-*` | `SSO_TJM` (MAW) | `SSO_SECRET` (TAJAMA) |
| NK → TJM | `x-maw-*`, `x-maw-unit: NK` | `TAJAMA_KEY` (KENDALI) | `KUNCI_NK` (TAJAMA) |
| NK → DAARP | `x-maw-*`, `x-maw-unit: NK` | `DAARP_KEY` (KENDALI) | `KUNCI_NK` (Ruaka) |
| TJM → DAARP | `x-maw-*`, `x-maw-unit: TJM` | `DAARP_KEY` (TAJAMA) | `KUNCI_TJM` (Ruaka) |
| NK → ATI | `x-maw-*`, `x-maw-unit: NK` | `ATI_KEY` (KENDALI) | `KUNCI_NK` (ATI) |
| NK ↔ BN | `x-bn-*`, `x-bn-unit` | `BANGUN_NUSA_KEY` (KENDALI) | `KUNCI_NK` (BN) |
| TJM ↔ BN | `x-bn-*`, `x-bn-unit` | `BANGUN_NUSA_KEY` (TAJAMA) | `KUNCI_TJM` (BN) |
| ATI ↔ BN | `x-bn-*`, `x-bn-unit` | `BANGUN_NUSA_KEY` (ATI) | `KUNCI_ATI` (BN) |
| DAARP ↔ TJM (tagihan) | `x-maw-*`, `x-maw-unit` | `KUNCI_TJM` (Ruaka) | `DAARP_KEY` (TAJAMA) |

Aturan:

- Tabel di atas ditulis untuk arah **pengirim → penerima**. Untuk arah balik, posisi kedua nama
  bertukar; nilainya tetap sama.
- Satu kunci per pasangan unit. **Kebocoran satu kunci tidak membuka unit lain.**
- Kunci acak minimal 32 karakter, diisi sebagai **Cloudflare Secret**, bukan di repo.
- Rotasi belum diotomatiskan. Prosedur yang aman: tambahkan kunci baru di kedua sisi dengan
  nama secret baru, deploy, lalu hapus kunci lama.
- **Jangan pernah mengirim kunci lewat chat/email.** Ketik langsung di Cloudflare.

---

## 4. Protokol HTTP

### 4.1 Bentuk umum

| Aspek | Ketentuan aktual |
|---|---|
| Metode | **POST** untuk semua endpoint integrasi. `GET /health` dan `GET /sso` pengecualian |
| Content-Type | `application/json; charset=utf-8` |
| Format | JSON UTF-8 |
| Penamaan field | `snake_case` (sebagian warisan KENDALI memakai `camelCase` di dalam payload-nya) |
| Versi di URL | **Tidak ada** |
| Envelope | **Tidak ada** `data`/`meta`. Respons sukses `{ "ok": true, ... }`; gagal `{ "ok": false, "message": "..." }` |
| Tanggal | `YYYY-MM-DD` (WITA untuk tanggal bisnis) |
| Waktu | ISO 8601 UTC (`generatedAt`, `at`, `created_at`) |
| Uang | Integer rupiah penuh |
| Cache | `cache-control: no-store` pada respons API |

### 4.2 Tanda tangan

**MAW → unit (`x-sipatuo-*`):**

```http
POST /api/sipatuo/ringkasan
content-type: application/json
x-sipatuo-ts: 1795000000
x-sipatuo-sig: <hex HMAC-SHA256(SSO_SECRET, "1795000000." + rawBody)>
```

**Unit ↔ unit (`x-maw-*` / `x-bn-*`):**

```http
POST /api/unit/pekerjaan
content-type: application/json
x-maw-unit: NK
x-maw-ts: 1795000000
x-maw-sig: <hex HMAC-SHA256(kunci_pasangan, "1795000000." + rawBody)>
```

Aturan:

- Signature dihitung atas **raw body**, bukan objek yang di-serialize ulang.
- Header `x-bn-*` dan `x-maw-*` **sama-sama diterima** oleh modul tagihan (`x-maw-*` dicek lebih
  dulu, lalu `x-bn-*`).
- Jendela waktu: **±60 detik** untuk `x-sipatuo-*`; **±300 detik** untuk `x-maw-*`/`x-bn-*`.
- Perbandingan signature memakai **constant-time**.
- Batas body: 4.000 byte untuk `sipatuo/ringkasan` dan `sipatuo/verify-login`; 6.000 byte untuk
  `sipatuo/laporan-pelatihan`; 100.000 byte untuk endpoint `x-bn-*`; 500.000 byte untuk ATI dan
  Ruaka; 300.000 byte untuk TAJAMA; 2.000.000 byte untuk sebagian endpoint KENDALI; 2.500.000
  byte untuk `tagihan-unit` (bukti transfer base64).

### 4.3 Status dan error

| HTTP | Kapan | Body |
|---|---|---|
| `200` | Sukses | `{ ok: true, ... }` |
| `201` | Order material diterima (Bangun Nusa) | `{ ok: true, ... }` |
| `400` | JSON/field wajib tidak valid | `{ ok: false, message }` |
| `401` | Signature/waktu salah, unit belum tersambung | `{ ok: false, message }` |
| `403` | Unit tidak aktif | `{ ok: false, message }` |
| `404` | `ref`/`nomor` tidak ditemukan | `{ ok: false, message }` |
| `405` | Bukan POST | `{ ok: false, message }` |
| `409` | Konflik status (mis. tagihan sudah dikirim, sudah dibayar) | `{ ok: false, message }` |
| `413` | Body terlalu besar | `{ ok: false, message }` |
| `429` | Terlalu banyak percobaan login | `{ ok: false, message }` |
| `503` | Secret belum diisi | `{ ok: false, message }` |

Tidak memakai RFC 9457, `application/problem+json`, atau kode error terstruktur. **Jangan
mengandalkan field selain `ok` dan `message`.**

### 4.4 Idempotensi

Tidak ada header `Idempotency-Key`. Idempotensi memakai **kunci bisnis**:

- Pekerjaan, gambar, permintaan tenaga: `ref` unik di penerima (TAJAMA: `PRIMARY KEY`;
  ATI dan Ruaka: `UNIQUE (unit_kode, ref)`).
- Order material: `UNIQUE (unit_kode, ref_unit)`.
- Tagihan: `UNIQUE (arah, unit, nomor)`.

Mengirim ulang payload dengan `ref`/`nomor` yang sama mengembalikan state yang sudah ada, bukan
membuat duplikat. **Penerima tidak membandingkan payload**; payload berbeda dengan `ref` sama akan
mengubah record (kecuali status terminal).

### 4.5 Retry dan outbox

- Pemanggil menyimpan pesan gagal di `outbox`/`tu_outbox` dan mencoba ulang.
- **Bangun Nusa → unit**: setiap 15 menit, maksimum 10 kali.
- **TAJAMA → NK/BN**: `next_at` bertambah `min(240, 5 × percobaan)` menit, maksimum 12 kali.
- **Tagihan antar unit**: cron/proses `tu_outbox`, maksimum 30 percobaan.
- **ATI dan Ruaka** tidak punya cron tersisa di akun gratis; outbox diproses saat ada kunjungan
  (paling sering sekali per menit per instance).
- Timeout request: 8–20 detik tergantung pemanggil.
- **At-least-once.** Penerima harus idempoten berdasarkan kunci bisnis.

### 4.6 Freshness

| Data | Metode | Freshness |
|---|---|---|
| Ringkasan MAW | `POST /api/sipatuo/ringkasan` | Cache Cloudflare **5 menit**; tombol “Segarkan data” memaksa baca ulang |
| Kabar status unit | Webhook HMAC | Segera, dengan retry outbox |
| Tagihan antar unit | HMAC langsung + outbox | Segera; ringkasan ikut pada pembacaan berikutnya |

Tidak ada change feed, cursor, tombstone, atau backfill.

---

## 5. Katalog kontrak

### 5.1 MAW Group OS → unit

#### `POST /api/sipatuo/verify-login`

Dipakai MAW saat pengguna login dengan password unit.

```json
{ "username": "budi.sm", "password": "..." }
```

Respons sukses:

```json
{
  "ok": true,
  "username": "budi.sm",
  "name": "Budi",
  "jabatan": "Site Manager",
  "unitLain": [{ "kode": "HRF", "jabatan": "Tim HERFEE" }]
}
```

- `jabatan` harus cocok dengan daftar role unit agar MAW menyimpan role yang benar.
- `unitLain` hanya dipakai TAJAMA untuk memberi akses `HRF`.
- Gagal: `401` `{ ok: false, message }`; terlalu banyak percobaan: `429`.

#### `POST /api/sipatuo/ringkasan`

Baca-saja, agregat. Body: `{ "dari": "maw-group-os" }`.

Kolom umum yang dipakai MAW:

```json
{
  "ok": true,
  "unit": "NK",
  "generatedAt": "2026-12-02T08:00:00.000Z",
  "kas": { "kasMasuk": 0, "kasMasukBulan": 0, "kasKeluar": 0, "kasKeluarBulan": 0,
           "piutangAntarUnit": 0, "utangAntarUnit": 0, "antarDiterima": 0, "antarDibayar": 0 },
  "tagihanUnit": [ { "nomor": "...", "unit": "NK", "nominal": 0,
                     "status": "Ditagihkan", "tanggal": "2026-12-01",
                     "jatuh_tempo": "2026-12-15", "bayar_tanggal": null, "bayar_nominal": null,
                     "judul": "...", "ref_lokal": "...", "dicek": 0 } ],
  "logTagihan": [ { "waktu": "...", "aksi": "Membayar", "nomor": "...", "mitra": "BN",
                    "nominal": 0, "oleh": "...", "ket": "" } ]
}
```

Field `dari` (unit penagih) **tidak dikirim unit**; MAW menambahkannya saat menggabungkan
ringkasan. Field `kas` bernilai `null` bila modul kas belum siap.

Field tambahan per unit:

| Unit | Field |
|---|---|
| `NK` | `totals` (projects, active, closed, delayed, contract, activeContract, income, expense, month, incomeMonth, expenseMonth, antarDibayar, antarDibayarBulan, logTagihan, utangAntarUnit, receivable, payable, openQc, openDefects, openIssues, pendingApprovals), `projects[]` |
| `BN` | `penjualanUmum`, `order[]`, `nilaiDiterimaPerUnit[]`, `tagihanInternal[]`, `stok`, `orderTerbaru[]` |
| `TJM` | `peluang[]`, `pekerjaan[]`, `pekerjaanNatara[]`, `daftarPekerjaan[]`, `keuangan`, `herfee` |
| `ATI` | `tukang`, `permintaan[]`, `masalah[]`, `pelatihan[]`, `rataSkorAsesmen6Bulan`, `nilaiTugasHarian`, `daftarPermintaan[]`, `laporanPelatihan[]` |
| `DAARP` | `proyek[]`, `permintaan[]`, `serahTerima[]`, `proyekTerlambat`, `daftarProyek[]`, `daftarPermintaan[]`, `keuangan` |
| `HRF` | `herfee` (dari ringkasan TAJAMA): omzet, HPP, pesanan, piutang |

Catatan: **kontrak ini agregat + daftar terbatas (umumnya 40–60 record terbaru) dan tidak stabil
per field** — MAW memakai nama field yang berbeda antar unit dan melakukan normalisasi sendiri.
Menambah field aman; menghapus field yang dipakai akan membuat angka MAW kosong.

#### `POST /api/sipatuo/laporan-pelatihan` (hanya ATI)

```json
{ "id": 12, "catatan": "Tindak lanjuti pelatihan minggu depan.", "oleh": "Direksi" }
```

Respons: `{ "ok": true }` atau `404` bila laporan tidak ada/belum dikirim.

---

### 5.2 Natara → TAJAMA — SPK pekerjaan

Endpoint penerima: `POST /api/unit/pekerjaan` di `tajama-website`.
Header: `x-maw-unit: NK`, kunci `TAJAMA_KEY` (NK) = `KUNCI_NK` (TJM).

Permintaan:

```json
{
  "ref": "SPK-2026-0001",
  "proyek": "Kayana Royal Park",
  "lokasi": "Palopo",
  "pekerjaan": "Pekerjaan besi lantai 2",
  "lingkup": "...",
  "items": [ { "uraian": "Besi D13", "volume": 120, "satuan": "kg", "harga": 15000 } ],
  "nilai": 1800000,
  "spk": { "nomor": "001/SPK/NK/XI/2026", "tanggal": "2026-11-20",
           "mulai": "2026-11-25", "selesai": "2026-12-20" },
  "kontak": { "nama": "Site Manager A", "hp": "0812..." },
  "catatan": "..."
}
```

Respons:

```json
{ "ok": true, "v": 1, "ref": "SPK-2026-0001", "status": "masuk",
  "label": "SPK masuk, menunggu konfirmasi Head BU TAJAMA", "progres": 0, "keterangan": "",
  "nomor_tajama": "SPK-2026-0007" }
```

Sub-aksi:

| Path | Isi | Efek |
|---|---|---|
| `/status` | `{ ref }` | Kembalikan state terbaru |
| `/ubah` | payload SPK (sebagian) | Ubah lingkup/nilai/jadwal; status pekerjaan tidak berubah |
| `/hapus` | `{ ref }` | Hapus pekerjaan yang belum punya tagihan/pembayaran |
| `/komplain` | `{ ref, komplain: { id, teks, tanggal, oleh } }` | Tambah komplain |
| `/komplain` | `{ ref, komplain: { id, status: "ditutup", catatan, oleh } }` | Tutup komplain |
| `/inspeksi` | `{ ref, hasil, catatan, oleh, tanggal }` — `hasil`: `lulus` atau `tidak_lulus` | Catat inspeksi QC Natara |
| `/batal` | `{ ref, alasan }` | Batalkan pekerjaan |

Status yang dikirim balik ke KENDALI: `masuk`, `diterima`, `berjalan`, `ditolak`,
`siap_inspeksi`, `selesai`, `dibatalkan`.

---

### 5.3 Natara / TAJAMA → Ruaka Studio — permintaan gambar

Endpoint penerima: `POST /api/unit/gambar` di `daarp-website`.
Header: `x-maw-unit: NK` atau `TJM`.

| Pengirim | Kunci di pengirim | Kunci di Ruaka |
|---|---|---|
| NK | `DAARP_KEY` | `KUNCI_NK` |
| TJM | `DAARP_KEY` | `KUNCI_TJM` |

Permintaan:

```json
{
  "ref": "DR-2026-0004",
  "judul": "Detail kolom praktis",
  "proyek": "Kayana Royal Park",
  "lokasi": "Palopo",
  "jenis": "Gambar detail tambahan",
  "uraian": "...",
  "tautan": "https://...",
  "tgl_butuh": "2026-12-05",
  "pemohon": "Site Manager A",
  "kontak": "0812..."
}
```

Respons:

```json
{ "ok": true, "v": 1, "versi": 1795000000000, "ref": "DR-2026-0004",
  "nomor": "PGM-RS-2026-0012", "status": "Masuk", "keterangan": "",
  "proyek": { "kode": "RS-2026-001", "nama": "Kayana Royal Park", "target": "2026-12-20",
              "status": "Aktif", "progres": 0, "tahap": "Brief & survei" },
  "serahTerima": [] }
```

Catatan: field `proyek` dan `serahTerima` memakai **camelCase**, bukan `snake_case`. `versi`
adalah timestamp yang dipakai penerima untuk mengabaikan kabar lama.

Sub-aksi: `/status`, `/ubah`, `/hapus`, `/batal`, `/tanggapan`.

`/tanggapan` dipakai pengirim untuk menanggapi serah terima:

```json
{ "ref": "DR-2026-0004", "serahTerima": "ST-RS-2026-0003",
  "hasil": "diterima" | "revisi", "catatan": "...", "oleh": "Site Manager A" }
```

Status permintaan: `Masuk`, `Diproses`, `Dikirim`, `Revisi diminta`, `Selesai`, `Ditolak`,
`Dibatalkan`. Status serah terima: `Draft`, `Dikirim`, `Diterima`, `Revisi diminta`.

---

### 5.4 Natara → ATI — permintaan tenaga

Endpoint penerima: `POST /api/unit/permintaan` di `ati-website`.
Header: `x-maw-unit: NK`, kunci `ATI_KEY` (NK) = `KUNCI_NK` (ATI).

Permintaan:

```json
{
  "ref": "ATI-2026-0011",
  "proyek": "Kayana Royal Park",
  "lokasi": "Palopo",
  "paket": "Plester & aci",
  "kebutuhan": [ { "skill": "Pasangan Batu & Plester", "jenis": "TUKANG",
                   "level_min": "Pemula", "jumlah": 3 } ],
  "mulai": "2026-12-01",
  "selesai": "2026-12-10",
  "pemohon": "Site Manager A",
  "kontak": "0812...",
  "catatan": "..."
}
```

Respons:

```json
{ "ok": true, "v": 1, "ref": "ATI-2026-0011", "nomor": "PTK-ATI-2026-0008",
  "status": "Masuk", "keterangan": "", "dibutuhkan": 3, "ditugaskan": 0,
  "tukang": [] }
```

`tukang[]` berisi profil tukang yang ditugaskan (nama, ATI ID, level, skill, status tugas).

Sub-aksi: `/status`, `/ubah`, `/hapus`, `/selesai`, `/batal`.

Status: `Masuk`, `Diproses`, `Terpenuhi sebagian`, `Terpenuhi`, `Selesai`, `Ditolak`,
`Dibatalkan`.

---

### 5.5 Unit → Bangun Nusa — material

Endpoint penerima di `bangun-nusa`: `/api/unit/katalog`, `/api/unit/order`,
`/api/unit/order/status`, `/api/unit/order/nego`, `/api/unit/order/batal`,
`/api/unit/order/terima`, `/api/unit/order/ubah`, `/api/unit/order/hapus`.
Header: `x-bn-unit: NK|TJM|ATI`, `x-bn-ts`, `x-bn-sig`.

Order:

```json
{
  "ref": "PR-MAT-2026-0012",
  "proyek": "Kayana Royal Park",
  "alamat_kirim": "Jl. ... Palopo",
  "tgl_dibutuhkan": "2026-11-25",
  "pemesan": { "nama": "Site Manager A", "kontak": "0812..." },
  "catatan": "Antar pagi",
  "cara_bayar": "per_order",
  "items": [
    { "kode": "SMN-50", "qty": 120, "harga": 60000, "spesifikasi": "Tonasa PCC" },
    { "nama": "Cat tembok putih", "satuan": "pail", "qty": 5 }
  ]
}
```

Respons `201` berisi status order. `ref` yang sama dikirim ulang → `ulang: true`, tidak dobel.

Status order: `masuk` → (`nego` ⇄ `masuk`) → `diterima` / `sebagian` / `ditolak` / `dibatalkan`
→ `selesai` / `ada_selisih`.
Status pengiriman: `disiapkan` → `dikirim` → `sampai` → `diterima`.

Detail lengkap ada di
[`bangun-nusa/docs/API-UNIT.md`](../clients_files/MAW-Group-Kode-2026-12-02/MAW-Group-Kode/bangun-nusa/docs/API-UNIT.md)
(baca-saja). Ringkasnya:

| Aksi | Body | Catatan |
|---|---|---|
| `katalog` | `{}` | `{ ok, materials:[...] }` |
| `order` | payload di atas | `201`; idempoten per `ref` |
| `status` | `{ ref }` | Status terbaru |
| `nego` | `{ ref, aksi, catatan, oleh, items? }` — `aksi`: `setuju`, `tawar`, atau `batal` | Hanya saat status `nego` |
| `batal` | `{ ref, alasan }` | `409` bila sudah ada pengiriman |
| `terima` | `{ ref, surat_jalan, penerima, catatan, items? }` | Tanpa `items` = semua sesuai kiriman |
| `ubah` | payload order (sebagian) | Daftar barang tidak bisa diganti setelah barang disiapkan/dikirim (`409`) |
| `hapus` | `{ ref }` | Kapan saja; `409` bila tagihan internalnya sudah dibayar |

---

### 5.6 Tagihan antar unit

Modul bersama `_bersama/tema/tagihan-unit.js` disalin ke **BN, ATI, DAARP**, dan versi sendiri di
**TAJAMA** dan **KENDALI**. Semua memakai endpoint `POST /api/tagihan-unit` dan menerima
`x-maw-*` maupun `x-bn-*`.

Aksi:

| Aksi | Arah | Body | Efek |
|---|---|---|---|
| `baru` | penyedia → pemesan | `{ aksi, nomor, ref_jenis, ref, judul, nominal, keterangan, jatuh_tempo, rekening }` | Membuat tagihan masuk berstatus `Ditagihkan` |
| `batal` | penyedia → pemesan | `{ aksi, nomor, alasan }` | Membatalkan tagihan; menghapus kas bila sudah ada |
| `tolak` | penyedia → pemesan | `{ aksi, nomor, alasan }` | Menolak bukti; kas dibalik |
| `bayar` | pemesan → penyedia | `{ aksi, nomor, tanggal, nominal, rekening_asal, catatan, bukti:{ nama, tipe, data } }` | Mencatat kas masuk di penyedia; status `Dibayar` |

Status tagihan: `Ditagihkan`, `Dibayar`, `Bukti ditolak`, `Dibatalkan`.

Aturan:

- Bukti transfer boleh `image/jpeg|png|webp|heic|heif` atau `application/pdf`, maksimum
  **1.200.000 byte** sebelum base64.
- `nomor` unik per arah dan unit (`UNIQUE (arah, unit, nomor)`).
- Tagihan yang sudah `Dibayar` tidak dapat dibatalkan; penyedia harus menolak bukti terlebih
  dahulu.
- `ref_lokal` menghubungkan tagihan ke dokumen lokal (mis. nomor invoice material) dan dipakai
  untuk membalik status `internal_invoices` di Bangun Nusa.
- Semua unit mengirim ringkasan `tagihanUnit` dan `logTagihan` ke MAW.

---

### 5.7 Kabar balik (callback) dari unit

| Penerima | Endpoint | Pengirim | Kunci | Isi |
|---|---|---|---|---|
| KENDALI | `/api/tajama/status` | TJM | `TAJAMA_KEY`/`KUNCI_NK` | `{ v, ref, status, label, progres, keterangan, nomor_tajama, jenis?, pesan?, update?, qc_tajama?, komplain? }` |
| KENDALI / TAJAMA | `/api/daarp/status` | DAARP | `DAARP_KEY`/`KUNCI_NK` (KENDALI) atau `DAARP_KEY`/`KUNCI_TJM` (TAJAMA) | `{ v, versi, ref, nomor, status, keterangan, proyek, serahTerima }` |
| KENDALI | `/api/ati/status` | ATI | `ATI_KEY`/`KUNCI_NK` | `{ v, ref, status, keterangan, dibutuhkan, ditugaskan, tukang[], jenis?, pesan? }` |
| KENDALI | `/api/ati/tukang` | ATI | idem | Salinan master tukang untuk absensi/upah |
| KENDALI | `/api/ati/tukang/hapus` | ATI | idem | Hapus/nonaktifkan salinan tukang |
| KENDALI | `/api/ati/kehadiran` | ATI | idem | `{ atiIds, kendaliIds, dari, sampai }` → baris absensi/upah |
| KENDALI | `/api/ati/ekspor` | ATI | idem | ATI menarik snapshot data KENDALI untuk impor |
| unit mana pun | `/api/bangun-nusa/status` | BN | `x-bn-unit: BN` + `KUNCI_<KODE>` | `{ v, jenis, pesan, ref, nomor, status, label, keterangan, nilai_diterima, items[], pengiriman[] }` |
| TAJAMA | `/api/bangun-nusa/status` | BN | `BANGUN_NUSA_KEY`/`KUNCI_TJM` | idem |
| DAARP | (tidak ada callback BN) | — | — | — |

`jenis` pada callback Bangun Nusa: `nego`, `diterima`, `sebagian`, `ditolak`, `disiapkan`,
`dikirim`, `sampai`, `selesai`, `ada_selisih`, `dibatalkan`.

Callback bersifat **at-least-once**. Penerima harus memperlakukan pesan sebagai “status terbaru
untuk `ref`”, bukan sebagai event unik. Versi lama diabaikan bila penerima menyimpan `versi`.

---

## 6. Mesin status

### Pekerjaan Natara → TAJAMA

```
masuk → diterima → berjalan → siap_inspeksi → selesai
  │        └── ditolak
  └── dibatalkan
```

KENDALI memetakan: `diterima|berjalan` → `IN_PROGRESS`, `ditolak` → `TAJAMA_REJECTED`,
`siap_inspeksi` → `READY_INSPECTION`, `selesai` → `DONE`.

### Permintaan gambar → Ruaka

```
Masuk → Diproses → Dikirim → Selesai
                       └── Revisi diminta → Diproses (ulang)
Masuk → Ditolak
Masuk/Diproses → Dibatalkan
```

Status `Diterima` hanya berlaku pada **serah terima**, bukan pada permintaan. Bila masih ada
serah terima lain yang berstatus `Dikirim`, permintaan tetap `Dikirim` sampai semuanya ditanggapi.

### Permintaan tenaga → ATI

```
Masuk → Diproses → Terpenuhi sebagian → Terpenuhi → Selesai
Masuk/Diproses → Ditolak
Masuk/Diproses → Dibatalkan
```

### Order material → Bangun Nusa

```
masuk → (nego ⇄ masuk) → diterima | sebagian | ditolak | dibatalkan
                                          └── selesai | ada_selisih
```

### Tagihan antar unit

```
Ditagihkan → Dibayar
     │           └── Bukti ditolak (oleh penyedia) → Ditagihkan (bayar ulang)
     └── Dibatalkan
```

---

## 7. Kepemilikan data

Prinsip: **satu record, satu penulis**. Tidak ada transaksi ACID lintas unit.

| Domain | System of record | Pihak lain |
|---|---|---|
| Akun, role, sesi | Unit masing-masing | MAW hanya memverifikasi password dan menerima `jabatan` |
| Unit, registry, konten publik | MAW | Unit tidak menulis registry MAW |
| Ringkasan keuangan unit | Unit | MAW membaca agregat + daftar terbatas; **tidak menyimpan record** |
| Proyek & progress | KENDALI | TAJAMA/DAARP/ATI/BN menerima `ref` pekerjaan |
| Pekerjaan spesialis (SPK) | TAJAMA | KENDALI menyimpan salinan + status |
| Proyek desain & gambar | Ruaka | KENDALI/TAJAMA menyimpan salinan permintaan + status |
| Tukang, asesmen, pelatihan | ATI | KENDALI menyimpan salinan tukang untuk absensi/upah |
| Material, stok, order, tagihan material | Bangun Nusa | Unit pemesan menyimpan salinan order + status |
| Tagihan antar unit | Unit penagih (sisi `keluar`) dan unit pembayar (sisi `masuk`) | MAW membaca keduanya dan mencocokkan `nomor` |
| Kas unit | Unit | MAW hanya menerima agregat |
| Audit | Unit masing-masing | Tidak ada agregasi pusat |

Aturan:

- Unit **tidak boleh** menyajikan data unit lain, kecuali salinan eksekusi yang memang dikirim
  ke dirinya.
- MAW **tidak menulis** data operasional unit. Satu-satunya penulisan MAW ke unit adalah
  tanggapan laporan pelatihan.
- Penghapusan dilakukan **hard delete** di unit asal, lalu dikirim ke unit penerima sebagai aksi
  `hapus`/`batal`. Tidak ada tombstone.
- Tidak ada `external_ref` global; penghubungnya adalah `ref`/`nomor` yang disepakati.

---

## 8. Non-functional

| Aspek | Kenyataan |
|---|---|
| Hosting | Cloudflare Workers, D1, R2, KV |
| Batas cron | 5 per akun gratis; ATI & Ruaka memakai pemrosesan oportunistik |
| Cache ringkasan | 5 menit di `caches.default` |
| Timeout | 8–20 detik per panggilan |
| Retry | Outbox; lihat §4.5 |
| Ukuran body | 4 KB–2,5 MB tergantung endpoint |
| Availability | Mengikuti Cloudflare + D1; tidak ada SLA tertulis |
| Observability | `console.error` terstruktur (`galat` dengan path/pesan), `observability.enabled = true` |
| Audit API | `audit_log`/`kendali_audit_log` lokal; tidak ada log terpusat |
| Rate limit login | Kunci per username setelah beberapa kegagalan (`app_login_attempts`, `rate_limits`) |
| PII | Nama, kontak, upah tukang, data pelanggan tersebar di unit; belum ada klasifikasi formal |
| Backup | Tidak ada kebijakan tertulis; D1/R2/KV milik akun klien |

**Perilaku klien integrasi yang disarankan:**

- Timeout 10 detik; retry 3–5 kali dengan backoff.
- Hormati `409` (jangan retry tanpa memperbaiki state).
- Simpan `ref` secara idempoten di sisi pengirim.
- Tampilkan “data tidak terbaca” bila ringkasan gagal; jangan menganggap nol.

---

## 9. Rekonsiliasi

Tidak ada change feed, jadi rekonsiliasi dilakukan saat pembacaan:

| Kontrol | Frekuensi | Aksi |
|---|---|---|
| Ringkasan unit gagal | Setiap buka dashboard | Tampilkan “Gagal dibaca” + pesan unit |
| Tagihan `nomor` sama di dua sisi | Setiap ringkasan | Bandingkan nominal/status; selisih tampil di MAW |
| Order material `ref` sama | Setiap ringkasan BN | `nilaiDiterimaPerUnit` vs salinan unit |
| Salinan tukang KENDALI vs ATI | Saat impor/ekspor manual | Impor ulang dari ATI |
| Proyek/pekerjaan lintas unit | Saat buka halaman | Status dari callback + `/status` |

MAW **tidak** melakukan auto-koreksi. Selisih ditampilkan, bukan diperbaiki.

---

## 10. Onboarding unit baru (contoh: AZETTA)

1. **Buat Worker + D1** untuk unit baru; salin pola `ati-website` atau `daarp-website`.
2. **Daftarkan unit** di MAW (`units`): `kode`, `nama`, `slug`, `app_url`, `tampil_publik`.
3. **Buat secret SSO**:
   - Cloudflare Worker unit: `SSO_SECRET`.
   - Cloudflare Worker `maw-group`: `SSO_AZT` (nilai sama).
4. **Tambahkan role unit** di `sipatuo/src/lib/config.js` (`ROLES.AZT`) dan di aplikasi unit.
5. **Implementasikan tiga endpoint MAW**:
   - `GET /sso`
   - `POST /api/sipatuo/verify-login`
   - `POST /api/sipatuo/ringkasan`
6. **Tambahkan Service Binding** `UNIT_AZT` di `wrangler.toml` `maw-group` bila satu akun.
7. **Buat kunci pasangan** untuk setiap unit yang bertransaksi, lalu isi di kedua sisi.
8. **Uji**:
   - Login grup → SSO → sesi unit.
   - `ringkasan` mengembalikan `{ ok:true, unit:'AZT', generatedAt, ... }`.
   - Tanda tangan salah → `401`.
   - Kirim ulang `ref` yang sama → tidak duplikat.
9. **Daftarkan di halaman MAW** dan pastikan muncul di `/holding/unit`.

Checklist minimum agar unit dianggap “tersambung”:

- [ ] `/health` → `200 ok`
- [ ] `GET /sso` memverifikasi tiket dan menolak tiket ulang
- [ ] `POST /api/sipatuo/verify-login` mengembalikan `jabatan` yang dikenal MAW
- [ ] `POST /api/sipatuo/ringkasan` mengembalikan `ok:true` + `unit` + `generatedAt`
- [ ] Semua endpoint HMAC menolak signature/waktu yang salah
- [ ] `ref`/`nomor` unik dan idempoten
- [ ] Outbox/retry tidak menggandakan record
- [ ] Tidak ada PII di log

---

## 11. Keamanan operasional

- Secret disimpan di **Cloudflare → Worker → Settings → Variables and Secrets**. File
  `.dev.vars` sengaja tidak disertakan dalam paket.
- Jangan menaruh secret di `wrangler.toml` `[vars]` (nilai `[vars]` terlihat di repo).
- Kunci pasangan harus berbeda per unit. Jangan memakai satu kunci untuk semua.
- `POST` formulir dari browser dilindungi pemeriksaan `Origin` (CSRF tambahan selain `SameSite`).
  Endpoint integrasi tidak memakai Origin; keasliannya dibuktikan dengan HMAC.
- Signature memakai perbandingan constant-time.
- Tiket SSO berumur pendek dan sekali pakai.
- **Belum ada**: rotasi otomatis, audit akses API terpusat, rate limit per client integrasi,
  IP allowlist, mTLS.

---

## 12. Selisih terhadap draf v1 (jangan dibangun terhadap yang fiktif)

| Draf v1 | Kenyataan v2 |
|---|---|
| Docker network `maw-internal`, reverse proxy, `*-api:8080` | Cloudflare Workers + D1 + Service Binding |
| OAuth2 client credentials, JWT 15 menit | HMAC per request, tanpa token |
| `Authorization: Bearer`, `X-Request-Id`, `Idempotency-Key`, `If-Match` | Tidak ada header tersebut |
| `/v1/projects`, `/v1/changes`, `/v1/finance-entries`, dst. | Tidak ada. Yang ada endpoint domain-spesifik per unit |
| Envelope `{ data, meta }`, cursor, `has_more` | `{ ok, ... }` / `{ ok:false, message }` |
| RFC 9457 Problem Details | `message` bebas |
| Change feed + tombstone + full backfill | Ringkasan agregat + callback + outbox |
| Command Center sebagai group hub dengan L3 | MAW read-only + satu penulisan (tanggapan laporan) |
| `unit_code` + `user_id` global | `username` sebagai kunci; tidak ada ID global |
| Webhook `X-MAW-Signature` dengan `t=...,v1=...` | `x-maw-ts` + `x-maw-sig` (hex), formula `${ts}.${body}` |

---

## 13. Rekomendasi bila standar ingin dinaikkan

Ini bukan pekerjaan yang sudah ada; hanya arah yang masuk akal:

1. **Samakan bentuk respons** (`ok`, `message`, `v`) dan tambahkan `request_id` untuk korelasi.
2. **Tambahkan `Idempotency-Key`** di samping `ref` untuk payload yang tidak punya kunci bisnis.
3. **Tambahkan endpoint status kesehatan integrasi** per unit (`/health` sudah ada; tambahkan
   `last_outbox_at`, `queue_depth`).
4. **Sediakan change feed ringan** bila MAW perlu drill-down atau analitik historis.
5. **Pusatkan audit integrasi** minimal untuk `verify-login`, `ringkasan`, dan `tagihan-unit`.
6. **Rotasi kunci** dengan dua kunci aktif dan tanggal kedaluwarsa.
7. **Rate limit** per unit pengirim di endpoint integrasi.
8. **Klasifikasi PII** dan retensi untuk data tukang/pelanggan.

---

## 14. File rujukan (baca-saja)

- SSO & verifikasi tiket: `sipatuo/docs/SSO.md`, `sipatuo/src/lib/sso.js`,
  `sipatuo/docs/sso-verify.js`
- MAW → unit: `sipatuo/src/lib/data-unit.js`, `sipatuo/src/lib/login-unit.js`
- Modul tagihan bersama: `_bersama/tema/tagihan-unit.js`
- Bangun Nusa: `bangun-nusa/docs/API-UNIT.md`, `bangun-nusa/src/lib/unit-api.js`
- KENDALI: `kendali-natara-v2/ALUR-KENDALI.md`, `kendali-natara-v2/ROLE-MATRIX.md`,
  `kendali-natara-v2/src/worker.js`
- TAJAMA: `tajama-website/src/integrasi.js`, `tajama-website/src/sipatuo.js`,
  `tajama-website/src/tagihan-unit.js`
- ATI: `ati-website/src/pages/permintaan.js`, `ati-website/src/pages/akun.js`
- Ruaka: `daarp-website/src/pages/permintaan.js`, `daarp-website/src/pages/akun.js`
- Uji lintas unit: `_pengujian/uji-sinkron.mjs`, `_pengujian/uji-tagihan*.mjs`,
  `_pengujian/uji-material.mjs`, `_pengujian/uji-tiga-unit.mjs`
