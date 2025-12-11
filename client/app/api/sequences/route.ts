export const runtime = "nodejs";

import { NextRequest, NextResponse } from 'next/server';
import { readdir, writeFile } from 'fs/promises';
import { existsSync, mkdirSync } from 'fs';
import path from 'path';

// Real sequences directory (in project root)
const SEQUENCES_DIR = path.join(process.cwd(), '..', 'sequences');

export async function GET() {
  try {
    // Ensure directory exists
    if (!existsSync(SEQUENCES_DIR)) {
      mkdirSync(SEQUENCES_DIR, { recursive: true });
      return NextResponse.json({ sequences: [] });
    }
    
    // Read all JSON files in sequences directory
    const files = await readdir(SEQUENCES_DIR);
    const sequences = files
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
    
    return NextResponse.json({ sequences });
  } catch (error) {
    console.error('Error fetching sequences:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sequences', details: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { name } = await request.json();
    
    if (!name) {
      return NextResponse.json(
        { error: 'Sequence name is required' },
        { status: 400 }
      );
    }
    
    // Sanitize name
    const sanitizedName = name.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    const filePath = path.join(SEQUENCES_DIR, `${sanitizedName}.json`);
    
    // Check if already exists
    if (existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Sequence already exists' },
        { status: 400 }
      );
    }
    
    // Ensure directory exists
    if (!existsSync(SEQUENCES_DIR)) {
      mkdirSync(SEQUENCES_DIR, { recursive: true });
    }
    
    // Create default sequence
    const defaultSequence = [
      {
        step: 0,
        subject: 'Hello from our team',
        delay_hours: 0,
        body: '<p>Hi {{name}},</p><p>Your message here.</p>'
      }
    ];
    
    await writeFile(filePath, JSON.stringify(defaultSequence, null, 2), 'utf8');
    
    return NextResponse.json({ 
      success: true, 
      name: sanitizedName,
      steps: defaultSequence 
    });
  } catch (error) {
    console.error('Error creating sequence:', error);
    return NextResponse.json(
      { error: 'Failed to create sequence', details: String(error) },
      { status: 500 }
    );
  }
}
