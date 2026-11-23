# MAW Group OS — Apa yang Diinginkan Klien

> **Status:** Hanya referensi. Dokumen ini merangkum paket envision klien di
> [`docs/clients_files/app/`](./clients_files/app/) (`app.js`, `index.html`,
> `PATCH_TAJAMA_ROLE_WORK_KPI_v1_7.sql`, `README_PATCH_v1_7.txt`).
> Paket tersebut adalah **envision produk / prototipe kerja**, bukan basis kode yang harus kami
> kembangkan. Paket ini ada agar kami dapat melihat perilaku, layar, model data, dan aturan yang
> diharapkan klien.
>
> **Sumber:** MAW Group, diinisiasi oleh Eng. Tagline footer yang dipakai di seluruh aplikasi:
> *“Source & Initiator — Eng · Allah makes the way. Eng just drives.”*

---

## 1. Permintaan dalam satu kalimat

Klien ingin **satu sistem operasi untuk seluruh MAW Group** — satu aplikasi web tempat Board
melihat performa seluruh grup, setiap Business Unit menjalankan pekerjaannya sendiri, unit-unit
saling bertransaksi dan meminta pekerjaan satu sama lain sebagai B2B nyata, dan **posisi setiap
karyawan menentukan workspace, jobdesk, KPI, dan akses menunya**.

Saat ini klien memiliki tujuh bisnis terpisah yang dikoordinasikan secara manual. Mereka ingin
grup berperilaku seperti satu perusahaan tanpa berpura-pura unit-unitnya adalah satu perusahaan:
**transaksi internal harus tetap terlihat sebagai internal**, dan setiap unit harus diukur
berdasarkan kemampuannya berdiri sendiri.

---

## 2. Bisnis yang dimodelkan aplikasi ini

### Business Unit (semua di bawah holding MAW)

| Kode | Nama | Peran dalam grup |
|---|---|---|
| `HOLDING` | MAW Group | Holding & tata kelola eksekutif |
| `AZETTA` | AZETTA | Pengembangan properti |
| `DAARP` | DAARP Architect's Studio | Desain & perencanaan (DED, kesiapan desain) |
| `NATARA` | Natara Konstruksi | Pelaksanaan konstruksi |
| `BANGUN_NUSA` | Bangun Nusa | Pasokan material & demand forecasting |
| `TAJAMA` | TAJAMA | Manufaktur & pekerjaan spesialis; inovasi berbasis proyek |
| `ATI` | Akademi Tukang Indonesia | Pengembangan tenaga kerja / pool tenaga terampil |
| `HERFEE` | HERFEE | Coffee & botanical lab (brand experience / living lab) |

### Mitra ekosistem (di luar grup, bukan Business Unit)

- **KSPPS SKI** — mitra pembiayaan syariah eksternal.
- **Rumsy** — program pembiayaan konstruksi.
- **Rumani** — program pembelian aset dengan cicilan.

Mitra muncul hanya ketika mereka memiliki **transaksi langsung dengan unit MAW**. Aplikasi secara
eksplisit menyatakan bahwa ini adalah hubungan ekosistem, bukan anak perusahaan.

### Alur grup yang diharapkan

```
MAW Group (holding / kendali board)
   └─> AZETTA (pengembangan properti)
         └─> Natara (pelaksanaan konstruksi)
               └─> TAJAMA / ATI / Bangun Nusa (spesialis · tenaga kerja · material)

KSPPS SKI ──> Rumsy ──> Natara / DAARP        (pembiayaan → kontraktor / perancang)
Rumani ────> AZETTA / TAJAMA                  (pembelian aset → pembeli / kewajiban lahan)
```

Logika komersial yang dimaksud: AZETTA menciptakan proyek, Natara mengeksekusinya, dan
Natara/DAARP mengirim **sinyal awal pekerjaan spesialis** ke TAJAMA sebelum vendor dipilih.
ATI memasok tenaga kerja; Bangun Nusa memasok material.

---

## 3. Prinsip inti klien

Prinsip-prinsip ini berulang di seluruh envision dan harus diperlakukan sebagai niat yang tidak
bisa ditawar.

1. **Mulai dari nol — tanpa sejarah yang direkayasa.**
   Aplikasi dibuka dengan `Opening Balance = 0`. Tidak ada data historis yang diisi ulang atau
   direkayasa; setiap proyek, kewajiban, transaksi, dan KPI dihitung sejak go-live.

2. **Hanya angka nyata.**
   - Sebuah **peluang bukan revenue** sampai dimenangkan dan ditransaksikan.
   - **Revenue internal (intercompany) dipisahkan dari revenue eksternal.** KPI Board adalah
     *External Revenue* — uang yang benar-benar berasal dari luar ekosistem.
   - **Pinjaman Holding dicatat sebagai kewajiban**, bukan hibah.

3. **Berbasis tanggung jawab, bukan departemen.**
   Pergeseran v1.7 eksplisit: *“MAW OS berubah dari Business Unit-centric menjadi
   Responsibility-Based Operating System.”* Staf tidak masuk ke dashboard perusahaan yang luas —
   mereka masuk ke **My Workspace** yang dibangun dari **Position Template** mereka.

4. **Posisi adalah unit kendali.**
   Posisi menentukan: jobdesk/tanggung jawab, set KPI, role default, dan modul yang terlihat.
   Posisi tetap ada di katalog meskipun belum ada yang mengisi — **kursi kosong tetap terlihat**
   agar organisasi target selalu tampil di layar.

5. **Tidak ada akses yang diberikan sendiri.**
   Pengguna boleh mendaftar sendiri dan *mengklaim* unit/posisi, tetapi mereka tidak melihat data
   perusahaan sampai System Admin menyetujui unit dan role final. Akses yang diklaim sendiri
   tidak pernah menjadi akses nyata.

6. **Semua dapat diaudit.**
   Create, update, approval, perubahan role, dan penugasan posisi ditulis ke audit trail dengan
   user, unit, dan timestamp. Row-Level Security diharapkan di level database.

7. **Bilingual, Indonesia-first.**
   Label UI berbahasa Inggris dengan penjelasan Bahasa Indonesia di bawahnya (mis. *Revenue* /
   “Pendapatan tercatat sejak sistem dimulai”). Seluruh copy bisnis berbahasa Indonesia.

---

## 4. Siapa yang login, dan apa yang mereka lihat

### Role

| Role | Pemegang yang dimaksud | Catatan |
|---|---|---|
| `system_admin` | Pemilik platform / IT | Akses tertinggi; mengelola user, role, posisi; tidak dapat diubah di tabel user; di-bootstrap sekali via SQL |
| `board` | HOLDING saja | Visibilitas seluruh grup; dapat berpindah workspace Business Unit |
| `head_bu` | Kepala Business Unit | Visibilitas penuh unit |
| `manager` | GM / manajer fungsional | Modul unit sesuai position template |
| `finance` | Finance unit | Finance, intercompany, payments |
| `admin` | Administrasi unit / admin komersial | Opportunity, project, request |
| `operational` | Staf pelaksana | Projects, requests |
| `read_only` | Pengamat | Hanya baca |

Business Unit **tidak boleh** memakai role `board` — klien menyatakan Board khusus HOLDING.

### Dua “rumah” yang berbeda

- **Board / System Admin** → *Executive Command Center*: KPI seluruh grup, tabel kesehatan BU,
  board alert, opportunity pulse, recent activity.
- **Semua pengguna lain** → *My Workspace*: judul dan tujuan posisi, skor KPI bulanan, tugas
  aktif, notifikasi yang belum dibaca, stage posisi, tanggung jawab, My Tasks, My Access (modul
  yang diizinkan), dan tabel KPI bulan berjalan.

### Model akses modul

- Board dan System Admin melihat semuanya.
- Pengguna lain hanya melihat modul yang tercantum di **Position Template** mereka
  (`default_modules`), ditambah `dashboard` dan `notifications` yang selalu ada.
- Jika belum ada posisi, panel “Position Not Assigned” mengarahkan pengguna menghubungi System
  Admin; tabel KPI tetap kosong sampai template ditetapkan.
- `Users & Access`, `Business Units`, dan `Ecosystem Map` hanya untuk Board/Admin.
- `ATI Workforce` hanya terlihat oleh pengguna ATI yang memiliki modul tersebut.

---

## 5. Layar yang diharapkan klien

### Struktur navigasi (sebagaimana dirancang)

| Grup | Layar | Yang diinginkan klien |
|---|---|---|
| **CORE** | Executive Command Center | Ringkasan grup: external revenue, outstanding pinjaman Holding, nilai qualified opportunity, critical alert, kesehatan BU, board alert, opportunity pulse, recent activity |
| | Business Units | Kartu per BU dengan revenue dan kewajiban; klik untuk membuka workspace unit tersebut |
| | Ecosystem Map | Visual alur holding → unit → partner |
| **BUSINESS** | Opportunity Engine | Kanban per stage: Signal → Identified → Qualified → Estimating → Proposal → Negotiation → Won (Lost juga ada). Unit mengirim sinyal ke unit lain; nilai bersifat indikatif, bukan revenue |
| | Project 360° | Satu Project ID menghubungkan desain, konstruksi, material, tenaga kerja, pekerjaan spesialis, finance, issue, dan opportunity |
| | Requests & Workflow | Permintaan lintas unit dengan requester, receiver, project, type, priority, due date, PIC, dan status |
| **FINANCE** | Finance & Obligations | Utang, piutang, payable, cash, OPEX, dan kewajiban — semuanya sejak go-live, opening balance nol |
| | Intercompany Transactions | Perdagangan B2B nyata antarunit (buyer, seller, description, value, status) |
| | Payment Approval | Finance unit sendiri yang menyetujui pembayaran unitnya; Holding melihat audit trail tetapi **bukan** approver default |
| **PEOPLE & SYSTEM** | ATI Workforce | Database tenaga kerja: skill, level, ketersediaan, proyek yang ditugaskan |
| | Notification Center | Notifikasi in-app per event; status email dilacak (provider belum ada) |
| | Users & Access | Approval pendaftaran, pengeditan user aktif, suspend, penugasan posisi, katalog posisi TAJAMA dengan kursi FILLED/VACANT |

### Detail perilaku yang jelas penting bagi klien

- **Quick Entry** dari dashboard: project, opportunity, cross-unit request, finance entry,
  obligation, payment request.
- **Financial entry** types: Revenue, Expense, Receivable, Payable. Source: External,
  Intercompany, Holding, program KSPPS.
- **Obligation** types: Holding Loan, Rumsy, Rumani, Trade Payable, Other — dengan original value,
  paid, monthly instalment, dan outstanding yang diturunkan.
- **Request** types: Manpower, Material, Specialist, Design, R&D, Payment, General.
- **Project origin**: External direct, Rumsy, AZETTA, Internal MAW, Other.
- **Worker** status: Available, Assigned, Training, Leave, Not Active; level Beginner /
  Intermediate / Advanced.
- **Opportunity confidence**: Low / Medium / High.
- **Notifications** membawa priority (Info / Important / Critical / Action Required), unit tujuan,
  dan tautan kembali ke objek penyebabnya.
- **Lensa khusus unit**:
  - TAJAMA — *Revenue Radar* (sinyal dari RAB Natara, early design DAARP, direct AZETTA, dan pasar
    eksternal) serta *Road to Independence* (kemampuan membiayai OPEX dan kewajiban tanpa
    dukungan Holding).
  - NATARA — *RAB Intelligence → TAJAMA*: mengirim paket pekerjaan potensial sebelum vendor dipilih.
  - DAARP — *Early Design Signal*: menandai potensi pekerjaan spesialis sebelum RAB final ada.
  - AZETTA — *Direct Opportunity & koneksi Rumani*.
  - BANGUN_NUSA — *Material Demand Forecast* dari Natara, TAJAMA, dan unit lain.
  - ATI — *Workforce Command*.

---

## 6. Pilot TAJAMA — templat untuk seluruh grup

Klien **tidak** meluncurkan ini ke semua orang sekaligus. TAJAMA adalah pilot. Setelah alurnya
terbukti, pola yang sama direplikasi ke Natara, DAARP, AZETTA, Bangun Nusa, ATI, dan HERFEE.

### Katalog posisi (TAJAMA)

Kursi memiliki stage: `INITIAL_7` (formasi awal), `TARGET` (rekrutmen berikutnya), `FUTURE`
(struktur lanjutan). Kursi kosong tetap terdaftar.

| Kode | Posisi | Departemen | Level | Stage | Role default |
|---|---|---|---|---|---|
| `TJ_HEAD_BU` | Head Business Unit — TAJAMA | Executive | HEAD_BU | INITIAL_7 | head_bu |
| `TJ_GM` | General Manager — TAJAMA | Executive | GM | TARGET | manager |
| `TJ_BD` | Product & Business Development | Commercial | STAFF | INITIAL_7 | admin |
| `TJ_CONTENT` | Content & Marketing Support | Marketing | STAFF | INITIAL_7 | admin |
| `TJ_RND` | Product Innovation & R&D | Product & R&D | STAFF | INITIAL_7 | operational |
| `TJ_QS_PC` | QS & Project Control | Engineering & Project Control | STAFF | INITIAL_7 | admin |
| `TJ_PARTNER_OPS` | Partner Operations & Procurement | Operations & Supply | STAFF | INITIAL_7 | operational |
| `TJ_FACILITY_SUP` | Workshop / Facility Supervisor | Workshop & Facility | SUPERVISOR | INITIAL_7 | operational |
| `TJ_MFG_MANAGER` | Manufacturing Operations Manager | Manufacturing | MANAGER | TARGET | manager |
| `TJ_QC` | QA/QC Verification | Quality | FUNCTIONAL | TARGET | operational |
| `TJ_FINANCE` | Finance & Administration | Finance & Administration | STAFF | TARGET | finance |
| `TJ_ACCOUNT_EXEC` | Account Executive | Commercial | STAFF | FUTURE | admin |
| `TJ_COMM_ADMIN` | Commercial Admin | Commercial | STAFF | FUTURE | admin |
| `TJ_RND_ASSIST` | R&D Assistant | Product & R&D | STAFF | FUTURE | operational |
| `TJ_ESTIMATOR` | Estimator / QS Staff | Engineering & Project Control | STAFF | FUTURE | admin |
| `TJ_PROC_STAFF` | Procurement Staff | Operations & Supply | STAFF | FUTURE | operational |
| `TJ_PROD_SUP` | Production Supervisor | Manufacturing | SUPERVISOR | FUTURE | operational |
| `TJ_QC_INSPECTOR` | QC Inspector | Quality | STAFF | FUTURE | operational |
| `TJ_FIN_ADMIN` | Finance Admin | Finance & Administration | STAFF | FUTURE | finance |
| `TJ_CONTENT_CREATOR` | Content Creator | Marketing | STAFF | FUTURE | admin |
| `TJ_FACILITY_STAFF` | Facility Staff | Workshop & Facility | STAFF | FUTURE | operational |

Setiap posisi membawa **purpose** dalam Bahasa Indonesia (mengapa kursi itu ada) ditambah 5
**responsibilities**. Contoh — Head BU: “Memastikan TAJAMA tumbuh menjadi unit bisnis yang
profitable, mandiri, dan scalable.”

### Model KPI

- Setiap posisi memiliki **KPI berbobot** (biasanya 4–6), masing-masing dengan: nama Inggris +
  Indonesia, target, unit, arah, dan **source type**.
- Arah: `HIGHER_BETTER`, `LOWER_BETTER`, `ZERO_BETTER` (nol insiden/defect).
- Source type menunjukkan ambisi otomasi klien:
  `TRANSACTION_GENERATED`, `PROJECT_GENERATED`, `SYSTEM_GENERATED`, `MANUAL_VERIFIED`.
- **Baris KPI bulanan dibuat otomatis** dari template posisi (`ensure_my_monthly_kpis`), bukan
  diketik manual.
- **Actual dimulai manual** (“Update Actual”) tetapi klien berniat mengotomatiskannya dari
  aktivitas operasional pada fase berikutnya.
- Penilaian berbobot dan dibatasi 100%; My Workspace menampilkan satu **Monthly KPI Score**.
- Contoh set KPI Head BU: Revenue Achievement 25%, Gross Margin Achievement 20%,
  Qualified Pipeline Coverage 15%, Cash Self-Sufficiency 20%, Holding Dependency 10%
  (semakin rendah semakin baik), Business Unit KPI Score 10%.

### Pekerjaan

- `work_items` adalah tugas pribadi: judul, deskripsi, prioritas (Normal/High/Critical), status,
  due date, source.
- Tugas muncul di **My Tasks** pada My Workspace; penyelesaiannya satu klik.

### Alur onboarding yang didemonstrasikan klien

1. Admin menetapkan **Unit** pengguna (mis. TAJAMA) dan **Role** (mis. Admin).
2. Admin memilih **Position Template** (mis. *Product & Business Development* atau
   *Content & Marketing Support*).
3. Save Access → KPI bulanan dibuat dari template.
4. Pengguna logout/login → melihat **My Workspace + My KPI + My Tasks + My Access**.

---

## 7. Data yang ingin dimiliki klien

Objek inti yang tersirat dari envision:

`profiles` · `business_units` · `position_catalog` · `position_kpis` · `user_positions` ·
`kpi_monthly` · `work_items` · `projects` · `opportunities` · `requests` · `finance_entries` ·
`obligations` · `intercompany_transactions` · `payment_requests` · `workers` ·
`material_requests` · `design_signals` · `project_progress` · `notifications` · `audit_logs`

Klien juga menyiratkan view turunan: pembagian revenue grup (eksternal vs intercompany),
kesehatan BU, cakupan pipeline, buku kewajiban, ketersediaan tenaga kerja.

---

## 8. Bentuk teknis yang didemonstrasikan klien

Ini adalah pengaturan prototipe klien sendiri, berguna sebagai sinyal ekspektasi — bukan mandat.

- **Aplikasi single-page statis**: HTML biasa + satu `app.js` besar, tanpa framework, tanpa build
  step.
- **Supabase** untuk auth, Postgres, Row-Level Security, dan realtime (`@supabase/supabase-js@2`
  dari CDN). `config.js` menyimpan `SUPABASE_URL` dan `SUPABASE_ANON_KEY` (hanya anon key).
- **Netlify** (atau GitHub Pages); `_headers` menonaktifkan cache pada HTML/JS/config.
- **Cenderung PWA**: `manifest.json`, viewport mobile dengan `viewport-fit=cover`, warna tema
  `#112b59`; logo per BU di `assets/logos/`.
- **Dua mode**:
  - *Local Pilot* — semuanya di `localStorage`, tanpa akun, untuk demo dan uji alur.
  - *Connected Realtime* — database Supabase bersama, login, approval, RLS, audit, notifikasi.
- **Onboarding auth**: pendaftaran mandiri → `PENDING` → approval admin; System Admin pertama
  di-bootstrap sekali dari SQL editor (`bootstrap_first_admin('<email>')`).
- **Fungsi database** untuk kendali akses dan pembuatan KPI: `approve_user_access`,
  `reject_user_access`, `update_user_access`, `suspend_user_access`, `assign_user_position`,
  `ensure_user_monthly_kpis`, `ensure_my_monthly_kpis`.
- **Notifikasi email diantrekan, belum dikirim** — klien mengharapkan provider email
  dikonfigurasi nanti (`email_status = QUEUED`).

Catatan: folder yang dikirim **tidak lengkap** — `styles.css`, `config.js`, `manifest.json`, dan
aset logo yang direferensikan `index.html` tidak ada di zip. Hanya lima file yang tercantum di
atas yang tersedia.

> **Catatan arsitektur (internal):** envision ini memakai satu database. Command Center dapat
> dipisahkan dari aplikasi Business Unit. Topologi yang dipilih: semua API berada dalam satu
> Docker network terisolasi (`maw-internal`); setiap aplikasi memiliki frontend publik yang
> mem-proxy ke API-nya. Kontraknya ada di
> [Standar Integrasi API Business Unit](./api/business-unit-api-standard.md) dan
> [OpenAPI 3.1](./api/openapi-business-unit.v1.yaml).

---

## 9. Yang secara eksplisit ditunda klien

- **Permintaan akses granular lintas unit** — dinyatakan sebagai fase *berikutnya*
  (“tahap berikutnya”).
- **Actual KPI otomatis** — fase dua; entri manual lebih dulu.
- **Pengiriman email** — provider belum dikonfigurasi.
- **Replikasi ke unit lain** — hanya setelah alur TAJAMA lolos.

---

## 10. Poin yang perlu dikonfirmasi sebelum build

Ini adalah celah dalam envision yang secara material memengaruhi desain:

1. **Kedalaman finansial** — apakah ini lapisan pelacakan manajemen, atau harus menjadi akuntansi
   nyata (chart of accounts, jurnal, tutup buku, pajak)? Prototipe berhenti pada entri sederhana.
2. **Rantai approval** — siapa yang menyetujui request lintas unit, kewajiban, actual KPI
   (verifikasi), posisi baru, dan budget? Prototipe hanya mengimplementasikan akses pengguna dan
   approval pembayaran secara penuh.
3. **Pemetaan otomasi KPI** — event sistem mana yang memberi data ke setiap KPI (mis. perubahan
   tabel apa yang membuat “Lead Follow-Up SLA” benar), dan siapa yang memverifikasi KPI
   `MANUAL_VERIFIED`.
4. **Granularitas akses** — aturan visibilitas lintas unit di luar “unit yang sama atau board”;
   klien sendiri menandai akses granular lintas unit sebagai pekerjaan mendatang.
5. **Position template untuk enam unit lainnya** — hanya katalog TAJAMA yang ada. Apakah setiap BU
   mendapat katalog sendiri, dan siapa yang memeliharanya?
6. **Pengiriman notifikasi** — provider email, template, aturan eskalasi, dan apakah WhatsApp
   diharapkan (umum di operasi Indonesia, tetapi tidak ditampilkan).
7. **Offline / mobile** — apakah PWA dengan dukungan offline diharapkan, atau web-only?
8. **Skala dan histori** — berapa pengguna per unit, dan apakah impor keuangan historis
   benar-benar tidak mungkin dalam jangka panjang?
9. **Branding dan bahasa** — konfirmasi UI bilingual (EN/ID) dan apakah baris footer
   “Source & Initiator — Eng” memang branding produk yang disengaja.
10. **Kepemilikan dan retensi data** — siapa pemilik proyek Supabase, kebijakan backup, dan
    berapa lama audit log harus disimpan.
11. **Peran Command Center** — apakah hanya tempat pelaporan/pusat data bagi seluruh Business
    Unit, atau juga *front door* operasional? Envision menunjukkan keduanya; keputusan ini
    menentukan apakah Command Center boleh menulis ke aplikasi BU.
12. **Aliran POST Command Center → BU** — apakah Command Center boleh mengirim perintah tulis
    (mis. request/opportunity lintas unit) ke API BU, atau semua aksi operasional dilakukan di
    frontend BU masing-masing? Jika tidak ada POST, Command Center cukup pull + webhook.

---

## 11. Ringkasan satu paragraf yang perlu dipegang

MAW Group OS adalah envision klien tentang **satu sistem operasi yang dapat diaudit untuk holding
dengan tujuh unit**: visibilitas tingkat Board dengan revenue eksternal-vs-internal yang jujur,
B2B intercompany yang nyata, satu Project ID yang mengikat pekerjaan setiap unit, dan — sejak
v1.7 — workspace, jobdesk, KPI, serta menu setiap karyawan diturunkan dari **Position Template**
formal alih-alih departemen. TAJAMA adalah pilot; katalog posisi, KPI berbobot, pembuatan KPI
bulanan, dan My Workspace berbasis posisi adalah pola yang akan direplikasi ke Natara, DAARP,
AZETTA, Bangun Nusa, ATI, dan HERFEE, dengan akses granular lintas unit sebagai milestone
berikutnya.
