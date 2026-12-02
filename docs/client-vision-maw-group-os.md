# MAW Group OS — Visi Klien dan Wujudnya di Kode

> **Status:** Referensi hidup. Diselaraskan **2 Desember 2026** dengan paket kode terbaru klien.
>
> **Dua sumber, dua peran:**
> 1. **Envision awal** — [`docs/clients_files/app/`](./clients_files/app/): prototipe statis
>    (`index.html`, `app.js`, patch SQL) yang menjelaskan **niat** klien: layar, model data, dan
>    aturan bisnis yang mereka bayangkan.
> 2. **Implementasi terbaru** — [`docs/clients_files/MAW-Group-Kode-2026-12-02/MAW-Group-Kode/`](./clients_files/MAW-Group-Kode-2026-12-02/MAW-Group-Kode/):
>    enam Worker nyata di **Cloudflare + D1** (ditambah modul HERFEE di dalam TAJAMA) yang menunjukkan **apa yang sudah
>    diputuskan dan dijalankan**.
>
> Dokumen ini tidak menyalin kode. Ia menjelaskan niat klien, menandai mana yang sudah nyata,
> mana yang berbeda dari envision, dan mana yang belum ada. **Jangan mengubah isi
> `clients_files/`** — paket itu adalah arsip serah terima, bukan ruang kerja.

---

## 1. Permintaan dalam satu kalimat

Klien ingin **satu sistem operasi untuk seluruh MAW Group**: satu pintu bagi Direksi untuk
melihat kinerja grup, dan aplikasi kerja nyata di setiap unit usaha — tempat pekerjaan
dikerjakan, bukan sekadar dilaporkan. Unit-unit saling memesan pekerjaan, material, gambar, dan
tenaga sebagai transaksi B2B yang tercatat di kedua sisi, dan **posisi/role setiap karyawan
menentukan menu, tugas, dan kewenangannya**.

Envision awal menambahkan ambisi yang lebih jauh: *“MAW OS berubah dari Business Unit-centric
menjadi Responsibility-Based Operating System”* — workspace pribadi yang dibangun dari
**Position Template** formal. Implementasi terbaru mengambil langkah pertama yang lebih
pragmatis: **satu login grup (SSO), role per unit, dan aplikasi yang sudah berjalan di setiap
unit**. Position Template belum diimplementasikan (lihat §10).

---

## 2. Bisnis yang dimodelkan

### Business Unit di kode terbaru

| Kode | Nama tampilan | Worker Cloudflare | Basis data | Status di paket |
|---|---|---|---|---|
| `GRUP` | MAW Group / MAW Group OS | `maw-group` (folder `sipatuo/`) | D1 `sipatuo-db` | Ada — portal, holding, SSO |
| `DAARP` | **Ruaka Studio** (dulu DAARP Architect) | `daarp` | D1 `daarp-db` + R2 `daarp-berkas` | Ada |
| `NK` | Natara Konstruksi | `kendali-natara-v2` (KENDALI) | D1 `kendali-natara-db-v2` + R2 `kendali-natara-files-v2` | Ada |
| `BN` | Bangun Nusa | `bangun-nusa` | D1 `bangun-nusa-db` | Ada |
| `TJM` | TAJAMA Workspace | `tajama-website` | D1 `tajama-db` + KV `tajama-files` | Ada |
| `ATI` | Akademi Tukang Indonesia | `ati` | D1 `ati-db` | Ada |
| `AZT` | AZETTA | — | — | **Belum ada worker**; hanya baris unit di MAW |
| `HRF` | HERFEE | menumpang di `tajama-website` | D1 `tajama-db` (tabel `herfee_*`) | Ada sebagai menu di TAJAMA |

Catatan penting:

- **Kode unit internal tetap `DAARP`** meskipun tampilan berubah menjadi *Ruaka Studio*
  (`README-SERAH-TERIMA.md`). Jangan mengganti kode di kode/API.
- **HERFEE bukan website sendiri.** Login, kunci SSO, dan ringkasan memakai milik TAJAMA;
  pengguna diarahkan ke menu HERFEE (`INDUK = { HRF: { unit: 'TJM', ke: 'herfee' } }` di
  `sipatuo/src/lib/config.js`).
- Tujuh bisnis yang disebut envision awal sudah terwakili, tetapi **AZETTA belum punya aplikasi**
  dan HERFEE berbagi aplikasi dengan TAJAMA.

### Mitra ekosistem (di luar grup)

- **KSPPS SKI**, **Rumsy**, **Rumani** — disebut di envision, tetapi **tidak ada satu baris kode
  pun** di paket terbaru. Perlakuan saat ini: mitra eksternal, bukan unit, dan tidak masuk SSO,
  ringkasan, atau tagihan antar unit.

### Alur grup yang nyata di kode

```
MAW Group OS (maw-group)
  ├─ SSO tiket bertanda tangan  → NK, DAARP, BN, ATI, TJM (+ HRF via TJM)
  ├─ POST ringkasan (baca saja) ← setiap unit
  └─ POST laporan-pelatihan      → ATI (tanggapan Direksi)

Natara (KENDALI)
  ├─ SPK pekerjaan        → TAJAMA      (/api/unit/pekerjaan)
  ├─ permintaan gambar    → Ruaka       (/api/unit/gambar)
  ├─ permintaan tukang    → ATI         (/api/unit/permintaan)
  └─ order material       → Bangun Nusa (/api/unit/order)

TAJAMA
  ├─ permintaan gambar    → Ruaka       (/api/unit/gambar)
  └─ order material       → Bangun Nusa (/api/unit/order)

ATI ── order material ──► Bangun Nusa
Semua unit ◄── tagihan antar unit ──► semua unit   (/api/tagihan-unit)
```

Yang **tidak** ada di kode: alur AZETTA → Natara, Rumani → AZETTA/TAJAMA, dan sinyal opportunity
otomatis lintas unit. Opportunity tetap milik masing-masing aplikasi (terutama TAJAMA).

### Catatan rilis 2 Desember 2026

Empat perubahan yang disebut di `README-SERAH-TERIMA.md` dan terlihat di kode:

1. **ATI — Laporan Pelatihan ke Direksi**: laporan tampil di MAW → Holding → Laporan Pelatihan,
   Direksi dapat menanggapi, dan laporan dapat dicetak/diunduh sebagai PDF.
2. **ATI — Hapus tukang**: ditolak bila tukang sudah punya penugasan/masalah; salinan di KENDALI
   dihapus atau dinonaktifkan bila sudah dipakai absensi/upah (`POST /api/ati/tukang/hapus`).
3. **KENDALI 3.4.52**: tagihan antar unit tampil paling atas di menu keuangan.
4. **DAARP → Ruaka Studio** pada tampilan; kode unit internal tetap `DAARP`.

---

## 3. Prinsip klien — dan buktinya di kode

| Prinsip envision | Wujud di kode terbaru | Selaras? |
|---|---|---|
| **Mulai dari nol, tanpa sejarah rekayasa** | Tidak ada opening balance di aplikasi baru. Namun KENDALI membawa migrasi impor 46 proyek (`0006_import_46_projects.sql`) dan 23 karyawan (`0007_import_23_karyawan.sql`), lalu `0010_clear_imported_karyawan.sql` mengosongkan karyawan impor. Impor proyek tetap ada. | **Sebagian** — impor historis sudah dipakai di KENDALI |
| **Hanya angka nyata; revenue eksternal dipisah dari intercompany** | MAW menghitung konsolidasi grup dan **mengeliminasi transaksi antar unit** (`eliminasi()` di `sipatuo/src/pages/holding.js`). Piutang/utang antar unit dihitung terpisah. | **Ya** |
| **Peluang bukan revenue sampai menang** | TAJAMA memisahkan `opportunities` (pipeline) dari `jobs` (pekerjaan) dan `finance_entries` (kas). Nilai peluang tidak masuk kas. | **Ya** |
| **Berbasis tanggung jawab, bukan departemen** | Menu dan aksi dibatasi **role**, bukan jabatan formal. Tidak ada katalog posisi, `user_positions`, atau `kpi_monthly`. | **Belum** — baru sampai role |
| **Posisi adalah unit kendali** | Role per unit + `akses.js` per aplikasi. Kursi kosong/VACANT tidak dimodelkan. | **Belum** |
| **Tidak ada akses yang diberikan sendiri** | Unit memakai `/setup` + `SETUP_KODE` untuk admin pertama. MAW **membuat akun otomatis** setelah password unit terverifikasi (`prosesLogin` di `sipatuo/src/pages/portal.js`) — bukan approval manual seperti envision. | **Berbeda** |
| **Semua dapat diaudit** | Setiap unit punya `audit_log` sendiri; KENDALI punya `kendali_audit_log`; MAW punya `audit_log`. Tidak ada audit terpusat. | **Ya, terdistribusi** |
| **Bilingual, Indonesia-first** | Seluruh UI **Bahasa Indonesia**. Tidak ada label Inggris bilingual. | **Berbeda** |
| **Row-Level Security di database** | D1 tidak memiliki RLS. Otorisasi dilakukan di Worker (cek sesi + role) dan query dibatasi per unit. | **Berbeda (by design)** |

Kesimpulan: prinsip **kejujuran angka** dan **audit** dipegang. Prinsip **position template**,
**approval pendaftaran**, dan **bilingual** belum; jangan menganggapnya sudah ada.

---

## 4. Siapa yang login, dan apa yang mereka lihat

### Identitas: satu password, banyak aplikasi

- Setiap unit adalah **system of record akunnya sendiri** (`users` + `sessions` + `audit_log`).
- MAW Group OS **tidak menyimpan password unit**. Saat login, MAW memanggil
  `POST /api/sipatuo/verify-login` ke unit secara server-ke-server, lalu membuat sesi MAW sendiri.
- **Kunci identitas adalah `username`** yang sama di seluruh unit. Tidak ada `user_id` global.
- Setelah login, MAW membuat **tiket SSO** untuk unit yang dituju; unit memverifikasi tiket dan
  mencari user aktif dengan username yang sama. **Unit tidak membuat akun otomatis.**

### Role yang benar-benar ada

**MAW Group OS** (`sipatuo/src/lib/config.js`):

| Role | Arti |
|---|---|
| `Super Admin` | Mengelola pengguna, role, unit, konten; setup awal |
| `Direksi` | Melihat seluruh holding (`/holding/*`) dan Command Center |

**KENDALI / Natara** — daftar role NK yang dikenal MAW (`ROLES.NK`): `Karyawan`,
`Head Unit Bisnis`, `Head of Operational`, `Site Manager`, `Admin Teknik`, `Admin Logistik`,
`QS`, `Finance`. Peran fungsional yang dipakai di dalam KENDALI (dan diatur di `ROLE-MATRIX.md`)
mencakup `Head of Engineering`, `Head of Supporting`, `QC`, `Pelaksana Lapangan`, `Drafter/BIM`,
`Project Manager`, `Superintendent`.

**TAJAMA** (aplikasi): `super_admin`, `head_bu`, `komersial`, `produksi`, `finance`,
`pic_natara`, `manajemen`, `herfee`.

**Bangun Nusa**: `Kepala Toko` (penuh), `Admin Penjualan`, `Kasir`, `Gudang`, `Pengiriman`,
`Finance`.

**ATI**: `Kepala ATI` (penuh), `Admin ATI`, `Instruktur ATI`, `Finance`, `Manajemen`.

**Ruaka Studio (DAARP)**: `Kepala Studio` (penuh), `Arsitek`, `Drafter`, `Admin Studio`,
`Manajemen`.

Catatan: **role `board` tidak ada di kode.** Board/Direksi diwakili `Direksi` dan `Super Admin`
di MAW, bukan role di unit. Ini konsisten dengan niat klien bahwa Board khusus holding.

### Dua “rumah” yang nyata

1. **Direksi / Super Admin → MAW Group OS**
   - `/portal` → `holding.commandCenter`
   - `/holding/unit`, `/holding/keuangan`, `/holding/proyek`, `/holding/antar-unit`,
     `/holding/laporan-pelatihan`, `/holding/laporan` (+ Excel) — untuk Super Admin dan Direksi.
   - `/admin/users`, `/admin/unit`, `/admin/konten` — **khusus Super Admin**.
   - Semua angka **dibaca dari website unit**; MAW tidak menulis data operasional unit.
2. **Karyawan → aplikasi unitnya masing-masing**
   - KENDALI (`/`), TAJAMA (`/app/`), Bangun Nusa (`/bn`), ATI (`/ati`), Ruaka (`/daarp`).
   - MAW hanya menjadi pintu login dan ringkasan; pekerjaan tetap di aplikasi unit.

### Model akses yang nyata

- Tidak ada `Position Template` atau `default_modules`.
- Setiap aplikasi mengecek `user.superAdmin` dan daftar role per aksi (contoh
  `ati-website/src/lib/akses.js`, `daarp-website/src/lib/akses.js`, `bangun-nusa/src/lib/akses.js`).
- Menu yang terlihat adalah hasil role tersebut, bukan hasil katalog posisi.
- MAW hanya membatasi: `Super Admin` untuk `/admin`, `Super Admin` atau `Direksi` untuk `/holding`.

---

## 5. Layar yang sudah ada

### MAW Group OS (`sipatuo`)

| Rute | Isi |
|---|---|
| `/` | Beranda publik grup + kartu unit + formulir kontak |
| `/{slug}` | Profil publik unit (`/natara`, `/tajama`, `/bangun-nusa`, `/daarp`, `/ati`) |
| `/login`, `/setup` | Login grup; setup Super Admin pertama |
| `/portal` | Command Center Direksi: ringkasan konsolidasi, kesehatan unit, keuangan, tagihan antar unit |
| `/holding/unit` | Kartu/kesehatan seluruh unit |
| `/holding/keuangan` | Konsolidasi keuangan + eliminasi antar unit |
| `/holding/proyek` | Proyek Natara (dari ringkasan KENDALI) |
| `/holding/antar-unit` | Aging tagihan, matriks penagih→pembayar, riwayat aktivitas |
| `/holding/laporan-pelatihan` | Laporan pelatihan ATI + tanggapan Direksi + cetak |
| `/holding/laporan` | Laporan grup siap cetak/PDF + unduh Excel |
| `/admin/users`, `/admin/unit`, `/admin/konten` | Pengguna/role, unit, konten publik |
| `/masuk/{KODE}` | Membuat tiket SSO lalu redirect ke website unit |

### KENDALI — Natara (`kendali-natara-v2`)

SPA yang sudah dibundel + Worker. Cakupan yang terlihat dari kode: proyek & lifecycle, progress harian,
opname/QS, QC (inspeksi kontinu, temuan, verifikasi), CCO/addendum, pengajuan dana, procurement/PR,
vendor & PO, keuangan proyek (SPK, termin, kas), retensi, close-out, absensi/upah, laporan QC/ATI,
audit, informasi publik (`/info`), dan integrasi ke TAJAMA/DAARP/ATI/Bangun Nusa.

### TAJAMA Workspace (`tajama-website`)

- Publik: profil, formulir kerja sama, pendaftaran mitra/vendor, cek status tiket.
- Aplikasi (`/app/`): peluang → penawaran → pekerjaan → keuangan, mitra/vendor, KPI per role,
  HERFEE (penjualan harian, klien, pesanan), pengguna, pengaturan.
- Integrasi: SPK dari Natara, permintaan gambar ke Ruaka, material ke Bangun Nusa, tagihan antar
  unit.

### Bangun Nusa (`bangun-nusa`)

Katalog & harga publik, order unit (terima/nego/sebagian/tolak), stok & opname, pembelian
supplier, kasir penjualan umum, pengiriman & surat jalan, tagihan internal per order/rekap bulanan,
keuangan, pengguna.

### ATI (`ati-website`)

Publik: profil + daftar keahlian. Internal: tukang (profil, level, nilai skill), asesmen,
pelatihan (peserta, hasil, laporan ke Direksi), permintaan tukang dari Natara, masalah lapangan,
request material ke Bangun Nusa, keuangan/tagihan, pengguna & pengaturan.

### Ruaka Studio (`daarp-website`)

Publik: profil studio. Internal: proyek desain 7 tahap berbobot, daftar gambar & revisi
(R2/Drive), permintaan gambar dari KENDALI/TAJAMA, serah terima + tautan unduh acak, keuangan
proyek, pengguna & pengaturan.

### HERFEE

Menu di dalam TAJAMA: penjualan harian (transaksi, omzet, HPP), klien, pesanan event/catering,
serta modul HERFEE Launch (roadmap, gate, backlog, KPI) yang tersimpan di `herfee_items`.

**Yang tidak ada sebagai layar terpisah:** Opportunity Engine kanban lintas unit, Project 360°
lintas unit, Notification Center lintas unit, Payment Approval terpusat. Fungsi-fungsi itu ada
secara lokal di aplikasi unit (TAJAMA punya pipeline; KENDALI punya proyek & keuangan; Tagihan
antar unit ditangani modul `tagihan-unit`).

---

## 6. Pilot TAJAMA — apa yang benar-benar terjadi

Envision menetapkan TAJAMA sebagai pilot dengan **katalog 21 posisi, 5 responsibilities per
posisi, dan KPI berbobot per posisi**. Implementasi terbaru **tidak** memakai model itu.

Yang ada di TAJAMA:

- **KPI per role**, bukan per posisi: `head_bu`, `komersial`, `produksi`, `finance`, `pic_natara`.
  Setiap role punya 3–5 KPI dengan `target`, `weight`, `unit`, dan sumber `auto` atau `manual`.
- Perhitungan otomatis dari `audit_log`, `quotes`, `jobs`, `job_updates`, dan `finance_entries`.
- Skor bulanan dihitung sebagai rata-rata berbobot, dibatasi 100%.
- Tidak ada `position_catalog`, `position_kpis`, `user_positions`, `kpi_monthly`, atau
  `ensure_my_monthly_kpis`.

**Implikasi:** “pilot TAJAMA” dalam arti katalog posisi belum dimulai. Yang sudah terbukti adalah
pola aplikasi unit mandiri + SSO + KPI berbasis role + integrasi antar unit. Jika klien masih
menginginkan Position Template, itu pekerjaan baru — bukan sesuatu yang tinggal diaktifkan.

---

## 7. Data yang benar-benar dimiliki

### MAW Group OS (`sipatuo-db`)

`units`, `users`, `user_roles`, `sessions`, `inquiries`, `public_content`, `audit_log`,
`aktivasi_akun` (warisan, sudah tidak dipakai).

### KENDALI (`kendali-natara-db-v2`)

`app_records` (model koleksi: `projects`, `users`, `rabs`, `surat`, `tukang`, `pelatihan`, `aset`,
`proyeksi`, `vendor`, `po`, dan koleksi workflow lain), `app_sessions`, `app_login_attempts`,
`kendali_audit_log`, `unit_bills`, tabel identitas/permission, serta tabel proyek/role dari
migrasi awal.

### TAJAMA (`tajama-db`)

`users`, `sessions`, `opportunities`, `partners`, `quotes`, `jobs`, `job_updates`,
`finance_entries`, `partner_applications`, `client_inquiries`, `attachments`, `tasks`, `settings`,
`counters`, `audit_log`, `rate_limits`, `job_links`, `client_visible`, `unit_jobs`,
`unit_complaints`, `outbox`, `material_requests`, `sso_jti`, `herfee_sales`, `herfee_clients`,
`herfee_orders`, `herfee_items`.

### Bangun Nusa (`bangun-nusa-db`)

`users`, `sessions`, `audit_log`, `sso_jti`, `units`, `pengaturan`, `counters`, `materials`,
`stock_movements`, `purchases`, `purchase_items`, `sales`, `sales_items`, `orders`, `order_items`,
`deliveries`, `delivery_items`, `order_events`, `outbox`, `internal_invoices`,
`internal_invoice_orders`, `kas`, `tu_tagihan`, `tu_berkas`, `tu_log`, `tu_outbox`.

### ATI (`ati-db`)

`users`, `sessions`, `audit_log`, `sso_jti`, `counters`, `pengaturan`, `skills`, `tukang`,
`tukang_skill`, `asesmen`, `pelatihan`, `pelatihan_peserta`, `permintaan`, `penugasan`, `masalah`,
`evaluasi`, `material_requests`, `outbox`, `pelatihan_laporan`, `kas`, `tu_tagihan`, `tu_berkas`,
`tu_log`, `tu_outbox`.

### Ruaka Studio (`daarp-db`)

`users`, `sessions`, `audit_log`, `sso_jti`, `counters`, `pengaturan`, `proyek`, `tahap`, `gambar`,
`berkas`, `gambar_revisi`, `permintaan`, `serah_terima`, `outbox`, `pembayaran`, `kas`,
`tu_tagihan`, `tu_berkas`, `tu_log`, `tu_outbox`.

**Tidak ada** tabel `finance_entries` terpusat, `obligations`, `intercompany_transactions`, atau
`payment_requests` lintas unit seperti di envision. Yang ada: kas per unit, tagihan antar unit
(`tu_tagihan`), dan ringkasan keuangan yang dikirim ke MAW.

---

## 8. Bentuk teknis yang dipakai

- **Cloudflare Workers** ES module, tanpa framework dan tanpa build step (kecuali KENDALI yang
  menyajikan SPA yang sudah dibundel).
- **D1 (SQLite)** per unit; **R2** untuk berkas Ruaka dan KENDALI; **KV** untuk lampiran TAJAMA.
- **Service Binding** antar Worker dalam akun Cloudflare yang sama
  (`UNIT_NK`, `UNIT_BN`, `UNIT_ATI`, `UNIT_DAARP`); fallback ke HTTPS biasa bila binding tidak ada.
- **Cron** untuk outbox dan bersih-bersih. Catatan: akun gratis dibatasi 5 cron, sehingga ATI dan
  Ruaka memproses outbox "sambil lalu" saat ada kunjungan.
- **Auth**: password PBKDF2-SHA256 (100.000 iterasi) + cookie sesi `HttpOnly; Secure;
  SameSite=Lax`. Tidak ada Supabase atau OAuth. Backend unit tidak memakai framework; KENDALI
  menyajikan bundel SPA yang sudah dibangun (termasuk pustaka xlsx dan PDF di `public/`).
- **SSO**: tiket HMAC 60 detik, sekali pakai (`sso_jti`).
- **Integrasi antar unit**: HMAC-SHA256 atas `${ts}.${body}`, ditandatangani dengan kunci pasangan.
- **Email**: hanya KENDALI yang punya jalur email (Google Apps Script relay, `EMAIL_PROVIDER=gas`).
  Unit lain belum mengirim email.
- **PWA/offline**: hanya KENDALI (`sw.js`, `offline.html`). Unit lain belum.

---

## 9. Yang masih ditunda atau belum ada

1. **AZETTA** — belum ada aplikasi, hanya unit di MAW.
2. **Position Template / katalog posisi / KPI per posisi** — tidak ada di paket terbaru.
3. **Approval pendaftaran pengguna** — diganti provisioning otomatis setelah verifikasi password
   unit; tidak ada antrean `PENDING`.
4. **Akses granular lintas unit** — belum ada. Akses ditentukan role di masing-masing unit.
5. **Sinkronisasi data penuh ke MAW** — MAW menerima **ringkasan agregat + daftar terbatas**
   (umumnya 40–60 record terbaru per unit), bukan sinkronisasi record-level atau histori. Tidak
   ada change feed, cursor, atau normalized store.
6. **Audit terpusat** — audit tersebar di tiap unit; MAW menampilkan ringkasan dan riwayat tagihan.
7. **Mitra KSPPS SKI / Rumsy / Rumani** — tidak ada implementasi.
8. **Notifikasi lintas aplikasi** — belum ada; KENDALI punya notifikasi email sendiri.
9. **Bilingual EN/ID** — tidak ada; UI Indonesia.
10. **WhatsApp** — tidak ada.

---

## 10. Pertanyaan yang masih benar-benar terbuka

Ini bukan celah envision lagi, melainkan keputusan produk yang belum diambil di kode:

1. **Apakah Position Template tetap menjadi arah?** Jika ya, ia harus dibangun di atas role yang
   sudah ada; jika tidak, dokumentasi dan ekspektasi klien perlu dikoreksi.
2. **Apakah MAW boleh menulis ke unit?** Saat ini MAW hanya membaca ringkasan dan mengirim
   tanggapan laporan pelatihan. Semua aksi operasional ada di unit.
3. **Apakah ringkasan agregat cukup?** MAW tidak menyimpan data record-level maupun histori,
   sehingga tidak bisa melakukan drill-down penuh, rekonsiliasi per record, atau analitik
   historis lintas unit.
4. **Siapa pemilik akun unit?** Setiap unit punya database dan admin sendiri. Belum ada kebijakan
   serah terima akun, rotasi admin, atau pencabutan akses terpusat.
5. **Bagaimana ketersediaan saat unit down?** MAW menampilkan “Gagal dibaca”; bila masih ada
   hasil dalam cache 5 menit, hasil itu yang dipakai. Tidak ada SLA atau retry terjadwal untuk
   ringkasan.
6. **Apakah HERFEE akan mandiri?** Saat ini menumpang TAJAMA; jika dipisah, perlu worker, D1, dan
   kunci SSO sendiri.
7. **Apakah AZETTA akan dibangun?** Belum ada kode; alur properti di envision belum terwujud.
8. **Retensi dan kepemilikan data** — semua D1/R2/KV ada di akun Cloudflare klien; belum ada
   kebijakan backup/retensi tertulis di paket.
9. **Kepatuhan PII** — data tukang (nama, kontak, upah) dan data pelanggan tersebar di unit;
   belum ada klasifikasi atau retensi.

---

## 11. Ringkasan yang perlu dipegang

MAW Group OS yang dikirim klien pada 2 Desember 2026 **bukan lagi prototipe**: ia adalah enam
Worker Cloudflare (MAW, KENDALI, Ruaka, Bangun Nusa, ATI, TAJAMA) yang saling terhubung dengan
SSO tiket dan HMAC, ditambah modul HERFEE di dalam TAJAMA, dengan MAW sebagai
pintu login dan dasbor konsolidasi read-only. Yang sudah terbukti: keuangan grup yang
mengeliminasi transaksi antar unit, tagihan antar unit dua sisi, pesanan pekerjaan/gambar/
tenaga/material lintas unit, dan aplikasi kerja nyata di Natara, TAJAMA, Bangun Nusa, ATI, dan
Ruaka Studio. Yang belum: Position Template, AZETTA, mitra pembiayaan, sinkronisasi record-level,
dan audit terpusat. Dokumen kontrak integrasi yang sesuai dengan kode ada di
[Standar Integrasi Aplikasi Unit](./api/business-unit-api-standard.md) dan
[OpenAPI 3.1](./api/openapi-business-unit.v1.yaml).
