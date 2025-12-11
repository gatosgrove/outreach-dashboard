/**
 * Database connection for Next.js API routes
 * Uses better-sqlite3 for synchronous operations (simpler in API routes)
 * 
 * Connects to the real SQLite database in ../db/leads.db
 * Includes automatic schema creation and migration support
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Path to the SQLite database (in parent directory)
const DB_PATH = path.join(process.cwd(), '..', 'db', 'leads.db');
const SCHEMA_PATH = path.join(process.cwd(), '..', 'db', 'schema.sql');

// Required columns that must exist in the leads table
const REQUIRED_COLUMNS = [
  'id',
  'name', 
  'email',
  'company',
  'website',
  'phone',
  'source',
  'status',
  'sequence_step',
  'next_send_at',
  'created_at'
];

// Create database connection (singleton)
let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    console.log('[DB] Initializing database connection...');
    
    // Ensure db directory exists
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      console.log('[DB] Creating database directory:', dbDir);
      fs.mkdirSync(dbDir, { recursive: true });
    }
    
    // Check if we need to recreate the database
    if (fs.existsSync(DB_PATH)) {
      const needsRecreate = checkIfDatabaseNeedsRecreation();
      if (needsRecreate) {
        console.log('[DB] Database schema is incompatible, recreating...');
        fs.unlinkSync(DB_PATH);
        // Also remove WAL files if they exist
        if (fs.existsSync(DB_PATH + '-wal')) fs.unlinkSync(DB_PATH + '-wal');
        if (fs.existsSync(DB_PATH + '-shm')) fs.unlinkSync(DB_PATH + '-shm');
      }
    }
    
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    
    // Initialize schema if database is new
    initializeSchema();
    
    // Run migrations for any missing columns
    runMigrations();
    
    // Verify all columns exist
    verifySchema();
    
    console.log('[DB] Database ready!');
  }
  return db;
}

/**
 * Check if the database needs to be recreated due to missing table
 */
function checkIfDatabaseNeedsRecreation(): boolean {
  try {
    const tempDb = new Database(DB_PATH, { readonly: true });
    
    // Check if leads table exists
    const tableCheck = tempDb.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name='leads'
    `).get();
    
    tempDb.close();
    
    if (!tableCheck) {
      console.log('[DB] Leads table does not exist');
      return true;
    }
    
    return false;
  } catch (error) {
    console.log('[DB] Error checking database:', error);
    return true;
  }
}

/**
 * Initialize the database schema from schema.sql
 */
function initializeSchema() {
  if (!db) return;
  
  console.log('[DB] Checking schema...');
  
  // Check if leads table exists
  const tableExists = db.prepare(`
    SELECT name FROM sqlite_master 
    WHERE type='table' AND name='leads'
  `).get();
  
  if (!tableExists) {
    console.log('[DB] Creating leads table...');
    
    // Try to use schema.sql if it exists
    if (fs.existsSync(SCHEMA_PATH)) {
      const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
      db.exec(schema);
      console.log('[DB] Schema loaded from schema.sql');
    } else {
      // Fallback: create table directly
      db.exec(`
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
        
        CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
        CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
        CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source);
        CREATE INDEX IF NOT EXISTS idx_leads_queue ON leads(status, next_send_at);
        CREATE INDEX IF NOT EXISTS idx_leads_sequence ON leads(sequence_step);
      `);
      console.log('[DB] Schema created from fallback');
    }
  } else {
    console.log('[DB] Leads table already exists');
  }
}

/**
 * Run migrations to add any missing columns
 */
function runMigrations() {
  if (!db) return;
  
  console.log('[DB] Running migrations...');
  
  // Get existing columns
  const columns = db.prepare('PRAGMA table_info(leads)').all() as { name: string }[];
  const existingColumns = new Set(columns.map(c => c.name));
  
  console.log('[DB] Existing columns:', Array.from(existingColumns).join(', '));
  
  // Migrations to run
  const migrations = [
    { column: 'source', sql: 'ALTER TABLE leads ADD COLUMN source TEXT' },
    { column: 'sequence_step', sql: 'ALTER TABLE leads ADD COLUMN sequence_step INTEGER DEFAULT 0' },
    { column: 'next_send_at', sql: 'ALTER TABLE leads ADD COLUMN next_send_at DATETIME' },
    { column: 'company', sql: 'ALTER TABLE leads ADD COLUMN company TEXT' },
    { column: 'website', sql: 'ALTER TABLE leads ADD COLUMN website TEXT' },
    { column: 'phone', sql: 'ALTER TABLE leads ADD COLUMN phone TEXT' },
  ];
  
  for (const migration of migrations) {
    if (!existingColumns.has(migration.column)) {
      try {
        db.exec(migration.sql);
        console.log(`[DB] ✅ Added column: ${migration.column}`);
      } catch (error: any) {
        // Ignore duplicate column errors
        if (!error.message?.includes('duplicate column')) {
          console.error(`[DB] ❌ Migration failed for ${migration.column}:`, error.message);
        }
      }
    }
  }
  
  // Create indexes if they don't exist
  const indexMigrations = [
    'CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email)',
    'CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status)',
    'CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source)',
    'CREATE INDEX IF NOT EXISTS idx_leads_queue ON leads(status, next_send_at)',
    'CREATE INDEX IF NOT EXISTS idx_leads_sequence ON leads(sequence_step)',
  ];
  
  for (const sql of indexMigrations) {
    try {
      db.exec(sql);
    } catch (error) {
      // Ignore index errors
    }
  }
  
  console.log('[DB] Migrations complete');
}

/**
 * Verify all required columns exist
 */
function verifySchema() {
  if (!db) return;
  
  const columns = db.prepare('PRAGMA table_info(leads)').all() as { name: string }[];
  const existingColumns = new Set(columns.map(c => c.name));
  
  const missingColumns = REQUIRED_COLUMNS.filter(col => !existingColumns.has(col));
  
  if (missingColumns.length > 0) {
    console.error('[DB] ❌ Missing columns after migration:', missingColumns.join(', '));
    throw new Error(`Database schema verification failed. Missing columns: ${missingColumns.join(', ')}`);
  }
  
  console.log('[DB] ✅ Schema verified - all required columns present');
}

// =============================================================================
// LEAD TYPES
// =============================================================================

export interface Lead {
  id: number;
  name: string | null;
  email: string;
  company: string | null;
  website: string | null;
  phone: string | null;
  source: string | null;
  status: string;
  sequence_step: number;
  next_send_at: string | null;
  created_at: string;
}

export interface LeadFilters {
  status?: string;
  source?: string;
  sequence_step?: number;
  search?: string;
  page?: number;
  limit?: number;
}

// =============================================================================
// LEAD QUERIES
// =============================================================================

export function getLeads(filters: LeadFilters = {}): { leads: Lead[]; total: number } {
  const db = getDb();
  const { status, source, sequence_step, search, page = 1, limit = 50 } = filters;
  
  let whereClause = '1=1';
  const params: any[] = [];
  
  if (status) {
    whereClause += ' AND status = ?';
    params.push(status);
  }
  
  if (source) {
    whereClause += ' AND source = ?';
    params.push(source);
  }
  
  if (sequence_step !== undefined) {
    whereClause += ' AND sequence_step = ?';
    params.push(sequence_step);
  }
  
  if (search) {
    whereClause += ' AND (name LIKE ? OR email LIKE ? OR company LIKE ?)';
    const searchPattern = `%${search}%`;
    params.push(searchPattern, searchPattern, searchPattern);
  }
  
  // Get total count
  const countStmt = db.prepare(`SELECT COUNT(*) as total FROM leads WHERE ${whereClause}`);
  const countResult = countStmt.get(...params) as { total: number } | undefined;
  const total = countResult?.total || 0;
  
  // Get paginated results
  const offset = (page - 1) * limit;
  const stmt = db.prepare(`
    SELECT id, name, email, company, website, phone, source, status, 
           sequence_step, next_send_at, created_at
    FROM leads 
    WHERE ${whereClause}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `);
  const leads = stmt.all(...params, limit, offset) as Lead[];
  
  return { leads, total };
}

export function getLeadById(id: number): Lead | null {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM leads WHERE id = ?');
  return stmt.get(id) as Lead | null;
}

export function updateLead(id: number, data: Partial<Lead>): void {
  const db = getDb();
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ');
  const values = Object.values(data);
  const stmt = db.prepare(`UPDATE leads SET ${fields} WHERE id = ?`);
  stmt.run(...values, id);
}

export function deleteLead(id: number): void {
  const db = getDb();
  const stmt = db.prepare('DELETE FROM leads WHERE id = ?');
  stmt.run(id);
}

// =============================================================================
// STATS QUERIES
// =============================================================================

export interface Stats {
  total: number;
  uncontacted: number;
  sent: number;
  replied: number;
  exhausted: number;
  error: number;
  importedToday: number;
  sentToday: number;
}

export function getStats(): Stats {
  const db = getDb();
  
  // Get status counts
  const statusStmt = db.prepare(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status = 'uncontacted' THEN 1 ELSE 0 END) as uncontacted,
      SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
      SUM(CASE WHEN status = 'replied' THEN 1 ELSE 0 END) as replied,
      SUM(CASE WHEN status = 'exhausted' THEN 1 ELSE 0 END) as exhausted,
      SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error
    FROM leads
  `);
  const statusCounts = statusStmt.get() as any || {};
  
  // Get today's imports
  const todayStmt = db.prepare(`
    SELECT COUNT(*) as count FROM leads 
    WHERE date(created_at) = date('now')
  `);
  const todayResult = todayStmt.get() as { count: number } | undefined;
  const importedToday = todayResult?.count || 0;
  
  // Get sent today
  const sentTodayStmt = db.prepare(`
    SELECT COUNT(*) as count FROM leads 
    WHERE status IN ('sent', 'exhausted')
    AND date(next_send_at) = date('now')
  `);
  const sentTodayResult = sentTodayStmt.get() as { count: number } | undefined;
  const sentToday = sentTodayResult?.count || 0;
  
  return {
    total: statusCounts.total || 0,
    uncontacted: statusCounts.uncontacted || 0,
    sent: statusCounts.sent || 0,
    replied: statusCounts.replied || 0,
    exhausted: statusCounts.exhausted || 0,
    error: statusCounts.error || 0,
    importedToday,
    sentToday
  };
}

export function getStatusDistribution(): { status: string; count: number }[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT status, COUNT(*) as count 
    FROM leads 
    GROUP BY status
  `);
  return stmt.all() as { status: string; count: number }[];
}

export function getRecentActivity(limit = 20): Lead[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT id, name, email, company, website, phone, source, status, 
           sequence_step, next_send_at, created_at
    FROM leads
    WHERE status IN ('sent', 'exhausted', 'replied', 'error')
    ORDER BY 
      CASE WHEN next_send_at IS NOT NULL THEN next_send_at ELSE created_at END DESC
    LIMIT ?
  `);
  return stmt.all(limit) as Lead[];
}

// =============================================================================
// QUEUE QUERIES
// =============================================================================

export function getQueuedLeads(limit = 50): Lead[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT id, name, email, company, website, phone, source, status, 
           sequence_step, next_send_at, created_at
    FROM leads
    WHERE status NOT IN ('replied', 'exhausted', 'error', 'unsubscribed')
    AND email IS NOT NULL
    AND email != ''
    AND (next_send_at IS NULL OR datetime(next_send_at) <= datetime('now'))
    ORDER BY next_send_at ASC, created_at ASC
    LIMIT ?
  `);
  return stmt.all(limit) as Lead[];
}

export function getUpcomingLeads(limit = 50): Lead[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT id, name, email, company, website, phone, source, status, 
           sequence_step, next_send_at, created_at
    FROM leads
    WHERE status NOT IN ('replied', 'exhausted', 'error', 'unsubscribed')
    AND email IS NOT NULL
    AND email != ''
    AND datetime(next_send_at) > datetime('now')
    ORDER BY next_send_at ASC
    LIMIT ?
  `);
  return stmt.all(limit) as Lead[];
}

// =============================================================================
// SOURCES
// =============================================================================

export function getSources(): string[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT DISTINCT source FROM leads 
    WHERE source IS NOT NULL AND source != ''
    ORDER BY source ASC
  `);
  const results = stmt.all() as { source: string }[];
  return results.map(r => r.source);
}

// =============================================================================
// IMPORT HELPERS
// =============================================================================

export function insertLead(lead: Partial<Lead>): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO leads (name, email, company, website, phone, source, status, sequence_step, next_send_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    lead.name || null,
    lead.email?.toLowerCase().trim() || null,
    lead.company || null,
    lead.website || null,
    lead.phone || null,
    lead.source || 'manual',
    lead.status || 'uncontacted',
    0,
    new Date().toISOString()
  );
  return result.lastInsertRowid as number;
}

export function leadExists(email: string): boolean {
  const db = getDb();
  const stmt = db.prepare('SELECT COUNT(*) as count FROM leads WHERE email = ?');
  const result = stmt.get(email.toLowerCase().trim()) as { count: number } | undefined;
  return (result?.count || 0) > 0;
}

// =============================================================================
// SEQUENCE HELPERS
// =============================================================================

export function updateLeadSequence(
  id: number, 
  newStep: number, 
  nextSendAt: string | null, 
  status: string
): void {
  const db = getDb();
  const stmt = db.prepare(`
    UPDATE leads 
    SET sequence_step = ?, next_send_at = ?, status = ?
    WHERE id = ?
  `);
  stmt.run(newStep, nextSendAt, status, id);
}
