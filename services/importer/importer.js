/**
 * CSV Importer for Leads
 * 
 * Pure CSV processor - parses CSV files and imports leads using provided DB functions.
 * This file has NO database dependencies - all DB operations are passed in as parameters.
 * 
 * Dependencies: fs, path, csv-parse (ONLY)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { createReadStream } from 'fs';
import { parse } from 'csv-parse';

// Get the directory paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = path.join(__dirname, '..', '..');
const LEADS_PROCESSED = path.join(PROJECT_ROOT, 'leads', 'processed');

// =============================================================================
// EMAIL VALIDATION
// =============================================================================

/**
 * Validate an email address
 * @param {string} email - Email to validate
 * @returns {boolean} True if valid
 */
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const trimmed = email.trim().toLowerCase();
  
  if (!emailRegex.test(trimmed)) return false;
  
  const invalidDomains = ['example.com', 'domain.com', 'email.com', 'yoursite.com', 'test.com'];
  const domain = trimmed.split('@')[1];
  if (invalidDomains.includes(domain)) return false;
  
  if (trimmed.endsWith('.png') || trimmed.endsWith('.jpg') || 
      trimmed.endsWith('.gif') || trimmed.endsWith('.svg')) return false;
  
  return true;
}

// =============================================================================
// FIELD NORMALIZATION
// =============================================================================

/**
 * Normalize CSV row fields to standard lead format
 * @param {Object} row - Raw CSV row
 * @param {string} source - Source identifier
 * @returns {Object} Normalized lead object
 */
function normalizeFields(row, source) {
  const get = (keys) => {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== '') return row[key];
      const found = Object.keys(row).find(k => k.toLowerCase() === key.toLowerCase());
      if (found && row[found] !== undefined && row[found] !== '') return row[found];
    }
    return null;
  };
  
  let email = get(['email', 'emails', 'e-mail', 'email_address']);
  if (email && email.includes(';')) {
    const emails = email.split(';').map(e => e.trim()).filter(isValidEmail);
    email = emails[0] || null;
  }
  
  return {
    name: get(['name', 'business_name', 'company_name', 'business', 'Name']),
    email: email ? email.trim().toLowerCase() : null,
    company: get(['company', 'business', 'business_name', 'Name']),
    website: get(['website', 'url', 'site', 'web', 'Website']),
    phone: get(['phone', 'phone_number', 'tel', 'telephone', 'Phone']),
    source: source
  };
}

// =============================================================================
// CSV PARSING
// =============================================================================

/**
 * Parse a CSV file and return normalized lead objects
 * @param {string} filePath - Path to CSV file
 * @returns {Promise<{leads: Array, source: string, filename: string}>}
 */
function parseCSVFile(filePath) {
  const filename = path.basename(filePath);
  
  const source = filename
    .replace(/^results-/, '')
    .replace(/^\d+-/, '')
    .replace(/\.csv$/i, '')
    .replace(/-/g, ' ')
    .replace(/_/g, ' ');
  
  return new Promise((resolve, reject) => {
    const leads = [];
    
    createReadStream(filePath)
      .pipe(parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      }))
      .on('data', (row) => {
        const lead = normalizeFields(row, source);
        leads.push(lead);
      })
      .on('error', (err) => {
        reject(err);
      })
      .on('end', () => {
        resolve({ leads, source, filename });
      });
  });
}

// =============================================================================
// MAIN IMPORT FUNCTION
// =============================================================================

/**
 * Import a CSV file using provided database helper functions
 * 
 * @param {string} filePath - Path to CSV file
 * @param {Function} insertLead - Function to insert a lead into DB
 * @param {Function} leadExists - Function to check if email exists in DB
 * @returns {Promise<Object>} Import statistics
 */
async function importCSVWithHelpers(filePath, insertLead, leadExists) {
  const stats = {
    total: 0,
    imported: 0,
    skipped: 0,
    duplicates: 0,
    invalidEmails: 0
  };
  
  // Parse CSV
  const { leads, filename } = await parseCSVFile(filePath);
  stats.total = leads.length;
  
  // Process each lead
  for (const lead of leads) {
    // Skip invalid emails
    if (!isValidEmail(lead.email)) {
      stats.invalidEmails++;
      stats.skipped++;
      continue;
    }
    
    // Check for duplicates
    try {
      const exists = leadExists(lead.email);
      if (exists) {
        stats.duplicates++;
        stats.skipped++;
        continue;
      }
    } catch (err) {
      // If check fails, try to insert anyway
    }
    
    // Insert lead
    try {
      insertLead(lead);
      stats.imported++;
    } catch (err) {
      if (err.message && err.message.includes('UNIQUE')) {
        stats.duplicates++;
      }
      stats.skipped++;
    }
  }
  
  // Move file to processed folder
  try {
    if (!fs.existsSync(LEADS_PROCESSED)) {
      fs.mkdirSync(LEADS_PROCESSED, { recursive: true });
    }
    const destPath = path.join(LEADS_PROCESSED, filename);
    fs.renameSync(filePath, destPath);
  } catch (err) {
    // Ignore move errors
  }
  
  return stats;
}

// =============================================================================
// EXPORTS
// =============================================================================

export { importCSVWithHelpers, parseCSVFile, normalizeFields, isValidEmail };
