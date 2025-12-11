export const runtime = "nodejs";

import { NextResponse } from 'next/server';
import { getQueuedLeads, getUpcomingLeads } from '@/lib/db';

export async function GET() {
  try {
    const ready = getQueuedLeads(50);
    const upcoming = getUpcomingLeads(50);
    
    return NextResponse.json({ ready, upcoming });
  } catch (error) {
    console.error('Error fetching queue:', error);
    return NextResponse.json(
      { error: 'Failed to fetch queue', details: String(error) },
      { status: 500 }
    );
  }
}
