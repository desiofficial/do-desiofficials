-- DAI customer support case inbox.
-- Additive only: does not alter orders, payments, membership or seller rules.
CREATE TABLE IF NOT EXISTS support_cases (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high')),
  source TEXT NOT NULL DEFAULT 'website',
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_cases_customer
  ON support_cases(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_status
  ON support_cases(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_email
  ON support_cases(customer_email, created_at DESC);
