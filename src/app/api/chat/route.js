import { NextResponse } from 'next/server';
import { searchDocumentChunks } from '@/lib/db';
import { chatWithTextbook, getQueryEmbedding, AIProcessingError } from '@/lib/ai/processor';
import { rateLimit } from '@/lib/rate-limit';

const MAX_QUERY_LENGTH = 2000;

export async function POST(request) {
  const limited = rateLimit(request, 'chat', { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const docId = Number.parseInt(body?.docId, 10);
    const query = typeof body?.query === 'string' ? body.query.trim() : '';

    if (!Number.isInteger(docId) || docId <= 0 || !query) {
      return NextResponse.json({ error: 'Missing or invalid docId or query' }, { status: 400 });
    }

    if (query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json({ error: 'Question is too long (max 2000 characters)' }, { status: 413 });
    }

    // 1. Get embedding for the user's question
    const queryEmbedding = await getQueryEmbedding(query);

    // 2. Cosine similarity search against stored chunks
    const relevantChunks = await searchDocumentChunks(docId, queryEmbedding, 4);

    if (relevantChunks.length === 0) {
      return NextResponse.json({ error: 'No content found for this document' }, { status: 404 });
    }

    // 3. Generate response using RAG
    const reply = await chatWithTextbook(query, relevantChunks.map(c => c.text));

    return NextResponse.json({ reply });
  } catch (error) {
    console.error('Chat error:', error);
    if (error instanceof AIProcessingError && error.code === 'RATE_LIMIT') {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to generate a reply. Please try again.' }, { status: 500 });
  }
}
