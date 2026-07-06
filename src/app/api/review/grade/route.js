import { NextResponse } from 'next/server';
import { openDb } from '@/lib/db';
import { recordReview } from '@/lib/spaced-repetition';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(request) {
  const limited = rateLimit(request, 'review', { limit: 300, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const flashcardId = Number.parseInt(body?.flashcardId, 10);
    const quality = Number.parseInt(body?.quality, 10);

    if (!Number.isInteger(flashcardId) || flashcardId <= 0) {
      return NextResponse.json({ error: 'Invalid flashcard id' }, { status: 400 });
    }

    if (!Number.isInteger(quality) || quality < 0 || quality > 5) {
      return NextResponse.json({ error: 'Quality must be 0-5' }, { status: 400 });
    }

    const db = await openDb();
    const updated = await recordReview(db, flashcardId, quality);

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Review grade error:', error);
    return NextResponse.json({ error: 'Failed to record review' }, { status: 500 });
  }
}
