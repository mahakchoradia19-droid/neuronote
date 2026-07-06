import { NextResponse } from 'next/server';
import { PDFParse } from 'pdf-parse';
import { processTextToGraph } from '@/lib/ai/processor';
import { saveDocumentGraph, saveDocumentChunks, openDb } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const MAX_FILE_SIZE = 25 * 1024 * 1024;

function sanitizeFilename(name) {
  const base = String(name || 'document.pdf').split(/[\\/]/).pop();
  return base.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 200) || 'document.pdf';
}

export async function POST(request) {
  const limited = rateLimit(request, 'upload', { limit: 5, windowMs: 60_000 });
  if (limited) return limited;

  let parser = null;
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File too large (max 25 MB)' }, { status: 413 });
    }

    const isPdf =
      file.type === 'application/pdf' ||
      sanitizeFilename(file.name).toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json({ error: 'Only PDF files are supported' }, { status: 415 });
    }

    const buffer = new Uint8Array(await file.arrayBuffer());

    const magic = String.fromCharCode(...buffer.slice(0, 4));
    if (magic !== '%PDF') {
      return NextResponse.json({ error: 'File is not a valid PDF' }, { status: 415 });
    }

    parser = new PDFParse({ data: buffer });
    const pdfData = await parser.getText();
    const rawText = pdfData.text;

    if (!rawText || rawText.trim().length === 0) {
      return NextResponse.json(
        { error: 'Could not extract text from the PDF (it may be scanned images only)' },
        { status: 422 }
      );
    }

    const { graphData, chunks } = await processTextToGraph(rawText);

    if (!graphData?.nodes?.length || !Array.isArray(graphData.links)) {
      return NextResponse.json(
        { error: 'Failed to generate graph structure from AI' },
        { status: 502 }
      );
    }

    const docId = await saveDocumentGraph(sanitizeFilename(file.name), graphData.nodes, graphData.links);
    await saveDocumentChunks(docId, chunks);

    // Create flashcards from the generated nodes
    const db = await openDb();
    await db.exec('BEGIN');
    try {
      const stmt = await db.prepare(
        `INSERT INTO flashcards (doc_id, node_id, flashcard, next_due)
         VALUES (?, ?, ?, datetime("now"))`
      );
      for (const node of graphData.nodes) {
        if (node.flashcard) {
          await stmt.run([docId, node.id, node.flashcard]);
        }
      }
      await stmt.finalize();
      await db.exec('COMMIT');
    } catch (error) {
      await db.exec('ROLLBACK');
      throw error;
    }

    return NextResponse.json({ success: true, docId });
  } catch (error) {
    console.error('Upload route error:', error);
    return NextResponse.json(
      { error: 'Failed to process the document. Please try again.' },
      { status: 500 }
    );
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }
}
