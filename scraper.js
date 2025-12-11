/**
 * Google Maps Scraper with Email Extraction (Multi-Query Version)
 * 
 * A scraper that searches Google Maps for multiple queries and extracts
 * business information, then visits each business website to scrape emails.
 * 
 * Usage: node scraper.js
 * 
 * Configure your search queries in the SEARCH_QUERIES array below.
 */

import puppeteer from 'puppeteer-core';
import fs from 'fs';

// =============================================================================
// CONFIGURATION
// =============================================================================

// All cities to search
const CITIES = [
  "Sunnyvale", "Mountain View", "Cupertino", "Santa Clara", "Palo Alto",
  "San Jose", "Campbell", "Milpitas", "Los Gatos", "Saratoga", "Portola Valley"
];

// All business categories to search
const CATEGORIES = [
  "dentist", "medical clinic", "urgent care", "chiropractor",
  "physical therapy", "optometrist", "dermatology",
  "med spa", "gym", "yoga studio", "martial arts",
  "hair salon", "barber shop", "tattoo shop",
  "retail store", "property management",
  "daycare", "preschool", "childcare", "learning center",
  "church", "car dealership", "auto repair"
];

// Generate all combinations: category + city
const SEARCH_QUERIES = CATEGORIES.flatMap(category =>
  CITIES.map(city => `${category} ${city}`)
);

// Common user-agent to avoid bot detection
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Number of results to scrape per query
const MAX_RESULTS = 80;

// Timeout for loading business websites (in milliseconds)
const WEBSITE_TIMEOUT = 10000;

// Regex pattern for extracting emails
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Wait for a random amount of time to appear more human-like
 * @param {number} min - Minimum milliseconds
 * @param {number} max - Maximum milliseconds
 */
async function randomDelay(min = 1000, max = 3000) {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  console.log(`  ⏳ Waiting ${delay}ms...`);
  await new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Scroll the results panel to load more businesses
 * Continues scrolling until MAX_RESULTS is reached OR no new results load
 * @param {object} page - Puppeteer page object
 * @returns {number} - Total number of results loaded
 */
async function scrollResultsPanel(page) {
  console.log('  📜 Scrolling to load more results...');
  
  // Find the scrollable results container
  const scrollable = await page.$('div[role="feed"]');
  
  if (!scrollable) {
    console.log('  ⚠️ Could not find scrollable container');
    return 0;
  }
  
  let previousCount = 0;
  let currentCount = 0;
  let noNewResultsCount = 0;
  const maxNoNewResultsAttempts = 5;  // Stop after 5 attempts with no new results
  
  // Keep scrolling until we have enough results or no more are loading
  while (currentCount < MAX_RESULTS && noNewResultsCount < maxNoNewResultsAttempts) {
    // Count current results
    const resultLinks = await page.$$('div[role="feed"] > div > div > a[href^="https://www.google.com/maps/place"]');
    currentCount = resultLinks.length;
    
    console.log(`    📊 Loaded ${currentCount} results so far...`);
    
    // Check if we got new results
    if (currentCount === previousCount) {
      noNewResultsCount++;
      console.log(`    ⏸️ No new results (attempt ${noNewResultsCount}/${maxNoNewResultsAttempts})`);
    } else {
      noNewResultsCount = 0;  // Reset counter if we got new results
    }
    
    previousCount = currentCount;
    
    // Check if we've reached the end of results (look for "end of list" indicator)
    const endOfList = await page.$('div[role="feed"] > div > p');
    if (endOfList) {
      const endText = await page.evaluate(el => el.textContent, endOfList);
      if (endText && endText.toLowerCase().includes("end of list")) {
        console.log('    🏁 Reached end of results list');
        break;
      }
    }
    
    // Scroll down
    await page.evaluate((el) => {
      el.scrollBy(0, 1000);
    }, scrollable);
    
    // Random delay between scrolls
    await randomDelay(800, 1500);
  }
  
  console.log(`  ✅ Finished scrolling. Total results loaded: ${currentCount}`);
  return currentCount;
}

/**
 * Extract text content safely from a selector
 * @param {object} page - Puppeteer page object
 * @param {string} selector - CSS selector
 * @returns {string|null} - Text content or null
 */
async function safeTextContent(page, selector) {
  try {
    const element = await page.$(selector);
    if (element) {
      return await page.evaluate(el => el.textContent?.trim(), element);
    }
  } catch (e) {
    // Element not found, return null
  }
  return null;
}

/**
 * Escape CSV field (handle commas and quotes)
 * @param {string} field - Field value
 * @returns {string} - Escaped field
 */
function escapeCSV(field) {
  if (!field) return '';
  // If field contains comma, newline, or quote, wrap in quotes and escape existing quotes
  if (field.includes(',') || field.includes('\n') || field.includes('"')) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
}

/**
 * Generate output filename from query
 * Replaces spaces with hyphens and adds .csv extension
 * @param {string} query - Search query
 * @returns {string} - Filename
 */
function generateFilename(query) {
  const sanitized = query.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  return `results-${sanitized}.csv`;
}

/**
 * Write results to CSV file
 * @param {Array} results - Array of business objects
 * @param {string} filename - Output filename
 */
function writeToCSV(results, filename) {
  // CSV header - includes Emails column
  const header = 'Name,Address,Phone,Website,Rating,Emails\n';
  
  // Convert each result to CSV row
  const rows = results.map(r => {
    return [
      escapeCSV(r.name),
      escapeCSV(r.address),
      escapeCSV(r.phone),
      escapeCSV(r.website),
      escapeCSV(r.rating),
      escapeCSV(r.emails)  // Emails as semicolon-separated string
    ].join(',');
  }).join('\n');
  
  // Write to file
  fs.writeFileSync(filename, header + rows, 'utf8');
  console.log(`\n✅ Results saved to ${filename}`);
}

/**
 * Extract all emails from HTML content
 * @param {string} html - Raw HTML content
 * @returns {Array} - Array of unique email addresses
 */
function extractEmailsFromHTML(html) {
  if (!html) return [];
  
  // Find all emails using regex
  const matches = html.match(EMAIL_REGEX) || [];
  
  // Deduplicate and filter out common false positives
  const uniqueEmails = [...new Set(matches)].filter(email => {
    // Filter out image files and common non-email patterns
    const lowerEmail = email.toLowerCase();
    return !lowerEmail.endsWith('.png') &&
           !lowerEmail.endsWith('.jpg') &&
           !lowerEmail.endsWith('.gif') &&
           !lowerEmail.endsWith('.svg') &&
           !lowerEmail.includes('example.com') &&
           !lowerEmail.includes('domain.com') &&
           !lowerEmail.includes('email.com') &&
           !lowerEmail.includes('yoursite.com');
  });
  
  return uniqueEmails;
}

/**
 * Normalize a URL to ensure it has a protocol
 * @param {string} url - The URL to normalize
 * @returns {string} - Normalized URL with protocol
 */
function normalizeUrl(url) {
  if (!url) return null;
  
  // Remove any leading/trailing whitespace
  url = url.trim();
  
  // If URL doesn't start with http:// or https://, add https://
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'https://' + url;
  }
  
  return url;
}

/**
 * Scrape emails from a business website
 * @param {object} browser - Puppeteer browser object
 * @param {string} websiteUrl - The business website URL
 * @returns {Array} - Array of found email addresses
 */
async function scrapeEmailsFromWebsite(browser, websiteUrl) {
  // Normalize the URL
  const normalizedUrl = normalizeUrl(websiteUrl);
  if (!normalizedUrl) return [];
  
  console.log(`      🌐 Visiting website: ${normalizedUrl}`);
  
  // Create a new page for website scraping
  const page = await browser.newPage();
  await page.setUserAgent(USER_AGENT);
  await page.setViewport({ width: 1920, height: 1080 });
  
  // Collect all emails found across pages
  let allEmails = [];
  
  try {
    // ==========================================================================
    // STEP 1: Visit the main website page
    // ==========================================================================
    await page.goto(normalizedUrl, {
      waitUntil: 'domcontentloaded',
      timeout: WEBSITE_TIMEOUT
    });
    
    // Get HTML from main page
    const mainPageHTML = await page.content();
    const mainPageEmails = extractEmailsFromHTML(mainPageHTML);
    allEmails.push(...mainPageEmails);
    console.log(`        📧 Found ${mainPageEmails.length} emails on main page`);
    
    // ==========================================================================
    // STEP 2: Look for Contact/About/Support pages
    // ==========================================================================
    // Find links that might lead to contact pages
    const contactLinks = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href]'));
      const contactKeywords = ['contact', 'about', 'support', 'reach', 'get-in-touch', 'connect'];
      
      // Find links containing contact-related keywords
      const contactUrls = [];
      for (const link of links) {
        const href = link.href;
        const text = link.textContent.toLowerCase();
        const hrefLower = href.toLowerCase();
        
        for (const keyword of contactKeywords) {
          if (text.includes(keyword) || hrefLower.includes(keyword)) {
            // Only add if it's a valid URL and not already added
            if (href.startsWith('http') && !contactUrls.includes(href)) {
              contactUrls.push(href);
              break;
            }
          }
        }
      }
      
      // Return max 3 contact links to avoid too many requests
      return contactUrls.slice(0, 3);
    });
    
    console.log(`        🔗 Found ${contactLinks.length} contact/about pages`);
    
    // ==========================================================================
    // STEP 3: Visit each contact page and extract emails
    // ==========================================================================
    for (const contactUrl of contactLinks) {
      try {
        console.log(`        📄 Checking: ${contactUrl}`);
        
        await page.goto(contactUrl, {
          waitUntil: 'domcontentloaded',
          timeout: WEBSITE_TIMEOUT
        });
        
        // Get HTML and extract emails
        const contactPageHTML = await page.content();
        const contactPageEmails = extractEmailsFromHTML(contactPageHTML);
        allEmails.push(...contactPageEmails);
        
        if (contactPageEmails.length > 0) {
          console.log(`        📧 Found ${contactPageEmails.length} emails on contact page`);
        }
        
        // Small delay between page loads
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (contactError) {
        // Silently skip failed contact pages
        console.log(`        ⚠️ Could not load contact page`);
      }
    }
    
  } catch (error) {
    // Website failed to load - skip without crashing
    console.log(`        ❌ Website error: ${error.message.substring(0, 50)}...`);
  } finally {
    // Always close the page to free resources
    await page.close();
  }
  
  // Deduplicate all collected emails
  const uniqueEmails = [...new Set(allEmails)];
  return uniqueEmails;
}

// =============================================================================
// MAIN SCRAPING FUNCTIONS
// =============================================================================

/**
 * Extract details from a business detail page
 * @param {object} page - Puppeteer page object
 * @returns {object} - Business details
 */
async function extractBusinessDetails(page) {
  // Wait for the detail panel to load
  await randomDelay(1500, 2500);
  
  const details = {
    name: null,
    address: null,
    phone: null,
    website: null,
    rating: null,
    emails: null  // Will be populated later
  };
  
  try {
    // Business name - usually in a h1 or prominent heading
    details.name = await safeTextContent(page, 'h1.DUwDvf');
    
    // Rating - look for the rating span
    const ratingEl = await page.$('div.F7nice span[aria-hidden="true"]');
    if (ratingEl) {
      details.rating = await page.evaluate(el => el.textContent?.trim(), ratingEl);
    }
    
    // Address - look for the address button/link
    const addressEl = await page.$('button[data-item-id="address"] div.fontBodyMedium');
    if (addressEl) {
      details.address = await page.evaluate(el => el.textContent?.trim(), addressEl);
    }
    
    // Phone - look for the phone button
    const phoneEl = await page.$('button[data-item-id^="phone:"] div.fontBodyMedium');
    if (phoneEl) {
      details.phone = await page.evaluate(el => el.textContent?.trim(), phoneEl);
    }
    
    // Website - look for the website link
    const websiteEl = await page.$('a[data-item-id="authority"] div.fontBodyMedium');
    if (websiteEl) {
      details.website = await page.evaluate(el => el.textContent?.trim(), websiteEl);
    }
    
    // If website not found with first selector, try alternative
    if (!details.website) {
      const altWebsiteEl = await page.$('a[aria-label^="Website:"]');
      if (altWebsiteEl) {
        details.website = await page.evaluate(el => el.getAttribute('href'), altWebsiteEl);
      }
    }
    
  } catch (error) {
    console.log(`  ⚠️ Error extracting details: ${error.message}`);
  }
  
  return details;
}

/**
 * Scrape Google Maps for a single search query
 * @param {object} browser - Puppeteer browser object
 * @param {object} page - Puppeteer page object (main Maps page)
 * @param {string} searchQuery - What to search for
 * @returns {object} - { results: Array, emailCount: number }
 */
async function scrapeQuery(browser, page, searchQuery) {
  console.log(`\n${'='.repeat(70)}`);
  console.log(`🔍 Scraping query: "${searchQuery}"`);
  console.log(`${'='.repeat(70)}\n`);
  
  const results = [];
  let emailCount = 0;
  
  try {
    // ==========================================================================
    // STEP 1: Navigate to Google Maps (fresh search)
    // ==========================================================================
    console.log('📍 Step 1: Opening Google Maps...');
    await page.goto('https://www.google.com/maps', { 
      waitUntil: 'networkidle2',
      timeout: 60000 
    });
    await randomDelay(2000, 4000);
    
    // ==========================================================================
    // STEP 2: Enter search query
    // ==========================================================================
    console.log('📍 Step 2: Entering search query...');
    
    // Find and click the search box
    const searchBox = await page.$('#searchboxinput');
    if (!searchBox) {
      throw new Error('Could not find search box');
    }
    
    // Clear any existing text
    await searchBox.click({ clickCount: 3 });
    await page.keyboard.press('Backspace');
    await randomDelay(300, 500);
    
    // Type the search query slowly to appear human-like
    await page.type('#searchboxinput', searchQuery, { delay: 100 });
    await randomDelay(500, 1000);
    
    // Press Enter to search
    await page.keyboard.press('Enter');
    console.log('  🔎 Search submitted, waiting for results...');
    
    // Wait for results to load
    await page.waitForSelector('div[role="feed"]', { timeout: 30000 });
    await randomDelay(2000, 3000);
    
    // ==========================================================================
    // STEP 3: Scroll to load more results (until MAX_RESULTS or no more loading)
    // ==========================================================================
    console.log('📍 Step 3: Loading more results...');
    await scrollResultsPanel(page);
    
    // ==========================================================================
    // STEP 4: Get all result items
    // ==========================================================================
    console.log('📍 Step 4: Finding business listings...');
    
    // Find all business result links
    const resultLinks = await page.$$('div[role="feed"] > div > div > a[href^="https://www.google.com/maps/place"]');
    console.log(`  📋 Found ${resultLinks.length} businesses`);
    
    // Limit to MAX_RESULTS
    const linksToProcess = resultLinks.slice(0, MAX_RESULTS);
    
    // ==========================================================================
    // STEP 5: Click each result and extract details
    // ==========================================================================
    console.log('📍 Step 5: Extracting business details...\n');
    
    for (let i = 0; i < linksToProcess.length; i++) {
      console.log(`  📌 Processing business ${i + 1}/${linksToProcess.length}...`);
      
      try {
        // Re-fetch the links since the DOM may have changed
        const currentLinks = await page.$$('div[role="feed"] > div > div > a[href^="https://www.google.com/maps/place"]');
        
        if (i >= currentLinks.length) {
          console.log('  ⚠️ Link no longer available, skipping...');
          continue;
        }
        
        // Click on the business to open its detail panel
        await currentLinks[i].click();
        
        // Wait for detail panel to load
        await page.waitForSelector('h1.DUwDvf', { timeout: 10000 }).catch(() => {});
        
        // Extract the details
        const businessData = await extractBusinessDetails(page);
        
        if (businessData.name) {
          console.log(`    ✅ Scraped: ${businessData.name}`);
          
          // ==========================================================================
          // STEP 5b: Scrape emails from business website
          // ==========================================================================
          if (businessData.website) {
            console.log(`    🔍 Scraping emails from website...`);
            const emails = await scrapeEmailsFromWebsite(browser, businessData.website);
            
            if (emails.length > 0) {
              // Store emails as semicolon-separated string (to avoid CSV comma conflicts)
              businessData.emails = emails.join('; ');
              emailCount += emails.length;
              console.log(`    📬 Total emails for this business: ${emails.length}`);
            } else {
              businessData.emails = '';
              console.log(`    📭 No emails found`);
            }
          } else {
            businessData.emails = '';
            console.log(`    ℹ️ No website URL, skipping email scrape`);
          }
          
          results.push(businessData);
        } else {
          console.log('    ⚠️ Could not extract business name, skipping...');
        }
        
        // Random delay before next click
        await randomDelay(1000, 2000);
        
      } catch (error) {
        console.log(`    ❌ Error processing business: ${error.message}`);
      }
    }
    
    // ==========================================================================
    // STEP 6: Save results to CSV for this query
    // ==========================================================================
    console.log('\n📍 Step 6: Saving results...');
    
    if (results.length > 0) {
      const filename = generateFilename(searchQuery);
      writeToCSV(results, filename);
      console.log(`\n🎉 Query complete: ${results.length} businesses, ${emailCount} emails`);
    } else {
      console.log('\n⚠️ No results were scraped for this query.');
    }
    
  } catch (error) {
    console.error(`\n❌ Error scraping query "${searchQuery}": ${error.message}`);
  }
  
  return { results, emailCount };
}

/**
 * Main function - runs scraper for provided queries
 * @param {Array} queries - Array of search queries to process
 */
async function main(queries) {
  console.log(`
╔════════════════════════════════════════════════════════════════════════════╗
║       Google Maps Scraper with Email Extraction                            ║
╠════════════════════════════════════════════════════════════════════════════╣
║  Queries to process: ${queries.length.toString().padEnd(54)}║
║  Max results per query: ${MAX_RESULTS.toString().padEnd(51)}║
╚════════════════════════════════════════════════════════════════════════════╝
  `);
  
  // Print queries to be processed
  console.log('📋 Search queries:');
  queries.forEach((q, i) => console.log(`   ${i + 1}. ${q}`));
  console.log('');
  
  // Launch browser with anti-detection settings
  // Uses local Chrome installation instead of downloading Chromium
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  
  const page = await browser.newPage();
  
  // Set viewport and user agent
  await page.setViewport({ width: 1920, height: 1080 });
  await page.setUserAgent(USER_AGENT);
  
  // Additional anti-detection: remove webdriver property
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });
  
  // Track results for summary
  const summary = [];
  let totalResults = 0;
  let totalEmails = 0;
  
  try {
    // ==========================================================================
    // Process each query
    // ==========================================================================
    for (let i = 0; i < queries.length; i++) {
      const query = queries[i];
      console.log(`\n🔄 Processing query ${i + 1} of ${queries.length}...`);
      
      const { results, emailCount } = await scrapeQuery(browser, page, query);
      
      // Track for summary
      summary.push({
        query,
        results: results.length,
        emails: emailCount,
        filename: generateFilename(query)
      });
      
      totalResults += results.length;
      totalEmails += emailCount;
      
      // Delay between queries to avoid rate limiting
      if (i < queries.length - 1) {
        console.log('\n⏳ Waiting before next query...');
        await randomDelay(3000, 5000);
      }
    }
    
  } catch (error) {
    console.error(`\n❌ Fatal error: ${error.message}`);
  } finally {
    // Close browser
    console.log('\n👋 Closing browser...');
    await browser.close();
  }
  
  // ==========================================================================
  // Print final summary
  // ==========================================================================
  console.log(`
╔════════════════════════════════════════════════════════════════════════════╗
║                           FINAL SUMMARY                                    ║
╠════════════════════════════════════════════════════════════════════════════╣`);
  
  summary.forEach(s => {
    const queryPadded = s.query.padEnd(30);
    const resultsPadded = s.results.toString().padStart(4);
    const emailsPadded = s.emails.toString().padStart(4);
    console.log(`║  ${queryPadded} │ Results: ${resultsPadded} │ Emails: ${emailsPadded}      ║`);
  });
  
  console.log(`╠════════════════════════════════════════════════════════════════════════════╣`);
  console.log(`║  TOTAL                               │ Results: ${totalResults.toString().padStart(4)} │ Emails: ${totalEmails.toString().padStart(4)}      ║`);
  console.log(`╚════════════════════════════════════════════════════════════════════════════╝`);
  
  console.log('\n📁 Output files:');
  summary.forEach(s => {
    console.log(`   • ${s.filename}`);
  });
  
  console.log(`\n✅ All queries completed!`);
}

// =============================================================================
// ENTRY POINT
// =============================================================================

// Check for command line argument (single-query mode)
const singleQuery = process.argv[2];

if (singleQuery) {
  // Single-query mode: run only the provided query
  console.log(`\n🎯 Single-query mode: "${singleQuery}"\n`);
  main([singleQuery]);
} else {
  // Multi-query mode: run all queries from SEARCH_QUERIES
  console.log(`\n📋 Multi-query mode: Running ${SEARCH_QUERIES.length} queries\n`);
  main(SEARCH_QUERIES);
}
