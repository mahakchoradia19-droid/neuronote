import { NextResponse } from 'next/server';
import { getAllDocuments } from '@/lib/db';

export async function GET() {
  try {
    const documents = await getAllDocuments();
    return NextResponse.json({ documents });
  } catch (error) {
    console.error('Graphs list error:', error);
    return NextResponse.json({ error: 'Failed to load documents' }, { status: 500 });
  }
}
