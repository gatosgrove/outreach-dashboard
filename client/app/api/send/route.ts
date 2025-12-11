export const runtime = "nodejs";

import { NextRequest, NextResponse } from 'next/server';

// Import the real send queue processor
// @ts-ignore - JavaScript module
import { processQueue } from "../../../../services/outbound/sendQueue.js";

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dryRun = searchParams.get('dry') === 'true';
    const limit = parseInt(searchParams.get('limit') || '20');
    
    console.log(`[API] Running send queue - dryRun: ${dryRun}, limit: ${limit}`);
    
    // Call the real processQueue function from sendQueue.js
    const results = await processQueue({ 
      dryRun, 
      limit,
      sequenceName: 'default'
    });
    
    return NextResponse.json({
      success: true,
      dryRun,
      processed: results.processed || 0,
      sent: results.sent || 0,
      failed: results.failed || 0,
      skipped: results.skipped || 0,
      exhausted: results.exhausted || 0,
      errors: results.errors || [],
    });
  } catch (error) {
    console.error('Error running send queue:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to process queue', 
        details: String(error) 
      },
      { status: 500 }
    );
  }
}
