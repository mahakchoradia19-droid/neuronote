import { NextResponse } from 'next/server';
import { openDb } from '@/lib/db';
import { getTodayQueue, getStudyStats } from '@/lib/spaced-repetition';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const docId = Number.parseInt(searchParams.get('docId'), 10);

    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: 'Invalid docId' }, { status: 400 });
    }

    const db = await openDb();

    // Ensure flashcards exist for this document (created when graph is uploaded)
    const hasFlashcards = await db.get('SELECT COUNT(*) as count FROM flashcards WHERE doc_id = ?', [docId]);
    if (!hasFlashcards?.count) {
      return NextResponse.json({ queue: [], stats: { cardsReviewToday: 0, totalCards: 0 } });
    }

    const queue = await getTodayQueue(db, docId);
    const stats = await getStudyStats(db, docId);

    return NextResponse.json({ queue, stats });
  } catch (error) {
    console.error('Review queue error:', error);
    return NextResponse.json({ error: 'Failed to load review queue' }, { status: 500 });
  }
}
