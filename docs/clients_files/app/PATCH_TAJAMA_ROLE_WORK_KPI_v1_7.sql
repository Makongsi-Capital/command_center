-- ==========================================================
-- MAW GROUP OS v1.7 — TAJAMA ROLE–WORK–KPI PILOT
-- Safe patch: does NOT reset existing MAW data.
-- Run once in Supabase SQL Editor with source = Database.
-- ==========================================================

create extension if not exists pgcrypto;

-- 1. POSITION CATALOG
create table if not exists public.position_catalog(
  code text primary key,
  unit_code text not null references public.business_units(code),
  department text not null,
  title_en text not null,
  title_id text,
  level text not null,
  seat_stage text not null default 'TARGET',
  default_role public.user_role,
  purpose_id text,
  responsibilities jsonb not null default '[]'::jsonb,
  default_modules text[] not null default array['dashboard','notifications'],
  sort_order integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.position_kpis(
  id uuid primary key default gen_random_uuid(),
  position_code text not null references public.position_catalog(code) on delete cascade,
  kpi_code text not null,
  name_en text not null,
  name_id text,
  weight numeric not null default 0,
  target_value numeric not null default 0,
  target_unit text,
  direction text not null default 'HIGHER_BETTER',
  source_type text not null default 'MANUAL_VERIFIED',
  description_id text,
  sort_order integer not null default 100,
  active boolean not null default true,
  unique(position_code,kpi_code)
);

create table if not exists public.user_positions(
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  position_code text not null references public.position_catalog(code),
  active boolean not null default true,
  assigned_by uuid references public.profiles(user_id),
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.work_items(
  id uuid primary key default gen_random_uuid(),
  unit_code text not null references public.business_units(code),
  department text,
  assigned_to uuid not null references public.profiles(user_id) on delete cascade,
  title text not null,
  description text,
  priority text not null default 'NORMAL',
  status text not null default 'OPEN',
  due_date date,
  source_type text,
  source_id text,
  created_by uuid references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.kpi_monthly(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  position_code text not null references public.position_catalog(code),
  period date not null,
  kpi_code text not null,
  name_en text not null,
  name_id text,
  weight numeric not null,
  target_value numeric not null,
  target_unit text,
  direction text not null,
  source_type text not null,
  actual_value numeric,
  notes text,
  status text not null default 'OPEN',
  verified_by uuid references public.profiles(user_id),
  verified_at timestamptz,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,period,kpi_code)
);

-- 2. TAJAMA POSITION CATALOG
insert into public.position_catalog
(code,unit_code,department,title_en,title_id,level,seat_stage,default_role,purpose_id,responsibilities,default_modules,sort_order)
values
('TJ_HEAD_BU','TAJAMA','Executive','Head Business Unit — TAJAMA','Kepala Business Unit TAJAMA','HEAD_BU','INITIAL_7','head_bu','Memastikan TAJAMA tumbuh menjadi unit bisnis yang profitable, mandiri, dan scalable.',
 '["Mengendalikan strategi dan target bisnis","Mengendalikan revenue, margin, cash dan kewajiban","Mengendalikan Revenue Radar dan pipeline","Mengembangkan organisasi dan partner","Menentukan prioritas R&D dan kemandirian unit"]',
 array['dashboard','opportunities','projects','requests','finance','intercompany','payments','notifications'],10),
('TJ_GM','TAJAMA','Executive','General Manager — TAJAMA','General Manager TAJAMA','GM','TARGET','manager','Menerjemahkan strategi Head BU menjadi eksekusi lintas fungsi.',
 '["Mengendalikan action plan lintas departemen","Menutup bottleneck operasional","Mengendalikan SLA lintas fungsi","Menyiapkan monthly business review","Menyelaraskan Commercial, Operations, R&D dan Finance"]',
 array['dashboard','opportunities','projects','requests','finance','intercompany','payments','notifications'],20),
('TJ_BD','TAJAMA','Commercial','Product & Business Development','Pengembangan Produk & Bisnis','STAFF','INITIAL_7','admin','Menciptakan demand dan mengubah problem pasar menjadi opportunity.',
 '["Mencari dan mengkualifikasi opportunity","Mengelola follow-up dan proposal","Mengembangkan customer eksternal","Mendokumentasikan customer problem","Mengelola conversion dan repeat opportunity"]',
 array['dashboard','opportunities','projects','requests','notifications'],30),
('TJ_CONTENT','TAJAMA','Marketing','Content & Marketing Support','Dukungan Konten & Marketing','STAFF','INITIAL_7','admin','Membangun awareness dan commercial content untuk mendukung acquisition.',
 '["Menjalankan content plan","Menyediakan commercial asset","Mendokumentasikan project","Mendukung kebutuhan sales","Mengukur lead dari konten"]',
 array['dashboard','projects','requests','notifications'],40),
('TJ_RND','TAJAMA','Product & R&D','Product Innovation & R&D','Inovasi Produk & R&D','STAFF','INITIAL_7','operational','Mengubah problem nyata proyek menjadi knowledge, method, system dan product.',
 '["Mencatat R&D candidate","Menjalankan experiment","Mendokumentasikan hasil validasi","Mengelola knowledge library","Mendorong standardisasi dan productisation"]',
 array['dashboard','projects','requests','notifications'],50),
('TJ_QS_PC','TAJAMA','Engineering & Project Control','QS & Project Control','QS & Project Control','STAFF','INITIAL_7','admin','Menjaga cost, margin, schedule dan visibility setiap project.',
 '["Menyusun estimate dan costing","Mengontrol budget vs actual","Memantau margin project","Memantau schedule dan variance","Memberikan early warning cost overrun"]',
 array['dashboard','opportunities','projects','requests','finance','notifications'],60),
('TJ_PARTNER_OPS','TAJAMA','Operations & Supply','Partner Operations & Procurement','Operasional Partner & Procurement','STAFF','INITIAL_7','operational','Mengelola production partner, procurement, capacity, quality dan delivery.',
 '["Membangun database partner","Mengelola RFQ dan procurement","Memantau capacity partner","Mengendalikan delivery","Mengevaluasi performance partner"]',
 array['dashboard','projects','requests','intercompany','notifications'],70),
('TJ_FACILITY_SUP','TAJAMA','Workshop & Facility','Workshop / Facility Supervisor','Supervisor Workshop & Fasilitas','SUPERVISOR','INITIAL_7','operational','Menjamin kesiapan workshop dan fasilitas dari fase pembangunan sampai operasi.',
 '["Memantau milestone workshop","Menutup issue fasilitas","Mengelola readiness workshop","Menjaga dokumentasi fasilitas","Mengendalikan preventive maintenance setelah operasi"]',
 array['dashboard','projects','requests','notifications'],80),
('TJ_MFG_MANAGER','TAJAMA','Manufacturing','Manufacturing Operations Manager','Manager Operasional Manufaktur','MANAGER','TARGET','manager','Mengontrol produksi internal dan partner agar on-time, efisien dan berkualitas.',
 '["Menyusun production plan","Mengendalikan work order dan capacity","Mengendalikan material readiness","Mengurangi rework dan waste","Menjamin delivery readiness"]',
 array['dashboard','projects','requests','intercompany','notifications'],90),
('TJ_QC','TAJAMA','Quality','QA/QC Verification','Verifikasi QA/QC','FUNCTIONAL','TARGET','operational','Memastikan hasil memenuhi acceptance criteria dan defect ditutup.',
 '["Menjalankan mandatory inspection","Mencatat NCR dan defect","Menjalankan reinspection","Menilai quality partner","Menjaga acceptance criteria"]',
 array['dashboard','projects','requests','notifications'],100),
('TJ_FINANCE','TAJAMA','Finance & Administration','Finance & Administration','Finance & Administrasi','STAFF','TARGET','finance','Menjaga cash, invoice, payment, receivable, payable dan kewajiban TAJAMA.',
 '["Mencatat transaksi keuangan","Mengelola invoice dan collection","Mengelola payable dan payment approval","Memperbarui Holding Loan dan financing obligation","Menyiapkan monthly closing"]',
 array['dashboard','finance','intercompany','payments','requests','notifications'],110),

-- FUTURE / LOWER POSITIONS
('TJ_ACCOUNT_EXEC','TAJAMA','Commercial','Account Executive','Account Executive','STAFF','FUTURE','admin','Mengelola account, follow-up, proposal dan closing.',
 '["Follow-up lead","Menjaga database customer","Menyiapkan proposal","Mencatat aktivitas account","Menjaga repeat order"]',
 array['dashboard','opportunities','projects','requests','notifications'],200),
('TJ_COMM_ADMIN','TAJAMA','Commercial','Commercial Admin','Admin Commercial','STAFF','FUTURE','admin','Menjaga kelengkapan data commercial, quotation dan customer record.',
 '["Input lead dan opportunity","Update quotation","Update customer record","Menjaga dokumentasi commercial","Menyiapkan laporan commercial"]',
 array['dashboard','opportunities','projects','requests','notifications'],210),
('TJ_RND_ASSIST','TAJAMA','Product & R&D','R&D Assistant','Asisten R&D','STAFF','FUTURE','operational','Mendukung dokumentasi experiment, sample, test dan knowledge.',
 '["Menyiapkan sample","Mencatat experiment","Mendokumentasikan hasil test","Mengelola file R&D","Mendukung prototype"]',
 array['dashboard','projects','requests','notifications'],220),
('TJ_ESTIMATOR','TAJAMA','Engineering & Project Control','Estimator / QS Staff','Estimator / Staff QS','STAFF','FUTURE','admin','Menghitung estimate, BOQ dan cost basis untuk project.',
 '["Menyusun estimate","Membuat BOQ","Update cost database","Mendukung margin analysis","Menyelesaikan revisi estimate"]',
 array['dashboard','opportunities','projects','requests','finance','notifications'],230),
('TJ_PROC_STAFF','TAJAMA','Operations & Supply','Procurement Staff','Staff Procurement','STAFF','FUTURE','operational','Menjalankan RFQ, PO, follow-up supplier dan delivery.',
 '["Membuat RFQ","Membandingkan harga","Membuat procurement record","Follow-up delivery","Update supplier database"]',
 array['dashboard','projects','requests','intercompany','notifications'],240),
('TJ_PROD_SUP','TAJAMA','Manufacturing','Production Supervisor','Supervisor Produksi','SUPERVISOR','FUTURE','operational','Mengendalikan pekerjaan produksi harian dan output.',
 '["Menjalankan work order","Memantau output harian","Menjaga quality in-process","Mengendalikan manpower produksi","Melaporkan issue produksi"]',
 array['dashboard','projects','requests','notifications'],250),
('TJ_QC_INSPECTOR','TAJAMA','Quality','QC Inspector','Inspektor QC','STAFF','FUTURE','operational','Melakukan inspection dan reinspection sesuai checklist.',
 '["Melakukan inspection","Mencatat defect","Membuat evidence QC","Menjalankan reinspection","Menutup checklist"]',
 array['dashboard','projects','requests','notifications'],260),
('TJ_FIN_ADMIN','TAJAMA','Finance & Administration','Finance Admin','Admin Finance','STAFF','FUTURE','finance','Mencatat transaksi, invoice dan administrasi keuangan.',
 '["Input finance entry","Mencatat invoice","Update receivable/payable","Menyiapkan bukti pembayaran","Mendukung closing"]',
 array['dashboard','finance','payments','requests','notifications'],270),
('TJ_CONTENT_CREATOR','TAJAMA','Marketing','Content Creator','Content Creator','STAFF','FUTURE','admin','Memproduksi dan mendokumentasikan konten sesuai content plan.',
 '["Mengambil dokumentasi","Mengedit konten","Menjaga content asset","Menjalankan content calendar","Menyerahkan final asset"]',
 array['dashboard','projects','requests','notifications'],280),
('TJ_FACILITY_STAFF','TAJAMA','Workshop & Facility','Facility Staff','Staff Fasilitas','STAFF','FUTURE','operational','Menjalankan pemeriksaan dan perawatan fasilitas harian.',
 '["Checklist fasilitas","Menjalankan maintenance ringan","Mencatat issue","Menjaga workshop readiness","Menjaga kebersihan dan keteraturan fasilitas"]',
 array['dashboard','projects','requests','notifications'],290)
on conflict(code) do update set
 department=excluded.department,title_en=excluded.title_en,title_id=excluded.title_id,
 level=excluded.level,seat_stage=excluded.seat_stage,default_role=excluded.default_role,
 purpose_id=excluded.purpose_id,responsibilities=excluded.responsibilities,
 default_modules=excluded.default_modules,sort_order=excluded.sort_order,active=true,updated_at=now();

-- 3. KPI TEMPLATES
-- Helper: delete/reseed only TAJAMA template rows so rerun stays deterministic.
delete from public.position_kpis
where position_code in (select code from public.position_catalog where unit_code='TAJAMA');

insert into public.position_kpis
(position_code,kpi_code,name_en,name_id,weight,target_value,target_unit,direction,source_type,description_id,sort_order)
values
-- HEAD BU
('TJ_HEAD_BU','REV_ACH','Revenue Achievement','Realisasi revenue terhadap target',25,90,'%', 'HIGHER_BETTER','TRANSACTION_GENERATED','Mengukur realisasi pendapatan bulanan.',10),
('TJ_HEAD_BU','GM_ACH','Gross Margin Achievement','Pencapaian gross margin',20,100,'%', 'HIGHER_BETTER','TRANSACTION_GENERATED','Realisasi gross margin terhadap budget.',20),
('TJ_HEAD_BU','PIPE_COV','Qualified Pipeline Coverage','Cakupan pipeline berkualitas',15,3,'x', 'HIGHER_BETTER','SYSTEM_GENERATED','Pipeline minimal tiga kali target revenue berikutnya.',30),
('TJ_HEAD_BU','SELF_SUFF','Cash Self-Sufficiency','Kemandirian cash operasional',20,100,'%', 'HIGHER_BETTER','TRANSACTION_GENERATED','Kemampuan cash contribution menutup kebutuhan rutin.',40),
('TJ_HEAD_BU','HOLD_DEP','Holding Dependency','Ketergantungan ke Holding',10,0,'%', 'LOWER_BETTER','TRANSACTION_GENERATED','Semakin kecil semakin baik.',50),
('TJ_HEAD_BU','BU_KPI','Business Unit KPI Score','Nilai KPI unit',10,85,'%', 'HIGHER_BETTER','SYSTEM_GENERATED','Rata-rata performa KPI unit.',60),

-- GM
('TJ_GM','DEPT_KPI','Department KPI Achievement','Pencapaian KPI departemen',30,85,'%', 'HIGHER_BETTER','SYSTEM_GENERATED','Rata-rata pencapaian seluruh fungsi.',10),
('TJ_GM','ACTION_PLAN','Monthly Action Plan Completion','Penyelesaian action plan',25,90,'%', 'HIGHER_BETTER','SYSTEM_GENERATED','Persentase action plan selesai.',20),
('TJ_GM','CROSS_SLA','Cross-Department SLA','SLA lintas departemen',20,90,'%', 'HIGHER_BETTER','SYSTEM_GENERATED','Ketepatan tindak lanjut antarfungsi.',30),
('TJ_GM','ISSUE_CLOSE','Critical Issue Closure','Penyelesaian critical issue',15,90,'%', 'HIGHER_BETTER','SYSTEM_GENERATED','Critical issue selesai tepat waktu.',40),
('TJ_GM','MBR','Monthly Business Review','Monthly business review tepat waktu',10,100,'%', 'HIGHER_BETTER','MANUAL_VERIFIED','Laporan bulanan selesai tepat waktu.',50),

-- BD
('TJ_BD','QUAL_OPP','Qualified Opportunities','Peluang bisnis berkualitas',25,5,'opportunity','HIGHER_BETTER','SYSTEM_GENERATED','Jumlah opportunity yang lolos kualifikasi.',10),
('TJ_BD','PIPE_COV','Pipeline Coverage','Cakupan pipeline',20,3,'x','HIGHER_BETTER','SYSTEM_GENERATED','Nilai pipeline dibanding target.',20),
('TJ_BD','CONVERSION','Proposal Conversion Rate','Konversi proposal',20,25,'%','HIGHER_BETTER','SYSTEM_GENERATED','Proposal yang menjadi won.',30),
('TJ_BD','FOLLOW_SLA','Lead Follow-Up SLA','Kecepatan follow-up lead',20,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Lead ditindaklanjuti ≤24 jam.',40),
('TJ_BD','EXT_CUST','New External Customers','Customer eksternal baru',10,2,'customer','HIGHER_BETTER','SYSTEM_GENERATED','Customer baru di luar ekosistem.',50),
('TJ_BD','REPEAT','Repeat / Referral Opportunity','Opportunity repeat/referral',5,20,'%','HIGHER_BETTER','SYSTEM_GENERATED','Proporsi pipeline dari repeat/referral.',60),

-- CONTENT
('TJ_CONTENT','PLAN','Content Plan Completion','Penyelesaian content plan',25,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Konten selesai sesuai kalender.',10),
('TJ_CONTENT','ASSET','Commercial Asset Readiness','Kesiapan aset commercial',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Permintaan aset sales tersedia.',20),
('TJ_CONTENT','DOC','Documentation Coverage','Cakupan dokumentasi project',20,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Project penting terdokumentasi.',30),
('TJ_CONTENT','LEADS','Qualified Leads from Content','Lead berkualitas dari konten',20,3,'lead','HIGHER_BETTER','SYSTEM_GENERATED','Lead yang bisa ditindaklanjuti sales.',40),
('TJ_CONTENT','PUB_SLA','Publication SLA','Ketepatan jadwal publikasi',10,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Publikasi sesuai jadwal.',50),

-- R&D
('TJ_RND','CAND','R&D Candidates Captured','Kandidat R&D tercatat',20,3,'candidate','HIGHER_BETTER','SYSTEM_GENERATED','Problem proyek yang layak diteliti.',10),
('TJ_RND','EXP','Experiments Completed','Experiment selesai',20,1,'experiment','HIGHER_BETTER','SYSTEM_GENERATED','Experiment selesai per bulan.',20),
('TJ_RND','VALID','Validated Improvement','Perbaikan tervalidasi',20,1,'improvement','HIGHER_BETTER','SYSTEM_GENERATED','Improvement yang lolos validasi.',30),
('TJ_RND','DOC','R&D Documentation','Kelengkapan dokumentasi R&D',15,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Evidence dan catatan lengkap.',40),
('TJ_RND','CONVERT','Research to Standard/Product','Konversi riset ke standard/produk',15,1,'output','HIGHER_BETTER','MANUAL_VERIFIED','Output menjadi standard, system, method atau product.',50),
('TJ_RND','HARVEST','Project Learning Harvested','Pembelajaran proyek yang diharvest',10,80,'%','HIGHER_BETTER','SYSTEM_GENERATED','Project eligible menghasilkan learning record.',60),

-- QS / Project Control
('TJ_QS_PC','EST_SLA','Estimate / RAB SLA','Ketepatan waktu estimate/RAB',20,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Estimate selesai sesuai SLA.',10),
('TJ_QS_PC','COST_ACC','Cost Accuracy','Akurasi biaya',25,5,'%','LOWER_BETTER','PROJECT_GENERATED','Deviasi estimate vs actual maksimal 5%.',20),
('TJ_QS_PC','MARGIN_VIS','Margin Visibility','Visibility margin project',20,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Project aktif memiliki margin visibility.',30),
('TJ_QS_PC','SCHEDULE','Schedule Update Compliance','Kepatuhan update schedule',15,100,'%','HIGHER_BETTER','PROJECT_GENERATED','Project aktif ter-update.',40),
('TJ_QS_PC','ALERT','Cost Overrun Alert SLA','Kecepatan alert cost overrun',10,24,'hour','LOWER_BETTER','SYSTEM_GENERATED','Alert maksimal 24 jam.',50),
('TJ_QS_PC','REPORT','Project Control Report','Kelengkapan laporan project control',10,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Laporan bulanan lengkap.',60),

-- PARTNER OPS
('TJ_PARTNER_OPS','COVERAGE','Qualified Partner Coverage','Cakupan partner berkualitas',20,2,'partner/category','HIGHER_BETTER','SYSTEM_GENERATED','Minimal 2 partner per kategori kritikal.',10),
('TJ_PARTNER_OPS','PROC_SLA','Procurement SLA','Ketepatan procurement',20,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Procurement selesai sesuai SLA.',20),
('TJ_PARTNER_OPS','OTD','On-Time Delivery','Ketepatan delivery',25,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Delivery partner tepat waktu.',30),
('TJ_PARTNER_OPS','DEFECT','Partner Defect / Rework','Defect/rework partner',15,5,'%','LOWER_BETTER','PROJECT_GENERATED','Semakin kecil semakin baik.',40),
('TJ_PARTNER_OPS','PRICE_DB','Partner Price Database','Kelengkapan database harga partner',10,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Database harga partner aktif lengkap.',50),
('TJ_PARTNER_OPS','REVIEW','Partner Performance Review','Review partner aktif',10,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Partner aktif direview.',60),

-- FACILITY
('TJ_FACILITY_SUP','MILESTONE','Workshop Milestone Achievement','Pencapaian milestone workshop',30,90,'%','HIGHER_BETTER','PROJECT_GENERATED','Milestone sesuai rencana.',10),
('TJ_FACILITY_SUP','ISSUE','Facility Issue Closure','Penyelesaian issue fasilitas',20,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Issue selesai sesuai SLA.',20),
('TJ_FACILITY_SUP','READY','Facility Readiness','Kesiapan fasilitas',25,95,'%','HIGHER_BETTER','MANUAL_VERIFIED','Kesiapan workshop/facility.',30),
('TJ_FACILITY_SUP','DOC','Facility Documentation','Dokumentasi fasilitas',15,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Dokumen dan checklist lengkap.',40),
('TJ_FACILITY_SUP','SAFETY','Critical Safety Incident','Insiden keselamatan kritis',10,0,'incident','ZERO_BETTER','SYSTEM_GENERATED','Target nol insiden kritis.',50),

-- MANUFACTURING MANAGER
('TJ_MFG_MANAGER','OTD','On-Time Production','Ketepatan produksi',30,90,'%','HIGHER_BETTER','PROJECT_GENERATED','Order produksi selesai tepat waktu.',10),
('TJ_MFG_MANAGER','PLAN','Production Plan Achievement','Pencapaian production plan',25,90,'%','HIGHER_BETTER','PROJECT_GENERATED','Plan vs actual.',20),
('TJ_MFG_MANAGER','REWORK','Production Rework','Rework produksi',20,5,'%','LOWER_BETTER','PROJECT_GENERATED','Semakin kecil semakin baik.',30),
('TJ_MFG_MANAGER','CAPACITY','Capacity Utilisation','Pemanfaatan kapasitas',10,75,'%','HIGHER_BETTER','SYSTEM_GENERATED','Target awal 75%.',40),
('TJ_MFG_MANAGER','WASTE','Waste Variance','Deviasi waste',10,5,'%','LOWER_BETTER','PROJECT_GENERATED','Waste terhadap standard.',50),
('TJ_MFG_MANAGER','DELIVERY','Delivery Readiness','Kesiapan delivery',5,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Order siap delivery.',60),

-- QC
('TJ_QC','INSPECT','Inspection Coverage','Cakupan inspection',25,100,'%','HIGHER_BETTER','PROJECT_GENERATED','Mandatory gate terinspeksi.',10),
('TJ_QC','FIRST_PASS','First Pass Acceptance','Lulus inspeksi pertama',25,90,'%','HIGHER_BETTER','PROJECT_GENERATED','Hasil diterima tanpa rework.',20),
('TJ_QC','MAJOR','Major Defect','Defect mayor',20,0,'defect','ZERO_BETTER','PROJECT_GENERATED','Target nol major defect.',30),
('TJ_QC','NCR','NCR Closure SLA','Penyelesaian NCR',15,90,'%','HIGHER_BETTER','PROJECT_GENERATED','NCR selesai tepat waktu.',40),
('TJ_QC','REINSPECT','Reinspection Pass Rate','Kelulusan reinspection',15,95,'%','HIGHER_BETTER','PROJECT_GENERATED','Reinspection lolos.',50),

-- FINANCE
('TJ_FINANCE','PAY_SLA','Payment Processing SLA','Ketepatan proses pembayaran',20,95,'%','HIGHER_BETTER','TRANSACTION_GENERATED','Payment diproses sesuai SLA.',10),
('TJ_FINANCE','INV_ACC','Invoice Accuracy','Akurasi invoice',20,99,'%','HIGHER_BETTER','TRANSACTION_GENERATED','Invoice tanpa kesalahan.',20),
('TJ_FINANCE','COLLECT','Receivable Collection','Pencapaian collection',20,90,'%','HIGHER_BETTER','TRANSACTION_GENERATED','Piutang tertagih sesuai aging target.',30),
('TJ_FINANCE','CASH_ACC','Cash Report Accuracy','Akurasi cash report',15,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Cash report sesuai rekonsiliasi.',40),
('TJ_FINANCE','CLOSE','Monthly Closing','Ketepatan monthly closing',15,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Closing tepat waktu.',50),
('TJ_FINANCE','DEBT','Debt & Obligation Update','Kelengkapan update kewajiban',10,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Seluruh obligation ter-update.',60),

-- FUTURE LOWER POSITION KPI (compact templates)
('TJ_ACCOUNT_EXEC','FOLLOW','Follow-Up SLA','Ketepatan follow-up',30,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Follow-up lead/account tepat waktu.',10),
('TJ_ACCOUNT_EXEC','PROPOSAL','Proposal Output','Proposal terkirim',25,4,'proposal','HIGHER_BETTER','SYSTEM_GENERATED','Proposal berkualitas per bulan.',20),
('TJ_ACCOUNT_EXEC','CONVERSION','Conversion Rate','Konversi account',25,25,'%','HIGHER_BETTER','SYSTEM_GENERATED','Proposal menjadi won.',30),
('TJ_ACCOUNT_EXEC','CRM','CRM Completeness','Kelengkapan CRM',20,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Data account lengkap.',40),

('TJ_COMM_ADMIN','DATA','Commercial Data Completeness','Kelengkapan data commercial',30,98,'%','HIGHER_BETTER','SYSTEM_GENERATED','Data lead/opportunity lengkap.',10),
('TJ_COMM_ADMIN','UPDATE','Opportunity Update SLA','Ketepatan update opportunity',30,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Update maksimal 24 jam.',20),
('TJ_COMM_ADMIN','QUOTE','Quotation Administration SLA','SLA administrasi quotation',25,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Quotation terdokumentasi tepat waktu.',30),
('TJ_COMM_ADMIN','DOC','Document Accuracy','Akurasi dokumen',15,99,'%','HIGHER_BETTER','MANUAL_VERIFIED','Dokumen tanpa kesalahan.',40),

('TJ_RND_ASSIST','EXP_DOC','Experiment Documentation','Dokumentasi experiment',35,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Setiap experiment terdokumentasi.',10),
('TJ_RND_ASSIST','SAMPLE','Sample Readiness','Kesiapan sample',25,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Sample tersedia sesuai jadwal.',20),
('TJ_RND_ASSIST','DATA','Test Data Completeness','Kelengkapan data test',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Data test lengkap.',30),
('TJ_RND_ASSIST','ARCHIVE','R&D Archive Accuracy','Akurasi arsip R&D',15,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','File tertata dan dapat ditelusuri.',40),

('TJ_ESTIMATOR','SLA','Estimate SLA','SLA estimate',30,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Estimate selesai sesuai SLA.',10),
('TJ_ESTIMATOR','ACC','Cost Accuracy','Akurasi estimate',30,5,'%','LOWER_BETTER','PROJECT_GENERATED','Deviasi maksimal 5%.',20),
('TJ_ESTIMATOR','BOQ','BOQ Completeness','Kelengkapan BOQ',20,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','BOQ lengkap.',30),
('TJ_ESTIMATOR','DB','Cost Database Update','Update database biaya',20,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Harga dan analisa ter-update.',40),

('TJ_PROC_STAFF','RFQ','RFQ SLA','SLA RFQ',25,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','RFQ diproses tepat waktu.',10),
('TJ_PROC_STAFF','PO','Procurement Record Accuracy','Akurasi record procurement',25,99,'%','HIGHER_BETTER','SYSTEM_GENERATED','Record PO/RFQ akurat.',20),
('TJ_PROC_STAFF','DEL','Delivery Follow-Up','Follow-up delivery',30,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Delivery dipantau tepat waktu.',30),
('TJ_PROC_STAFF','SUP_DB','Supplier Database','Kelengkapan database supplier',20,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Supplier aktif memiliki data lengkap.',40),

('TJ_PROD_SUP','PLAN','Daily Production Plan','Pencapaian plan harian',30,90,'%','HIGHER_BETTER','PROJECT_GENERATED','Output sesuai plan.',10),
('TJ_PROD_SUP','REWORK','Rework','Rework produksi',30,5,'%','LOWER_BETTER','PROJECT_GENERATED','Semakin kecil semakin baik.',20),
('TJ_PROD_SUP','REPORT','Daily Production Report','Kelengkapan laporan produksi',20,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Laporan harian lengkap.',30),
('TJ_PROD_SUP','ISSUE','Issue Escalation SLA','SLA eskalasi issue',20,2,'hour','LOWER_BETTER','SYSTEM_GENERATED','Issue dieskalasi cepat.',40),

('TJ_QC_INSPECTOR','COVER','Inspection Completion','Penyelesaian inspection',35,100,'%','HIGHER_BETTER','PROJECT_GENERATED','Inspection assigned selesai.',10),
('TJ_QC_INSPECTOR','EVID','QC Evidence Completeness','Kelengkapan evidence QC',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Evidence lengkap.',20),
('TJ_QC_INSPECTOR','NCR','NCR Recording SLA','SLA pencatatan NCR',20,24,'hour','LOWER_BETTER','SYSTEM_GENERATED','NCR dicatat maksimal 24 jam.',30),
('TJ_QC_INSPECTOR','REINS','Reinspection Completion','Penyelesaian reinspection',20,95,'%','HIGHER_BETTER','PROJECT_GENERATED','Reinspection selesai.',40),

('TJ_FIN_ADMIN','ENTRY','Finance Entry SLA','SLA input transaksi',30,95,'%','HIGHER_BETTER','TRANSACTION_GENERATED','Transaksi terinput tepat waktu.',10),
('TJ_FIN_ADMIN','DOC','Payment Document Completeness','Kelengkapan bukti pembayaran',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Dokumen lengkap.',20),
('TJ_FIN_ADMIN','ARAP','AR/AP Update','Update receivable/payable',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','AR/AP ter-update.',30),
('TJ_FIN_ADMIN','ACC','Finance Data Accuracy','Akurasi data finance',20,99,'%','HIGHER_BETTER','MANUAL_VERIFIED','Data tanpa kesalahan.',40),

('TJ_CONTENT_CREATOR','OUTPUT','Content Output','Output konten',30,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Konten sesuai plan.',10),
('TJ_CONTENT_CREATOR','DOC','Documentation Coverage','Cakupan dokumentasi',30,95,'%','HIGHER_BETTER','SYSTEM_GENERATED','Kebutuhan dokumentasi terpenuhi.',20),
('TJ_CONTENT_CREATOR','SLA','Editing SLA','SLA editing',20,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Editing selesai tepat waktu.',30),
('TJ_CONTENT_CREATOR','ASSET','Asset Archive','Kerapihan arsip asset',20,100,'%','HIGHER_BETTER','MANUAL_VERIFIED','Asset mudah ditelusuri.',40),

('TJ_FACILITY_STAFF','CHECK','Facility Checklist','Kepatuhan checklist fasilitas',35,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','Checklist harian selesai.',10),
('TJ_FACILITY_STAFF','ISSUE','Issue Response','Respons issue fasilitas',25,90,'%','HIGHER_BETTER','SYSTEM_GENERATED','Issue ditangani sesuai SLA.',20),
('TJ_FACILITY_STAFF','PM','Preventive Maintenance','Preventive maintenance',25,100,'%','HIGHER_BETTER','SYSTEM_GENERATED','PM sesuai jadwal.',30),
('TJ_FACILITY_STAFF','INCIDENT','Critical Facility Incident','Insiden fasilitas kritis',15,0,'incident','ZERO_BETTER','SYSTEM_GENERATED','Target nol insiden.',40);

-- 4. RLS
alter table public.position_catalog enable row level security;
alter table public.position_kpis enable row level security;
alter table public.user_positions enable row level security;
alter table public.work_items enable row level security;
alter table public.kpi_monthly enable row level security;

drop policy if exists "position catalog approved read" on public.position_catalog;
create policy "position catalog approved read" on public.position_catalog for select to authenticated using(public.my_unit() is not null);

drop policy if exists "position kpi approved read" on public.position_kpis;
create policy "position kpi approved read" on public.position_kpis for select to authenticated using(public.my_unit() is not null);

drop policy if exists "user position scoped read" on public.user_positions;
create policy "user position scoped read" on public.user_positions for select to authenticated
using(
  user_id=auth.uid()
  or public.is_admin()
  or public.is_board()
  or exists(
    select 1 from public.profiles p
    where p.user_id=user_positions.user_id
      and p.unit_code=public.my_unit()
      and public.is_unit_manager()
  )
);

drop policy if exists "work item scoped read" on public.work_items;
create policy "work item scoped read" on public.work_items for select to authenticated
using(
  assigned_to=auth.uid()
  or created_by=auth.uid()
  or public.is_board()
  or (unit_code=public.my_unit() and public.is_unit_manager())
);

drop policy if exists "work item self insert" on public.work_items;
create policy "work item self insert" on public.work_items for insert to authenticated
with check(
  (assigned_to=auth.uid() and unit_code=public.my_unit())
  or public.is_board()
  or (unit_code=public.my_unit() and public.is_unit_manager())
);

drop policy if exists "work item scoped update" on public.work_items;
create policy "work item scoped update" on public.work_items for update to authenticated
using(
  assigned_to=auth.uid()
  or public.is_board()
  or (unit_code=public.my_unit() and public.is_unit_manager())
)
with check(
  assigned_to=auth.uid()
  or public.is_board()
  or (unit_code=public.my_unit() and public.is_unit_manager())
);

drop policy if exists "kpi monthly scoped read" on public.kpi_monthly;
create policy "kpi monthly scoped read" on public.kpi_monthly for select to authenticated
using(
  user_id=auth.uid()
  or public.is_board()
  or exists(
    select 1 from public.profiles p
    where p.user_id=kpi_monthly.user_id
      and p.unit_code=public.my_unit()
      and public.is_unit_manager()
  )
);

drop policy if exists "kpi monthly self update" on public.kpi_monthly;
create policy "kpi monthly self update" on public.kpi_monthly for update to authenticated
using(user_id=auth.uid() or public.is_board() or public.is_unit_manager())
with check(user_id=auth.uid() or public.is_board() or public.is_unit_manager());

-- 5. ASSIGN POSITION RPC
create or replace function public.assign_user_position(target_user uuid,target_position text)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  p_unit text;
  u_unit text;
  p_department text;
  p_title text;
begin
  if not public.is_admin() then raise exception 'System Admin only'; end if;

  select unit_code,department,title_en
  into p_unit,p_department,p_title
  from public.position_catalog
  where code=target_position and active=true;

  if p_unit is null then raise exception 'Position not found'; end if;

  select unit_code into u_unit from public.profiles where user_id=target_user;
  if u_unit is null then raise exception 'User not found or unit not assigned'; end if;
  if u_unit<>p_unit then raise exception 'Position belongs to a different Business Unit'; end if;

  insert into public.user_positions(user_id,position_code,active,assigned_by,assigned_at,updated_at)
  values(target_user,target_position,true,auth.uid(),now(),now())
  on conflict(user_id) do update set
    position_code=excluded.position_code,active=true,assigned_by=auth.uid(),assigned_at=now(),updated_at=now();

  update public.profiles
  set department=p_department,position=p_title,updated_at=now()
  where user_id=target_user;

  insert into public.notifications(to_user,title,body,priority,object_type,object_id,email_status)
  values(target_user,'Position Assigned','Posisi Anda ditetapkan sebagai '||p_title||'. My Workspace, jobdesk dan KPI telah diperbarui.','INFO','POSITION',target_user,'QUEUED');

  perform public.ensure_user_monthly_kpis(target_user,date_trunc('month',current_date)::date);
end $$;

-- 6. KPI MONTH CREATION
create or replace function public.ensure_user_monthly_kpis(target_user uuid,p_period date)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  pos text;
  period_start date;
begin
  period_start=date_trunc('month',p_period)::date;
  select position_code into pos from public.user_positions where user_id=target_user and active=true;
  if pos is null then return; end if;

  insert into public.kpi_monthly(
    user_id,position_code,period,kpi_code,name_en,name_id,weight,target_value,target_unit,direction,source_type,sort_order
  )
  select
    target_user,k.position_code,period_start,k.kpi_code,k.name_en,k.name_id,k.weight,k.target_value,k.target_unit,k.direction,k.source_type,k.sort_order
  from public.position_kpis k
  where k.position_code=pos and k.active=true
  on conflict(user_id,period,kpi_code) do update set
    position_code=excluded.position_code,
    name_en=excluded.name_en,
    name_id=excluded.name_id,
    weight=excluded.weight,
    target_value=excluded.target_value,
    target_unit=excluded.target_unit,
    direction=excluded.direction,
    source_type=excluded.source_type,
    sort_order=excluded.sort_order,
    updated_at=now();
end $$;

create or replace function public.ensure_my_monthly_kpis()
returns void
language plpgsql
security definer
set search_path=public
as $$
begin
  if auth.uid() is null then return; end if;
  perform public.ensure_user_monthly_kpis(auth.uid(),date_trunc('month',current_date)::date);
end $$;

grant execute on function public.assign_user_position(uuid,text) to authenticated;
grant execute on function public.ensure_user_monthly_kpis(uuid,date) to authenticated;
grant execute on function public.ensure_my_monthly_kpis() to authenticated;

-- 7. Realtime
do $$ begin
  alter publication supabase_realtime add table public.work_items;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.kpi_monthly;
exception when duplicate_object then null; end $$;

-- 8. Give current System Admin visibility without needing position assignment.
select 'MAW GROUP OS v1.7 TAJAMA ROLE-WORK-KPI OK' as result;
