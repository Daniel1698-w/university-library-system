-- Money is stored as whole santim (1 ETB = 100 santim) so amounts stay exact.
CREATE TABLE IF NOT EXISTS user_account (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STUDENT','LIBRARIAN','ADMIN')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS member (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES user_account(id),
  university_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  expiry_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS book (
  id INTEGER PRIMARY KEY,
  isbn TEXT UNIQUE,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  replacement_value INTEGER CHECK (replacement_value IS NULL OR replacement_value > 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);
CREATE TABLE IF NOT EXISTS book_copy (
  id INTEGER PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES book(id),
  barcode TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','BORROWED','ON_HOLD','UNAVAILABLE'))
);
CREATE TABLE IF NOT EXISTS loan (
  id INTEGER PRIMARY KEY,
  copy_id INTEGER NOT NULL REFERENCES book_copy(id),
  member_id INTEGER NOT NULL REFERENCES member(id),
  issued_by INTEGER NOT NULL REFERENCES user_account(id),
  checked_out_at TEXT NOT NULL,
  due_date TEXT NOT NULL,
  returned_at TEXT,
  renewal_count INTEGER NOT NULL DEFAULT 0,
  daily_rate INTEGER NOT NULL CHECK (daily_rate >= 0),
  fine_cap INTEGER NOT NULL CHECK (fine_cap >= 0)
);
CREATE TABLE IF NOT EXISTS reservation (
  id INTEGER PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES book(id),
  member_id INTEGER NOT NULL REFERENCES member(id),
  copy_id INTEGER REFERENCES book_copy(id),
  requested_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING','READY','FULFILLED','CANCELLED','EXPIRED')),
  hold_expires_at TEXT
);
CREATE TABLE IF NOT EXISTS fine (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL UNIQUE REFERENCES loan(id),
  overdue_days INTEGER NOT NULL CHECK (overdue_days > 0),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fine_payment (
  id INTEGER PRIMARY KEY,
  fine_id INTEGER NOT NULL REFERENCES fine(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_on TEXT NOT NULL,
  recorded_by INTEGER NOT NULL REFERENCES user_account(id)
);
CREATE TABLE IF NOT EXISTS fine_adjustment (
  id INTEGER PRIMARY KEY,
  fine_id INTEGER NOT NULL REFERENCES fine(id),
  amount INTEGER NOT NULL CHECK (amount <> 0),
  reason TEXT NOT NULL,
  adjusted_by INTEGER NOT NULL REFERENCES user_account(id),
  adjusted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notification (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES member(id),
  type TEXT NOT NULL CHECK (type IN ('DUE_SOON','OVERDUE','READY','EXPIRED')),
  reference TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE (member_id, type, reference)
);
CREATE TABLE IF NOT EXISTS policy (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  max_loans INTEGER NOT NULL DEFAULT 5,
  loan_days INTEGER NOT NULL DEFAULT 14,
  max_renewals INTEGER NOT NULL DEFAULT 1,
  renewal_days INTEGER NOT NULL DEFAULT 7,
  daily_rate INTEGER NOT NULL DEFAULT 500,
  max_fine INTEGER NOT NULL DEFAULT 50000,
  hold_hours INTEGER NOT NULL DEFAULT 48,
  unpaid_threshold INTEGER NOT NULL DEFAULT 2000
);
INSERT OR IGNORE INTO policy (id) VALUES (1);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES user_account(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session (
  sid TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- One copy can have only one open loan.
CREATE UNIQUE INDEX IF NOT EXISTS uq_open_loan_per_copy ON loan(copy_id) WHERE returned_at IS NULL;
-- One member can have only one active reservation for a title.
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_reservation ON reservation(member_id, book_id) WHERE status IN ('WAITING','READY');
CREATE INDEX IF NOT EXISTS ix_book_title ON book(title);
CREATE INDEX IF NOT EXISTS ix_book_author ON book(author);
CREATE INDEX IF NOT EXISTS ix_book_category ON book(category);
CREATE INDEX IF NOT EXISTS ix_loan_due ON loan(due_date) WHERE returned_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_loan_member ON loan(member_id);
