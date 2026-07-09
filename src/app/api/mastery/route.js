import { NextResponse } from 'next/server';
import { getDocumentGraph, getMasteryRows } from '@/lib/db';
import { effectiveMastery, masteryLevel, summarizeMastery } from '@/lib/mastery';

// Returns everything the mastery dashboard and the 3D "mastery map" need:
// per-node mastery + level, and rolled-up stats (exam readiness, level counts,
// weak spots) for the whole document.
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const docId = Number.parseInt(searchParams.get('docId'), 10);
    if (!Number.isInteger(docId) || docId <= 0) {
      return NextResponse.json({ error: 'Invalid docId' }, { status: 400 });
    }

    const graph = await getDocumentGraph(docId);
    if (!graph) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    const rows = await getMasteryRows(docId);
    const concepts = graph.nodes.map(n => {
      const r = rows[n.id];
      const attempts = r?.attempts || 0;
      const mastery = r ? effectiveMastery({ alpha: r.alpha, beta: r.beta }, attempts) : 0;
      return { id: n.id, label: n.label, importance: n.importance, mastery, attempts };
    });

    const masteryByNode = {};
    for (const c of concepts) {
      masteryByNode[c.id] = { mastery: c.mastery, level: masteryLevel(c.mastery, c.attempts) };
    }

    return NextResponse.json({ masteryByNode, summary: summarizeMastery(concepts) });
  } catch (error) {
    console.error('Mastery fetch error:', error);
    return NextResponse.json({ error: 'Failed to load mastery' }, { status: 500 });
  }
}
