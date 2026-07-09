import { NextResponse } from 'next/server';
import { getDocumentGraph, getMasteryRows } from '@/lib/db';
import { generateQuiz, AIProcessingError } from '@/lib/ai/processor';
import { effectiveMastery, MASTERED_THRESHOLD, LEARNING_THRESHOLD } from '@/lib/mastery';
import { rateLimit } from '@/lib/rate-limit';

// Pick a question difficulty tier from the learner's current mastery so weak
// concepts get gentler questions and strong ones get harder, applied ones.
function difficultyForMastery(mastery) {
  if (mastery >= MASTERED_THRESHOLD) return 'hard';
  if (mastery >= LEARNING_THRESHOLD) return 'medium';
  return 'easy';
}

export async function POST(request) {
  const limited = rateLimit(request, 'quiz', { limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const docId = Number.parseInt(body?.docId, 10);
    const nodeId = typeof body?.nodeId === 'string' ? body.nodeId : '';

    if (!Number.isInteger(docId) || docId <= 0 || !nodeId) {
      return NextResponse.json({ error: 'Missing or invalid docId or nodeId' }, { status: 400 });
    }

    const graph = await getDocumentGraph(docId);
    const concept = graph?.nodes?.find(n => n.id === nodeId);
    if (!concept) {
      return NextResponse.json({ error: 'Concept not found' }, { status: 404 });
    }

    const rows = await getMasteryRows(docId);
    const row = rows[nodeId];
    const mastery = row ? effectiveMastery({ alpha: row.alpha, beta: row.beta }, row.attempts) : 0;
    const difficulty = difficultyForMastery(mastery);

    const questions = await generateQuiz(concept, { count: 4, difficulty });

    return NextResponse.json({ questions, difficulty });
  } catch (error) {
    console.error('Quiz generate error:', error);
    if (error instanceof AIProcessingError) {
      const status = error.code === 'RATE_LIMIT' ? 429 : 502;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: 'Failed to generate a quiz. Please try again.' }, { status: 500 });
  }
}
