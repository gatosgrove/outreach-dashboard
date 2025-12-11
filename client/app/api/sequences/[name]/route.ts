export const runtime = "nodejs";

import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

// Real sequences directory (in project root)
const SEQUENCES_DIR = path.join(process.cwd(), '..', 'sequences');

export async function GET(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const filePath = path.join(SEQUENCES_DIR, `${params.name}.json`);
    
    if (!existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Sequence not found' },
        { status: 404 }
      );
    }
    
    const content = await readFile(filePath, 'utf8');
    const steps = JSON.parse(content);
    
    return NextResponse.json({ 
      name: params.name, 
      steps 
    });
  } catch (error) {
    console.error('Error fetching sequence:', error);
    return NextResponse.json(
      { error: 'Failed to fetch sequence', details: String(error) },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const { steps } = await request.json();
    
    if (!steps || !Array.isArray(steps)) {
      return NextResponse.json(
        { error: 'Steps array is required' },
        { status: 400 }
      );
    }
    
    // Validate steps structure
    for (const step of steps) {
      if (typeof step.step !== 'number' || 
          typeof step.subject !== 'string' || 
          typeof step.body !== 'string' ||
          typeof step.delay_hours !== 'number') {
        return NextResponse.json(
          { error: 'Invalid step structure. Each step needs: step (number), subject (string), body (string), delay_hours (number)' },
          { status: 400 }
        );
      }
    }
    
    const filePath = path.join(SEQUENCES_DIR, `${params.name}.json`);
    
    // Sort steps by step number
    const sortedSteps = [...steps].sort((a, b) => a.step - b.step);
    
    // Write to file
    await writeFile(filePath, JSON.stringify(sortedSteps, null, 2), 'utf8');
    
    console.log(`[API] Saved sequence: ${params.name}`);
    
    return NextResponse.json({ 
      success: true,
      name: params.name,
      steps: sortedSteps
    });
  } catch (error) {
    console.error('Error saving sequence:', error);
    return NextResponse.json(
      { error: 'Failed to save sequence', details: String(error) },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { name: string } }
) {
  try {
    const filePath = path.join(SEQUENCES_DIR, `${params.name}.json`);
    
    if (!existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Sequence not found' },
        { status: 404 }
      );
    }
    
    // Prevent deleting default sequence
    if (params.name === 'default') {
      return NextResponse.json(
        { error: 'Cannot delete the default sequence' },
        { status: 400 }
      );
    }
    
    await unlink(filePath);
    
    console.log(`[API] Deleted sequence: ${params.name}`);
    
    return NextResponse.json({ 
      success: true,
      message: `Sequence '${params.name}' deleted`
    });
  } catch (error) {
    console.error('Error deleting sequence:', error);
    return NextResponse.json(
      { error: 'Failed to delete sequence', details: String(error) },
      { status: 500 }
    );
  }
}
