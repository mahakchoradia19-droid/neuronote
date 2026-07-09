import { NextResponse } from 'next/server';
import { recordMasteryAttempt } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

export async function POST(request) {
  const limited = rateLimit(request, 'mastery', { limit: 120, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const docId = Number.parseInt(body?.docId, 10);
    const nodeId = typeof body?.nodeId === 'string' ? body.nodeId : '';
    const correct = body?.correct;
    const difficulty = VALID_DIFFICULTIES.has(body?.difficulty) ? body.difficulty : 'medium';

    if (!Number.isInteger(docId) || docId <= 0 || !nodeId || typeof correct !== 'boolean') {
      return NextResponse.json({ error: 'Missing or invalid docId, nodeId, or correct' }, { status: 400 });
    }

    const result = await recordMasteryAttempt(docId, nodeId, correct, difficulty);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Mastery record error:', error);
    return NextResponse.json({ error: 'Failed to record answer' }, { status: 500 });
  }
}
