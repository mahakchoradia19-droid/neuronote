import { NextResponse } from 'next/server';
import { processTextToGraph, prepareReferenceImages, AIProcessingError } from '@/lib/ai/processor';
import { saveDocumentGraph, saveDocumentChunks, openDb } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import PDFParser from 'pdf2json';

export const runtime = 'nodejs';

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_IMAGES = 5;
const MAX_PROMPT_LENGTH = 2000;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

function sanitizeFilename(name) {
  const base = String(name || 'document.pdf').split(/[\\/]/).pop();
  return base.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 200) || 'document.pdf';
}

function extractTextFromPDF(buffer) {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser(null, 1);
    pdfParser.on("pdfParser_dataError", errData => reject(errData.parserError));
    pdfParser.on("pdfParser_dataReady", () => {
      resolve(pdfParser.getRawTextContent());
    });
    pdfParser.parseBuffer(buffer);
  });
}

export async function POST(request) {
  const limited = rateLimit(request, 'upload', { limit: 5, windowMs: 60_000 });
  if (limited) return limited;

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

    const buffer = Buffer.from(await file.arrayBuffer());

    const magic = String.fromCharCode(...buffer.slice(0, 4));
    if (magic !== '%PDF') {
      return NextResponse.json({ error: 'File is not a valid PDF' }, { status: 415 });
    }

    const rawText = await extractTextFromPDF(buffer);

    if (!rawText || rawText.trim().length === 0) {
      return NextResponse.json(
        { error: 'Could not extract text from the PDF (it may be scanned images only)' },
        { status: 422 }
      );
    }

    // Optional custom instructions from the student (e.g. "focus on chapter 3",
    // "make flashcards harder", "align with my syllabus")
    const rawPrompt = formData.get('prompt');
    const customInstructions = typeof rawPrompt === 'string' ? rawPrompt.slice(0, MAX_PROMPT_LENGTH) : '';

    // Optional reference images (syllabus photo, extra textbook pages, notes, etc.)
    const imageFiles = formData.getAll('images').filter(f => typeof f?.arrayBuffer === 'function');

    if (imageFiles.length > MAX_IMAGES) {
      return NextResponse.json({ error: `Too many images (max ${MAX_IMAGES})` }, { status: 400 });
    }

    for (const img of imageFiles) {
      if (img.size > MAX_IMAGE_SIZE) {
        return NextResponse.json({ error: 'Each reference image must be under 8 MB' }, { status: 413 });
      }
      if (!ALLOWED_IMAGE_TYPES.has(img.type)) {
        return NextResponse.json(
          { error: 'Reference images must be JPEG, PNG, WEBP, or HEIC' },
          { status: 415 }
        );
      }
    }

    let referenceImageParts = [];
    if (imageFiles.length > 0) {
      const rawImages = await Promise.all(
        imageFiles.map(async img => ({
          mimeType: img.type,
          bytes: new Uint8Array(await img.arrayBuffer()),
        }))
      );
      try {
        referenceImageParts = prepareReferenceImages(rawImages);
      } catch (err) {
        return NextResponse.json({ error: err.message }, { status: 415 });
      }
    }

    const { graphData, chunks, embeddingsPartial } = await processTextToGraph(rawText, {
      customInstructions,
      images: referenceImageParts,
    });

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

    return NextResponse.json({
      success: true,
      docId,
      ...(embeddingsPartial && {
        warning:
          'The graph was created, but the free API quota ran out partway through indexing the book for chat. Chat will cover only part of the document — re-upload later for full coverage.',
      }),
    });
  } catch (error) {
    console.error('Upload route error:', error);
    if (error instanceof AIProcessingError && error.code === 'RATE_LIMIT') {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: 'Failed to process the document. Please try again.' },
      { status: 500 }
    );
  }
}
