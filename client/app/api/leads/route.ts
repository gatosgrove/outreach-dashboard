export const runtime = "nodejs";

import { NextRequest, NextResponse } from 'next/server';
import { getLeads, insertLead, leadExists } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    const filters = {
      status: searchParams.get('status') || undefined,
      source: searchParams.get('source') || undefined,
      sequence_step: searchParams.get('sequence_step') 
        ? parseInt(searchParams.get('sequence_step')!) 
        : undefined,
      search: searchParams.get('search') || undefined,
      page: parseInt(searchParams.get('page') || '1'),
      limit: parseInt(searchParams.get('limit') || '50'),
    };
    
    const { leads, total } = getLeads(filters);
    
    return NextResponse.json({ leads, total });
  } catch (error) {
    console.error('Error fetching leads:', error);
    return NextResponse.json(
      { error: 'Failed to fetch leads', details: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // Validate required field
    if (!body.email) {
      return NextResponse.json(
        { success: false, error: 'Email is required' },
        { status: 400 }
      );
    }
    
    // Normalize email
    const email = body.email.toLowerCase().trim();
    
    // Check if lead already exists
    if (leadExists(email)) {
      return NextResponse.json(
        { success: false, error: 'A lead with this email already exists' },
        { status: 400 }
      );
    }
    
    // Insert the lead
    const leadId = insertLead({
      name: body.name || null,
      email: email,
      company: body.company || null,
      phone: body.phone || null,
      website: body.website || null,
      source: body.source || 'manual',
      status: 'uncontacted',
    });
    
    console.log(`[API/Leads] Created lead #${leadId}: ${email}`);
    
    return NextResponse.json({ 
      success: true, 
      id: leadId,
      message: 'Lead created successfully'
    });
  } catch (error: any) {
    console.error('Error creating lead:', error);
    
    // Handle unique constraint error
    if (error.message?.includes('UNIQUE')) {
      return NextResponse.json(
        { success: false, error: 'A lead with this email already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { success: false, error: 'Failed to create lead', details: String(error) },
      { status: 500 }
    );
  }
}
