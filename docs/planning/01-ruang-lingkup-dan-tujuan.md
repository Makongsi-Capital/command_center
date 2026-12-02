# 01 — Ruang Lingkup & Tujuan

> Kembali ke [index](./README.md) · [sebelumnya](./00-ringkasan-eksekutif.md) · [berikutnya](./02-arsitektur.md)

---

## 1. Tujuan dan non-tujuan

### Tujuan

| # | Tujuan | Ukuran keberhasilan |
|---|---|---|
| G1 | Satu pintu tata kelola grup | Direksi menyelesaikan review bulanan tanpa membuka 5+ aplikasi |
| G2 | Identitas dan akses terpusat | Satu akun grup, role per unit, audit perubahan akses |
| G3 | Konsolidasi keuangan yang dapat diaudit | Revenue eksternal dan intercompany terpisah; eliminasi antar unit terlihat |
| G4 | Integrasi BU yang standar | Semua BU lulus conformance L1 sebelum go-live |
| G5 | KPI dan posisi yang konsisten | KPI periodik dihitung dari definisi yang sama untuk semua unit |
| G6 | Operasi yang aman dan terukur | Backup teruji, alert aktif, RTO/RPO disepakati |
| G7 | Fondasi yang tidak mengunci vendor | Docker + PostgreSQL + Bun; dapat dipindah host |

### Non-tujuan

- Membangun aplikasi operasional BU.
- Menggantikan KENDALI, TAJAMA, Bangun Nusa, ATI, atau Ruaka.
- Menjadi akuntansi pajak/GL penuh.
- Menjadi mesin payroll.
- Menjadi penyimpanan dokumen operasional BU.
- Menjadi API gateway publik untuk pihak eksternal.
- Memakai Cloudflare Workers/D1/R2/KV dalam bentuk apa pun.

---

## 2. Persona dan peran

| Persona | Kebutuhan utama | Hak di Command Center |
|---|---|---|
| **Direksi / Board** | Melihat konsolidasi grup, alert, dan tren | Baca seluruh grup; tidak mengubah data operasional |
| **System Admin** | Mengelola pengguna, role, unit, integrasi | Akses penuh konfigurasi dan audit |
| **Head BU** | Melihat performa unit dan KPI | Baca unit sendiri; approve KPI/posisi tertentu |
| **Finance grup** | Melihat kas, piutang, utang, tagihan antar unit | Baca laporan; verifikasi data tertentu |
| **Integration Admin** | Menghubungkan BU, memantau sync/webhook | Kelola client, retry, backfill |
| **Auditor** | Menelusuri perubahan dan akses | Baca audit log; tanpa akses tulis |
| **Tim BU (eksternal)** | Menyediakan API dan data unit | Tidak memakai UI Command Center |

## 3. Asumsi dan ketergantungan

| Asumsi | Dampak jika salah |
|---|---|
| Setiap BU memiliki tim/penanggung jawab teknis | Onboarding BU akan menjadi pekerjaan Command Center |
| BU dapat menyediakan PostgreSQL sendiri | Tidak boleh dialihkan ke database Command Center |
| Ada domain dan TLS untuk `cc.mawgroup.id` | Deployment publik tertunda |
| Ada host Docker (VPS/on-prem) dengan resource cukup | Perlu penyesuaian kapasitas |
| Direksi bersedia memakai satu akun grup | Perlu keputusan IdP |
| Data operasional BU sudah cukup bersih | Rekonsiliasi awal akan memakan waktu |
| Tidak ada kebutuhan go-live serentak semua unit | Roadmap bisa bertahap per unit |

**Ketergantungan eksternal:**

- Tim BU untuk implementasi API dan migrasi data.
- Pemilik akun/domain untuk DNS dan sertifikat TLS.
- Pemilik proses bisnis untuk definisi KPI, posisi, dan approval.
- Auditor/internal control untuk retensi dan akses.

---
