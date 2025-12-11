export const runtime = "nodejs";

import { NextResponse } from 'next/server';
import { getRecentActivity } from '@/lib/db';

export async function GET() {
  try {
    const activity = getRecentActivity(20);
    return NextResponse.json({ activity });
  } catch (error) {
    console.error('Error fetching activity:', error);
    return NextResponse.json(
      { error: 'Failed to fetch activity', details: String(error) },
      { status: 500 }
    );
  }
}
