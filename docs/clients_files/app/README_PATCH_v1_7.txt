MAW GROUP OS — PATCH v1.7 TAJAMA ROLE–WORK–KPI PILOT

TUJUAN
MAW OS berubah dari Business Unit-centric menjadi Responsibility-Based Operating System.

SETELAH PATCH:
- Staff login ke My Workspace, bukan dashboard luas.
- My Workspace menampilkan Position, Jobdesk, KPI, My Tasks dan My Access.
- System Admin dapat menetapkan Position Template pada user aktif.
- Position menentukan modul/menu yang boleh dilihat.
- KPI bulanan otomatis dibuat dari template posisi.
- Actual KPI tahap awal dapat di-update manual; fase berikutnya diotomatisasi dari aktivitas.
- TAJAMA memiliki Position Catalogue lengkap: INITIAL_7 + TARGET + FUTURE.
- Posisi yang belum diisi tetap terlihat VACANT.

INSTALL FRONTEND
1. Copy app.js + index.html + _headers ke folder MAW Group OS utama.
2. Replace app.js dan index.html.
3. JANGAN ganti config.js.
4. ZIP folder MAW Group OS utama.
5. Deploy ZIP ke Netlify.
6. Setelah Published buka URL utama + Command Shift R.
7. Pastikan CONNECTED REALTIME · v1.7.

INSTALL DATABASE
1. Buka PATCH_TAJAMA_ROLE_WORK_KPI_v1_7.sql.
2. Copy semua.
3. Supabase → SQL Editor → Database.
4. Paste → Run sekali.
5. Harus muncul:
   MAW GROUP OS v1.7 TAJAMA ROLE-WORK-KPI OK

SETELAH INSTALL
1. Login Eng → Users & Access.
2. Cari Tajama Admin.
3. Pastikan Unit = TAJAMA, Role = Admin.
4. Pilih Position Template, misalnya:
   Product & Business Development
   atau Content & Marketing Support
   sesuai pekerjaan user.
5. Klik Save Access.
6. User TAJAMA logout/login ulang.
7. User akan melihat My Workspace + My KPI + My Tasks + My Access.

CATATAN
- Ini pilot TAJAMA.
- Setelah alurnya lolos, pola sama direplikasi ke Natara, DAARP, AZETTA, Bangun Nusa, ATI, HERFEE.
- Cross-unit granular access request akan menjadi tahap berikutnya.
