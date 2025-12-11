-- Leads Database Schema
-- Run this to initialize the database

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT UNIQUE,
  company TEXT,
  website TEXT,
  phone TEXT,
  source TEXT,
  status TEXT DEFAULT 'uncontacted',
  sequence_step INTEGER DEFAULT 0,
  next_send_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source);
CREATE INDEX IF NOT EXISTS idx_leads_queue ON leads(status, next_send_at);
CREATE INDEX IF NOT EXISTS idx_leads_sequence ON leads(sequence_step);
