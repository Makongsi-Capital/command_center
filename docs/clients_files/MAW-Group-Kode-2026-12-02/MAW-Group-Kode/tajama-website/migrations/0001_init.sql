-- TAJAMA × NATARA Command Center — skema awal
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  project TEXT NOT NULL,
  category TEXT,
  scope TEXT,
  source TEXT,
  client_name TEXT,
  value REAL DEFAULT 0,
  margin_est REAL DEFAULT 0,
  start_date TEXT,
  vendor_status TEXT,
  docs_available TEXT,
  pic TEXT,
  notes TEXT,
  stage TEXT NOT NULL DEFAULT 'Diajukan',
  qualify_note TEXT,
  decision_note TEXT,
  inquiry_id INTEGER,
  submitted_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  name TEXT NOT NULL,
  category TEXT,
  capacity TEXT,
  location TEXT,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'Prospek',
  checklist TEXT DEFAULT '{}',
  notes TEXT,
  application_id INTEGER,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opp_id INTEGER NOT NULL,
  number TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  items TEXT DEFAULT '[]',
  partner_offers TEXT DEFAULT '[]',
  partner_id INTEGER,
  hpp REAL DEFAULT 0,
  price REAL DEFAULT 0,
  margin_pct REAL DEFAULT 0,
  low_margin_reason TEXT,
  status TEXT NOT NULL DEFAULT 'Draft',
  head_note TEXT,
  result_note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT,
  opp_id INTEGER NOT NULL,
  quote_id INTEGER NOT NULL,
  partner_id INTEGER,
  client_spk_no TEXT,
  contract_value REAL DEFAULT 0,
  partner_cost REAL DEFAULT 0,
  start_date TEXT,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'Persiapan',
  progress REAL DEFAULT 0,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  progress REAL,
  result TEXT,
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,           -- tagihan | kas_masuk | bayar_mitra | opex
  job_id INTEGER,
  number TEXT,
  category TEXT,
  amount REAL NOT NULL DEFAULT 0,
  entry_date TEXT,
  due_date TEXT,
  status TEXT,
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS partner_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket TEXT,
  company TEXT NOT NULL,
  owner_name TEXT,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  city TEXT,
  categories TEXT,
  capacity TEXT,
  experience TEXT,
  workforce TEXT,
  equipment TEXT,
  legal_docs TEXT,
  portfolio_url TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'Baru',
  review_note TEXT,
  partner_id INTEGER,
  reviewed_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS client_inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket TEXT,
  company TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  position TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  company_type TEXT,
  project_name TEXT NOT NULL,
  project_location TEXT,
  categories TEXT,
  scope TEXT,
  volume TEXT,
  budget TEXT,
  target_start TEXT,
  target_finish TEXT,
  docs_available TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'Baru',
  review_note TEXT,
  opp_id INTEGER,
  reviewed_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  r2_key TEXT NOT NULL,
  name TEXT,
  mime TEXT,
  size INTEGER,
  entity TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  label TEXT,
  uploaded_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  assignee_id INTEGER,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS counters (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT,
  entity TEXT,
  entity_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rate_limits (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_opp_stage ON opportunities(stage);
CREATE INDEX IF NOT EXISTS idx_quote_opp ON quotes(opp_id);
CREATE INDEX IF NOT EXISTS idx_job_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_att_entity ON attachments(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_fin_kind ON finance_entries(kind);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
