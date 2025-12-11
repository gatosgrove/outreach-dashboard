/**
 * Email Mailer Service
 * 
 * Nodemailer transport configured for Zoho SMTP.
 * Handles sending individual emails with error handling.
 * 
 * Environment Variables Required:
 *   ZOHO_EMAIL - Your Zoho email address
 *   ZOHO_APP_PASSWORD - Zoho app-specific password
 * 
 * Future Expansion:
 *   - Multiple SMTP accounts (round-robin or failover)
 *   - Rate limiting per account
 *   - Open/click tracking pixel injection
 *   - Attachment support
 */

import nodemailer from 'nodemailer';

// =============================================================================
// CONFIGURATION
// =============================================================================

// Zoho SMTP settings
const SMTP_CONFIG = {
  host: 'smtp.zoho.com',
  port: 465,
  secure: true,  // Use SSL
  auth: {
    user: process.env.ZOHO_EMAIL,
    pass: process.env.ZOHO_APP_PASSWORD
  }
};

// Default sender name (can be overridden)
const DEFAULT_FROM_NAME = 'Joel';

// =============================================================================
// TRANSPORT CREATION
// =============================================================================

/**
 * Create and verify the Nodemailer transport
 * @returns {nodemailer.Transporter} Configured transporter
 */
function createTransport() {
  // Validate environment variables
  if (!process.env.ZOHO_EMAIL) {
    throw new Error('ZOHO_EMAIL environment variable is not set');
  }
  if (!process.env.ZOHO_APP_PASSWORD) {
    throw new Error('ZOHO_APP_PASSWORD environment variable is not set');
  }
  
  const transporter = nodemailer.createTransport(SMTP_CONFIG);
  
  return transporter;
}

/**
 * Verify SMTP connection
 * @param {nodemailer.Transporter} transporter - The transporter to verify
 * @returns {Promise<boolean>} True if connection successful
 */
async function verifyConnection(transporter) {
  try {
    await transporter.verify();
    console.log('✅ SMTP connection verified');
    return true;
  } catch (error) {
    console.error('❌ SMTP connection failed:', error.message);
    return false;
  }
}

// =============================================================================
// EMAIL SENDING
// =============================================================================

/**
 * Send an email via Zoho SMTP
 * 
 * @param {Object} options - Email options
 * @param {string} options.to - Recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} options.html - HTML body content
 * @param {string} [options.text] - Plain text body (optional, auto-generated from HTML if not provided)
 * @param {string} [options.from] - Custom from address (defaults to ZOHO_EMAIL)
 * @param {string} [options.replyTo] - Reply-to address (optional)
 * @returns {Promise<Object>} Result object { success: boolean, error?: string, messageId?: string }
 */
async function sendEmail({ to, subject, html, text, from, replyTo }) {
  try {
    // Validate required fields
    if (!to) {
      return { success: false, error: 'Recipient email (to) is required' };
    }
    if (!subject) {
      return { success: false, error: 'Subject is required' };
    }
    if (!html) {
      return { success: false, error: 'HTML body is required' };
    }
    
    // Create transporter
    const transporter = createTransport();
    
    // Build email options
    const mailOptions = {
      from: from || `${DEFAULT_FROM_NAME} <${process.env.ZOHO_EMAIL}>`,
      to: to,
      subject: subject,
      html: html,
      text: text || htmlToText(html),  // Auto-generate plain text if not provided
      replyTo: replyTo || process.env.ZOHO_EMAIL
    };
    
    // Send the email
    const info = await transporter.sendMail(mailOptions);
    
    console.log(`  📧 Email sent to ${to} (ID: ${info.messageId})`);
    
    return {
      success: true,
      messageId: info.messageId,
      response: info.response
    };
    
  } catch (error) {
    console.error(`  ❌ Failed to send to ${to}: ${error.message}`);
    
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send a batch of emails with delay between sends
 * 
 * @param {Array<Object>} emails - Array of email objects { to, subject, html }
 * @param {number} delayMs - Delay between emails in milliseconds (default: 2000)
 * @returns {Promise<Object>} Batch results { sent: number, failed: number, results: Array }
 */
async function sendBatch(emails, delayMs = 2000) {
  const results = {
    sent: 0,
    failed: 0,
    results: []
  };
  
  for (let i = 0; i < emails.length; i++) {
    const email = emails[i];
    
    // Send the email
    const result = await sendEmail(email);
    results.results.push({ email: email.to, ...result });
    
    if (result.success) {
      results.sent++;
    } else {
      results.failed++;
    }
    
    // Delay between emails (except for last one)
    if (i < emails.length - 1) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  
  return results;
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Convert HTML to plain text (simple conversion)
 * @param {string} html - HTML content
 * @returns {string} Plain text
 */
function htmlToText(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')      // Convert <br> to newlines
    .replace(/<\/p>/gi, '\n\n')          // Convert </p> to double newlines
    .replace(/<[^>]+>/g, '')             // Remove all other HTML tags
    .replace(/&nbsp;/g, ' ')             // Convert &nbsp; to space
    .replace(/&amp;/g, '&')              // Convert &amp; to &
    .replace(/&lt;/g, '<')               // Convert &lt; to <
    .replace(/&gt;/g, '>')               // Convert &gt; to >
    .replace(/\n{3,}/g, '\n\n')          // Collapse multiple newlines
    .trim();
}

/**
 * Validate an email address format
 * @param {string} email - Email to validate
 * @returns {boolean} True if valid format
 */
function isValidEmailFormat(email) {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  sendEmail,
  sendBatch,
  createTransport,
  verifyConnection,
  isValidEmailFormat,
  htmlToText
};


