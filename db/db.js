/**
 * SQLite Database Connection and Helper Functions
 * 
 * Provides database access for the leads management system.
 * Uses sqlite3 for persistent storage.
 * 
 * Supports multi-step email sequences with:
 *   - sequence_step: Current step in the email sequence
 *   - next_send_at: When the next email should be sent
 */

import sqlite3 from 'sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

// Get the directory of this file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database file path
const DB_PATH = join(__dirname, 'leads.db');
const SCHEMA_PATH = join(__dirname, 'schema.sql');

// =============================================================================
// DATABASE CONNECTION
// =============================================================================

/**
 * Create and initialize the database connection
 * @returns {sqlite3.Database} Database connection
 */
function createConnection() {
  const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
      console.error('❌ Error connecting to database:', err.message);
      throw err;
    }
    console.log('✅ Connected to SQLite database');
  });
  
  return db;
}

/**
 * Initialize the database schema
 * @param {sqlite3.Database} db - Database connection
 * @returns {Promise<void>}
 */
async function initializeSchema(db) {
  return new Promise((resolve, reject) => {
    // Read the schema file
    const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
    
    // Execute the schema
    db.exec(schema, (err) => {
      if (err) {
        console.error('❌ Error initializing schema:', err.message);
        reject(err);
      } else {
        console.log('✅ Database schema initialized');
        resolve();
      }
    });
  });
}

/**
 * Run migrations to add new columns to existing database
 * @param {sqlite3.Database} db - Database connection
 * @returns {Promise<void>}
 */
async function runMigrations(db) {
  const migrations = [
    {
      name: 'add_sequence_step',
      sql: 'ALTER TABLE leads ADD COLUMN sequence_step INTEGER DEFAULT 0',
    },
    {
      name: 'add_next_send_at',
      sql: 'ALTER TABLE leads ADD COLUMN next_send_at DATETIME',
    }
  ];
  
  for (const migration of migrations) {
    try {
      await new Promise((resolve, reject) => {
        db.run(migration.sql, (err) => {
          if (err) {
            // Ignore "duplicate column" errors (column already exists)
            if (err.message.includes('duplicate column')) {
              resolve();
            } else {
              reject(err);
            }
          } else {
            console.log(`  ✅ Migration: ${migration.name}`);
            resolve();
          }
        });
      });
    } catch (err) {
      // Continue with other migrations
    }
  }
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Check if a lead with the given email already exists
 * @param {sqlite3.Database} db - Database connection
 * @param {string} email - Email to check
 * @returns {Promise<boolean>} True if lead exists
 */
async function leadExists(db, email) {
  return new Promise((resolve, reject) => {
    if (!email) {
      resolve(false);
      return;
    }
    
    const sql = 'SELECT COUNT(*) as count FROM leads WHERE email = ?';
    db.get(sql, [email.toLowerCase().trim()], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row.count > 0);
      }
    });
  });
}

/**
 * Insert a new lead into the database
 * @param {sqlite3.Database} db - Database connection
 * @param {Object} lead - Lead data
 * @param {string} lead.name - Lead name
 * @param {string} lead.email - Lead email (required, unique)
 * @param {string} lead.company - Company name
 * @param {string} lead.website - Website URL
 * @param {string} lead.phone - Phone number
 * @param {string} lead.source - Lead source (e.g., "google-maps-scraper")
 * @returns {Promise<number>} The inserted lead's ID
 */
async function insertLead(db, lead) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO leads (name, email, company, website, phone, source, status, sequence_step, next_send_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const params = [
      lead.name || null,
      lead.email ? lead.email.toLowerCase().trim() : null,
      lead.company || null,
      lead.website || null,
      lead.phone || null,
      lead.source || 'unknown',
      lead.status || 'uncontacted',
      0,  // sequence_step starts at 0
      new Date().toISOString()  // next_send_at = now (ready to send immediately)
    ];
    
    db.run(sql, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
}

/**
 * Get all leads with optional filtering
 * @param {sqlite3.Database} db - Database connection
 * @param {Object} options - Filter options
 * @param {string} options.status - Filter by status
 * @param {number} options.limit - Limit results
 * @returns {Promise<Array>} Array of leads
 */
async function getLeads(db, options = {}) {
  return new Promise((resolve, reject) => {
    let sql = 'SELECT * FROM leads';
    const params = [];
    
    if (options.status) {
      sql += ' WHERE status = ?';
      params.push(options.status);
    }
    
    sql += ' ORDER BY created_at DESC';
    
    if (options.limit) {
      sql += ' LIMIT ?';
      params.push(options.limit);
    }
    
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

/**
 * Get leads ready for sending (next_send_at <= now, not replied/exhausted)
 * @param {sqlite3.Database} db - Database connection
 * @param {number} limit - Maximum leads to fetch
 * @returns {Promise<Array>} Array of leads ready to send
 */
async function getLeadsReadyToSend(db, limit) {
  return new Promise((resolve, reject) => {
    const now = new Date().toISOString();
    
    const sql = `
      SELECT * FROM leads 
      WHERE status NOT IN ('replied', 'exhausted', 'error', 'unsubscribed')
      AND email IS NOT NULL 
      AND email != ''
      AND (next_send_at IS NULL OR next_send_at <= ?)
      ORDER BY next_send_at ASC, created_at ASC
      LIMIT ?
    `;
    
    db.all(sql, [now, limit], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

/**
 * Update a lead's status
 * @param {sqlite3.Database} db - Database connection
 * @param {number} id - Lead ID
 * @param {string} status - New status
 * @returns {Promise<void>}
 */
async function updateLeadStatus(db, id, status) {
  return new Promise((resolve, reject) => {
    const sql = 'UPDATE leads SET status = ? WHERE id = ?';
    db.run(sql, [status, id], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.changes);
      }
    });
  });
}

/**
 * Update lead after sending an email (increment step, set next_send_at)
 * @param {sqlite3.Database} db - Database connection
 * @param {number} id - Lead ID
 * @param {number} newStep - New sequence step
 * @param {string} nextSendAt - ISO datetime for next send (null if exhausted)
 * @param {string} status - New status
 * @returns {Promise<void>}
 */
async function updateLeadSequence(db, id, newStep, nextSendAt, status) {
  return new Promise((resolve, reject) => {
    const sql = `
      UPDATE leads 
      SET sequence_step = ?, next_send_at = ?, status = ?
      WHERE id = ?
    `;
    db.run(sql, [newStep, nextSendAt, status, id], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.changes);
      }
    });
  });
}

/**
 * Get lead count by status
 * @param {sqlite3.Database} db - Database connection
 * @returns {Promise<Object>} Object with status counts
 */
async function getLeadStats(db) {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'uncontacted' THEN 1 ELSE 0 END) as uncontacted,
        SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
        SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) as contacted,
        SUM(CASE WHEN status = 'replied' THEN 1 ELSE 0 END) as replied,
        SUM(CASE WHEN status = 'responded' THEN 1 ELSE 0 END) as responded,
        SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) as converted,
        SUM(CASE WHEN status = 'exhausted' THEN 1 ELSE 0 END) as exhausted,
        SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error
      FROM leads
    `;
    
    db.get(sql, [], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

/**
 * Get sequence statistics
 * @param {sqlite3.Database} db - Database connection
 * @returns {Promise<Object>} Object with sequence step counts
 */
async function getSequenceStats(db) {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT 
        sequence_step,
        COUNT(*) as count
      FROM leads
      WHERE status NOT IN ('exhausted', 'replied', 'unsubscribed')
      GROUP BY sequence_step
      ORDER BY sequence_step
    `;
    
    db.all(sql, [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

/**
 * Close the database connection
 * @param {sqlite3.Database} db - Database connection
 * @returns {Promise<void>}
 */
async function closeConnection(db) {
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) {
        reject(err);
      } else {
        console.log('✅ Database connection closed');
        resolve();
      }
    });
  });
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  createConnection,
  initializeSchema,
  runMigrations,
  leadExists,
  insertLead,
  getLeads,
  getLeadsReadyToSend,
  updateLeadStatus,
  updateLeadSequence,
  getLeadStats,
  getSequenceStats,
  closeConnection,
  DB_PATH
};
