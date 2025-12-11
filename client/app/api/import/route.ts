export const runtime = "nodejs";

import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { insertLead, leadExists } from '@/lib/db';

// Import the CSV importer (only uses parsing, not DB)
// @ts-ignore - JavaScript module
import { importCSVWithHelpers } from "../../../../services/importer/importer.js";

// Directory for new CSV files
const LEADS_NEW_DIR = path.join(process.cwd(), '..', 'leads', 'new');

export async function POST(request: NextRequest) {
  try {
    console.log('[API/Import] Starting CSV import...');
    
    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }
    
    // Validate file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      return NextResponse.json(
        { success: false, error: 'File must be a CSV' },
        { status: 400 }
      );
    }
    
    console.log(`[API/Import] Received file: ${file.name}`);
    
    // Ensure leads/new directory exists
    if (!existsSync(LEADS_NEW_DIR)) {
      await mkdir(LEADS_NEW_DIR, { recursive: true });
      console.log('[API/Import] Created leads/new directory');
    }
    
    // Generate unique filename
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const filename = `${timestamp}-${sanitizedName}`;
    const filePath = path.join(LEADS_NEW_DIR, filename);
    
    // Save file to disk
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);
    
    console.log(`[API/Import] Saved file to: ${filePath}`);
    
    // Import the CSV using the importer with our DB helpers
    const stats = await importCSVWithHelpers(filePath, insertLead, leadExists);
    
    console.log('[API/Import] Import complete:', stats);
    
    return NextResponse.json({
      success: true,
      filename,
      total: stats.total || 0,
      imported: stats.imported || 0,
      skipped: stats.skipped || 0,
      duplicates: stats.duplicates || 0,
      invalidEmails: stats.invalidEmails || 0,
    });
  } catch (error: any) {
    console.error('[API/Import] Error:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to import CSV', 
        details: error.message || String(error)
      },
      { status: 500 }
    );
  }
}
