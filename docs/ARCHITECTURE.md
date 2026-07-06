# Architecture

This document describes how ScholarNode is put together: the request
lifecycles, the data model, and the reasoning behind the module boundaries.

## Overview

ScholarNode is a single Next.js (App Router) application. The browser renders
the UI and 3D graph; server-side route handlers under `src/app/api/` handle PDF
processing, AI calls, retrieval, and persistence. State lives in a local SQLite
database. Google Gemini provides both generation and embeddings.

## Module boundaries

The codebase deliberately separates **pure logic** from **I/O**:

| Module | Responsibility | Depends on |
| --- | --- | --- |
| `lib/graph.js` | Parse + sanitize model JSON into a safe graph | nothing (pure) |
| `lib/similarity.js` | Cosine similarity between vectors | nothing (pure) |
| `lib/spaced-repetition.js` | SM-2 scheduling (`SM2.grade`) + queue/stat queries | pure core; DB only for the query helpers |
| `lib/ai/processor.js` | All Gemini I/O: graph generation, embeddings, chat, retry/backoff | Gemini SDK, `lib/graph.js` |
| `lib/db.js` | SQLite schema, migrations, CRUD, similarity search | `sqlite`, `lib/similarity.js` |
| `lib/rate-limit.js` | Per-client in-memory rate limiting | Next.js `NextResponse` |

The pure modules have no database or network dependencies, which is why they're
the ones under unit test — their behavior is fully determined by inputs.

## Request lifecycles

### 1. Upload — `POST /api/upload`

```
multipart form (file, optional prompt, optional images[])
  │
  ├─ rate-limit check (5/min per client)
  ├─ validate PDF: size ≤ 25 MB, MIME/extension, %PDF magic bytes
  ├─ extract text via pdf2json
  ├─ validate reference images: ≤5, ≤8 MB each, allow-listed type, magic bytes
  │
  ├─ processTextToGraph(text, { customInstructions, images })
  │     ├─ Gemini graph generation (retry w/ backoff on 429/5xx)
  │     │     └─ parseModelJson → sanitizeGraph   (lib/graph.js)
  │     └─ embed sampled chunks (≤150) in paced batches — best-effort
  │
  ├─ saveDocumentGraph()   → documents + graphs rows (one transaction)
  ├─ saveDocumentChunks()  → chunks rows (one transaction)
  └─ insert flashcards     → one per node that has a flashcard
        │
        ▼
  { success, docId, warning? }   // warning set if embeddings were partial
```

### 2. Chat — `POST /api/chat`

```
{ docId, query }
  ├─ rate-limit check (20/min per client)
  ├─ validate: docId is a positive int, query non-empty ≤ 2000 chars
  ├─ getQueryEmbedding(query)                     (Gemini, retried)
  ├─ searchDocumentChunks(docId, embedding, 4)    (cosine similarity in JS)
  └─ chatWithTextbook(query, topChunks)           (Gemini, retried)
        │
        ▼
  { reply }        // 429 with a friendly message if quota is exhausted
```

### 3. Review — `GET /api/review/queue`, `POST /api/review/grade`

```
GET  queue?docId=…  → cards where next_due ≤ now, ordered by urgency + stats
POST grade { flashcardId, quality 0–5 }
       └─ SM2.grade(card, quality)   → new ease / interval / repetitions / next_due
       └─ persist + increment review_count
```

## Data model (SQLite)

```
documents        graphs                 chunks                  flashcards
──────────       ──────                 ──────                  ──────────
id  PK           id  PK                 id  PK                  id  PK
filename         doc_id  FK→documents   doc_id  FK→documents    doc_id  FK→documents
created_at       nodes_json             text                    node_id
                 links_json             embedding_json          flashcard
                                                                ease / interval /
                                                                repetitions /
                                                                next_due / review_count /
                                                                last_review / suspended
```

- Foreign keys cascade on delete, so removing a document cleans up its graph,
  chunks, and flashcards.
- Indexes: `chunks(doc_id)`, `graphs(doc_id)`, `flashcards(doc_id, next_due)`,
  `flashcards(last_review)`.
- WAL journal mode is enabled for better concurrent read/write behavior.
- Embeddings are stored as JSON arrays and scored in application code. This is
  simple and fine for a single document's chunks; at larger scale, move to a
  vector index (sqlite-vec, or Postgres + pgvector).

## Resilience on free-tier keys

Large books and free-tier quotas are the main failure mode, addressed by:

- **Model defaults** tuned to the free tier (`gemini-2.5-flash`).
- **Chunk sampling** to ≤150 evenly-spaced chunks so coverage spans the whole
  document without exhausting the embedding quota.
- **Batch pacing** (25 per batch, short pauses) to stay under requests-per-minute.
- **Retry with backoff** that honors the API's suggested `retryDelay`.
- **Best-effort embeddings**: the graph persists even if indexing stops early;
  the response carries a `warning` and the UI surfaces it.

## Extension points

- **Auth / multi-tenancy:** add a `users` table and a `user_id` FK on
  `documents`; scope every query by the authenticated user.
- **Scalable retrieval:** replace the JSON-array + in-JS cosine search in
  `db.js` with a vector index behind the same `searchDocumentChunks` signature.
- **Different storage:** `db.js` is the only module that talks to SQLite; its
  exported functions are the seam to swap in another database.
