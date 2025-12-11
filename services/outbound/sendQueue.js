/**
 * Email Send Queue Engine with Multi-Step Sequences
 * 
 * Processes leads through multi-step email sequences.
 * Loads sequence definitions from JSON files.
 * 
 * Usage:
 *   node services/outbound/sendQueue.js              # Send batch (default: 20)
 *   node services/outbound/sendQueue.js --limit 5    # Send specific number
 *   node services/outbound/sendQueue.js --dry-run    # Preview without sending
 *   node services/outbound/sendQueue.js --sequence <name>  # Use specific sequence
 * 
 * Environment Variables Required:
 *   ZOHO_EMAIL - Your Zoho email address
 *   ZOHO_APP_PASSWORD - Zoho app-specific password
 * 
 * Sequence Flow:
 *   1. Load leads where next_send_at <= now AND status not in (replied, exhausted)
 *   2. Look up current sequence_step for each lead
 *   3. Send appropriate email from sequence
 *   4. Increment sequence_step, set next_send_at for next step
 *   5. If all steps complete, set status = 'exhausted'
 * 
 * Future Expansion:
 *   - Multiple sequences (per campaign)
 *   - Reply detection via IMAP
 *   - Open/click tracking
 *   - A/B testing
 *   - Scheduling windows
 */

import dotenv from 'dotenv';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import {
  createConnection,
  initializeSchema,
  runMigrations,
  getLeadsReadyToSend,
  updateLeadSequence,
  getLeadStats,
  getSequenceStats,
  closeConnection
} from '../../db/db.js';
import { sendEmail, verifyConnection, createTransport } from './mailer.js';

// Load environment variables from .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..', '..');
dotenv.config({ path: join(PROJECT_ROOT, '.env') });

// =============================================================================
// CONFIGURATION
// =============================================================================

// Default batch size (number of emails per run)
const DEFAULT_BATCH_SIZE = 20;

// Delay between emails in milliseconds (to avoid rate limits)
const DELAY_BETWEEN_EMAILS = 3000;  // 3 seconds

// Default sequence file
const DEFAULT_SEQUENCE = 'default';

// Sequences directory
const SEQUENCES_DIR = join(PROJECT_ROOT, 'sequences');

// =============================================================================
// SEQUENCE LOADING
// =============================================================================

/**
 * Load a sequence from JSON file
 * @param {string} sequenceName - Name of the sequence (without .json)
 * @returns {Array} Array of sequence steps
 */
function loadSequence(sequenceName) {
  const sequencePath = join(SEQUENCES_DIR, `${sequenceName}.json`);
  
  if (!fs.existsSync(sequencePath)) {
    throw new Error(`Sequence file not found: ${sequencePath}`);
  }
  
  const sequenceData = fs.readFileSync(sequencePath, 'utf8');
  const sequence = JSON.parse(sequenceData);
  
  // Validate sequence structure
  if (!Array.isArray(sequence)) {
    throw new Error('Sequence must be an array of steps');
  }
  
  // Sort by step number
  sequence.sort((a, b) => a.step - b.step);
  
  console.log(`✅ Loaded sequence: ${sequenceName} (${sequence.length} steps)`);
  return sequence;
}

/**
 * Get the sequence step for a lead
 * @param {Array} sequence - The sequence array
 * @param {number} stepNumber - Current step number
 * @returns {Object|null} The step object or null if exhausted
 */
function getSequenceStep(sequence, stepNumber) {
  return sequence.find(s => s.step === stepNumber) || null;
}

/**
 * Build email content from template with variable substitution
 * @param {Object} step - Sequence step with subject and body
 * @param {Object} lead - Lead data for substitution
 * @returns {Object} Email content { subject, html }
 */
function buildEmailFromTemplate(step, lead) {
  // Get name for personalization
  const name = lead.name || 'there';
  const firstName = name.split(' ')[0];
  const company = lead.company || lead.name || 'your business';
  
  // Variable substitution map
  const variables = {
    '{{name}}': firstName,
    '{{full_name}}': name,
    '{{company}}': company,
    '{{email}}': lead.email || '',
    '{{website}}': lead.website || '',
    '{{phone}}': lead.phone || ''
  };
  
  // Replace variables in subject and body
  let subject = step.subject;
  let body = step.body;
  
  for (const [key, value] of Object.entries(variables)) {
    subject = subject.replace(new RegExp(key, 'g'), value);
    body = body.replace(new RegExp(key, 'g'), value);
  }
  
  return { subject, html: body };
}

/**
 * Calculate next send time based on delay_hours
 * @param {number} delayHours - Hours to wait before next send
 * @returns {string} ISO datetime string
 */
function calculateNextSendTime(delayHours) {
  const now = new Date();
  now.setHours(now.getHours() + delayHours);
  return now.toISOString();
}

// =============================================================================
// QUEUE PROCESSING
// =============================================================================

/**
 * Process the email queue with sequence support
 * @param {Object} options - Processing options
 * @param {number} options.limit - Max emails to send
 * @param {boolean} options.dryRun - If true, don't actually send
 * @param {string} options.sequenceName - Sequence to use
 * @returns {Promise<Object>} Results summary
 */
async function processQueue(options = {}) {
  const limit = options.limit || DEFAULT_BATCH_SIZE;
  const dryRun = options.dryRun || false;
  const sequenceName = options.sequenceName || DEFAULT_SEQUENCE;
  
  console.log(`
╔════════════════════════════════════════════════════════════════════════════╗
║              Email Send Queue Engine (Multi-Step Sequences)                ║
╠════════════════════════════════════════════════════════════════════════════╣
║  Batch size:         ${limit.toString().padEnd(54)}║
║  Sequence:           ${sequenceName.padEnd(54)}║
║  Mode:               ${(dryRun ? 'DRY RUN (no emails sent)' : 'LIVE').padEnd(54)}║
╚════════════════════════════════════════════════════════════════════════════╝
  `);
  
  // Results tracking
  const results = {
    processed: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    exhausted: 0,
    byStep: {},
    errors: []
  };
  
  // Load the sequence
  let sequence;
  try {
    sequence = loadSequence(sequenceName);
  } catch (error) {
    console.error(`❌ Failed to load sequence: ${error.message}`);
    return results;
  }
  
  const maxStep = Math.max(...sequence.map(s => s.step));
  console.log(`   Max steps: ${maxStep + 1} (steps 0-${maxStep})`);
  
  // Verify SMTP connection (unless dry run)
  if (!dryRun) {
    console.log('\n🔌 Verifying SMTP connection...');
    try {
      const transporter = createTransport();
      const verified = await verifyConnection(transporter);
      if (!verified) {
        console.error('❌ Cannot proceed without SMTP connection');
        return results;
      }
    } catch (error) {
      console.error(`❌ SMTP Error: ${error.message}`);
      console.log('\n💡 Make sure you have set ZOHO_EMAIL and ZOHO_APP_PASSWORD in your .env file');
      return results;
    }
  }
  
  // Connect to database
  console.log('\n📂 Connecting to database...');
  const db = createConnection();
  await initializeSchema(db);
  await runMigrations(db);
  
  try {
    // Get leads ready to send
    console.log(`\n🔍 Fetching up to ${limit} leads ready to send...`);
    const leads = await getLeadsReadyToSend(db, limit);
    
    if (leads.length === 0) {
      console.log('\n📭 No leads ready to send.');
      console.log('   This could mean:');
      console.log('   • All leads have been contacted');
      console.log('   • Leads are waiting for their next_send_at time');
      console.log('   • No leads in database');
      
      const stats = await getLeadStats(db);
      console.log(`\n   Database status:`);
      console.log(`   • Total leads: ${stats.total}`);
      console.log(`   • Uncontacted: ${stats.uncontacted || 0}`);
      console.log(`   • Sent (in sequence): ${stats.sent || 0}`);
      console.log(`   • Exhausted: ${stats.exhausted || 0}`);
      console.log(`   • Replied: ${stats.replied || 0}`);
      
      await closeConnection(db);
      return results;
    }
    
    console.log(`\n📋 Found ${leads.length} leads ready to process\n`);
    
    // Process each lead
    for (let i = 0; i < leads.length; i++) {
      const lead = leads[i];
      const currentStep = lead.sequence_step || 0;
      results.processed++;
      
      console.log(`\n[${i + 1}/${leads.length}] Processing: ${lead.email}`);
      console.log(`   Name: ${lead.name || 'N/A'}`);
      console.log(`   Current step: ${currentStep}`);
      
      // Get the sequence step
      const step = getSequenceStep(sequence, currentStep);
      
      if (!step) {
        // No more steps - mark as exhausted
        console.log('   🏁 Sequence complete - marking as exhausted');
        await updateLeadSequence(db, lead.id, currentStep, null, 'exhausted');
        results.exhausted++;
        continue;
      }
      
      // Skip if email is invalid
      if (!lead.email || !lead.email.includes('@')) {
        console.log('   ⏭️ Skipped: Invalid email');
        results.skipped++;
        continue;
      }
      
      // Build the email from template
      const emailContent = buildEmailFromTemplate(step, lead);
      
      // Track by step
      if (!results.byStep[currentStep]) {
        results.byStep[currentStep] = { sent: 0, failed: 0 };
      }
      
      if (dryRun) {
        // Dry run - just log what would be sent
        console.log('   📝 [DRY RUN] Would send:');
        console.log(`      Step: ${currentStep}`);
        console.log(`      Subject: ${emailContent.subject}`);
        console.log(`      To: ${lead.email}`);
        results.sent++;
        results.byStep[currentStep].sent++;
      } else {
        // Actually send the email
        console.log(`   📤 Sending step ${currentStep} email...`);
        const sendResult = await sendEmail({
          to: lead.email,
          subject: emailContent.subject,
          html: emailContent.html
        });
        
        if (sendResult.success) {
          // Calculate next step and send time
          const nextStep = currentStep + 1;
          const nextStepData = getSequenceStep(sequence, nextStep);
          
          if (nextStepData) {
            // More steps to go - schedule next send
            const nextSendAt = calculateNextSendTime(nextStepData.delay_hours);
            await updateLeadSequence(db, lead.id, nextStep, nextSendAt, 'sent');
            console.log(`   ✅ Sent! Next step ${nextStep} scheduled for ${nextSendAt}`);
          } else {
            // This was the last step - mark as exhausted
            await updateLeadSequence(db, lead.id, nextStep, null, 'exhausted');
            console.log('   ✅ Sent! Sequence complete - marked as exhausted');
            results.exhausted++;
          }
          
          results.sent++;
          results.byStep[currentStep].sent++;
        } else {
          // Failed to send
          await updateLeadSequence(db, lead.id, currentStep, null, 'error');
          console.log(`   ❌ Failed: ${sendResult.error}`);
          results.failed++;
          results.byStep[currentStep].failed++;
          results.errors.push({ email: lead.email, step: currentStep, error: sendResult.error });
        }
        
        // Delay between emails (except for last one)
        if (i < leads.length - 1) {
          console.log(`   ⏳ Waiting ${DELAY_BETWEEN_EMAILS / 1000}s before next email...`);
          await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_EMAILS));
        }
      }
    }
    
    // Get final stats
    const finalStats = await getLeadStats(db);
    const sequenceStats = await getSequenceStats(db);
    
    // Print summary
    console.log(`
╔════════════════════════════════════════════════════════════════════════════╗
║                          SEND SUMMARY                                      ║
╠════════════════════════════════════════════════════════════════════════════╣
║  Processed:          ${results.processed.toString().padEnd(54)}║
║  Sent:               ${results.sent.toString().padEnd(54)}║
║  Failed:             ${results.failed.toString().padEnd(54)}║
║  Skipped:            ${results.skipped.toString().padEnd(54)}║
║  Exhausted:          ${results.exhausted.toString().padEnd(54)}║
╠════════════════════════════════════════════════════════════════════════════╣
║  SENT BY STEP                                                              ║
╠════════════════════════════════════════════════════════════════════════════╣`);
    
    for (const [step, data] of Object.entries(results.byStep)) {
      console.log(`║  Step ${step}:             ${data.sent} sent, ${data.failed} failed`.padEnd(77) + '║');
    }
    
    console.log(`╠════════════════════════════════════════════════════════════════════════════╣
║  DATABASE STATUS                                                           ║
╠════════════════════════════════════════════════════════════════════════════╣
║  Total leads:        ${finalStats.total.toString().padEnd(54)}║
║  Uncontacted:        ${(finalStats.uncontacted || 0).toString().padEnd(54)}║
║  In sequence:        ${(finalStats.sent || 0).toString().padEnd(54)}║
║  Exhausted:          ${(finalStats.exhausted || 0).toString().padEnd(54)}║
║  Replied:            ${(finalStats.replied || 0).toString().padEnd(54)}║
║  Errors:             ${(finalStats.error || 0).toString().padEnd(54)}║
╚════════════════════════════════════════════════════════════════════════════╝
    `);
    
    // Show sequence step distribution
    if (sequenceStats.length > 0) {
      console.log('📊 Leads by sequence step (active):');
      sequenceStats.forEach(s => {
        console.log(`   Step ${s.sequence_step}: ${s.count} leads`);
      });
    }
    
    // Log any errors
    if (results.errors.length > 0) {
      console.log('\n❌ Errors:');
      results.errors.forEach(e => {
        console.log(`   • ${e.email} (step ${e.step}): ${e.error}`);
      });
    }
    
  } catch (error) {
    console.error(`\n❌ Fatal error: ${error.message}`);
  } finally {
    await closeConnection(db);
  }
  
  return results;
}

// =============================================================================
// CLI INTERFACE
// =============================================================================

/**
 * Parse command line arguments
 * @returns {Object} Parsed options
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    limit: DEFAULT_BATCH_SIZE,
    dryRun: false,
    sequenceName: DEFAULT_SEQUENCE
  };
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--limit' && args[i + 1]) {
      options.limit = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === '--dry-run') {
      options.dryRun = true;
    } else if (args[i] === '--sequence' && args[i + 1]) {
      options.sequenceName = args[i + 1];
      i++;
    } else if (args[i] === '--help') {
      console.log(`
Email Send Queue Engine (Multi-Step Sequences)

Usage:
  node services/outbound/sendQueue.js [options]

Options:
  --limit <n>         Maximum emails to send (default: ${DEFAULT_BATCH_SIZE})
  --dry-run           Preview mode - don't actually send emails
  --sequence <name>   Use specific sequence (default: ${DEFAULT_SEQUENCE})
  --help              Show this help message

Examples:
  node services/outbound/sendQueue.js                    # Send 20 emails
  node services/outbound/sendQueue.js --limit 5          # Send 5 emails
  node services/outbound/sendQueue.js --dry-run          # Preview without sending
  node services/outbound/sendQueue.js --sequence promo   # Use promo.json sequence

Sequence Files:
  Place JSON sequence files in /sequences folder
  See /sequences/default.json for format

Lead Status Flow:
  uncontacted → sent (step 0) → sent (step 1) → ... → exhausted
                    ↓
                  replied (if they respond - manual or via IMAP)

Environment Variables:
  ZOHO_EMAIL          Your Zoho email address
  ZOHO_APP_PASSWORD   Zoho app-specific password
      `);
      process.exit(0);
    }
  }
  
  return options;
}

// =============================================================================
// ENTRY POINT (only runs when executed directly, not when imported)
// =============================================================================

// Check if this file is being run directly (not imported)
const isMainModule = import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`;

if (isMainModule) {
  const options = parseArgs();
  processQueue(options);
}

// =============================================================================
// EXPORTS (for programmatic use)
// =============================================================================

export { 
  processQueue, 
  loadSequence, 
  buildEmailFromTemplate,
  calculateNextSendTime
};
