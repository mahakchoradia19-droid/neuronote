import { NextResponse } from 'next/server';
import { getDocumentGraph } from '@/lib/db';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const docId = Number.parseInt(id, 10);

    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: 'Invalid document id' }, { status: 400 });
    }

    const graph = await getDocumentGraph(docId);

    if (!graph) {
      return NextResponse.json({ error: 'Graph not found' }, { status: 404 });
    }

    return NextResponse.json(graph);
  } catch (error) {
    console.error('Graph fetch error:', error);
    return NextResponse.json({ error: 'Failed to load graph' }, { status: 500 });
  }
}
