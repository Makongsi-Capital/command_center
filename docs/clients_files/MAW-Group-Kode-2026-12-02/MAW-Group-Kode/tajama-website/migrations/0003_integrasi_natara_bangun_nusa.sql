-- Integrasi MAW Group: pekerjaan dari Natara (KENDALI), komplain Natara, kabar keluar (outbox), request material ke Bangun Nusa.
CREATE TABLE IF NOT EXISTS unit_jobs (
  ref TEXT PRIMARY KEY,
  unit TEXT NOT NULL,
  job_id INTEGER,
  opp_id INTEGER,
  quote_id INTEGER,
  status TEXT NOT NULL DEFAULT 'baru',   -- baru | diterima | ditolak | dibatalkan
  natara_result TEXT,                     -- lulus | tidak_lulus (inspeksi QC Natara)
  payload TEXT,
  note TEXT,
  decided_by INTEGER,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unit_jobs_job ON unit_jobs(job_id);

CREATE TABLE IF NOT EXISTS unit_complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL,
  kid TEXT NOT NULL,
  job_id INTEGER,
  text TEXT,
  by_name TEXT,
  at TEXT,
  status TEXT NOT NULL DEFAULT 'Terbuka',  -- Terbuka | Ditanggapi | Ditutup
  response TEXT,
  responded_by INTEGER,
  responded_at TEXT,
  closed_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(ref, kid)
);

CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,      -- NK (KENDALI) | BN (Bangun Nusa)
  path TEXT NOT NULL,
  body TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_error TEXT,
  done INTEGER NOT NULL DEFAULT 0,   -- 0 antre | 1 terkirim | 2 gagal permanen
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_outbox_due ON outbox(done, next_at);

CREATE TABLE IF NOT EXISTS material_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  job_id INTEGER,
  project TEXT,
  address TEXT,
  needed_date TEXT,
  contact TEXT,
  notes TEXT,
  items TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Draft',
  payment_mode TEXT,
  return_note TEXT,
  created_by INTEGER,
  approved_by INTEGER,
  approved_at TEXT,
  forwarded_by INTEGER,
  forwarded_at TEXT,
  bn TEXT,
  receipts TEXT,
  history TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mr_status ON material_requests(status);
