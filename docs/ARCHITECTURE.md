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
| `lib/quiz.js` | Sanitize AI-generated quiz questions | nothing (pure) |
| `lib/mastery.js` | Bayesian mastery, exam readiness, study priority | nothing (pure) |
| `lib/mastery-colors.js` | Shared mastery colour vocabulary (chips + 3D nodes) | nothing (pure) |
| `lib/similarity.js` | Cosine similarity between vectors | nothing (pure) |
| `lib/spaced-repetition.js` | SM-2 scheduling (`SM2.grade`) + queue/stat queries | pure core; DB only for the query helpers |
| `lib/ai/processor.js` | All Gemini I/O: graph gen, embeddings, chat, quiz, retry/backoff | Gemini SDK, `lib/graph.js`, `lib/quiz.js` |
| `lib/db.js` | SQLite schema, migrations, CRUD, similarity + mastery persistence | `sqlite`, `lib/similarity.js`, `lib/mastery.js` |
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

### 4. Mastery Engine — quiz + mastery

The learning loop that turns the viewer into a system that knows how close you
are to exam-ready.

```
POST /api/quiz/generate { docId, nodeId }
   ├─ look up the concept in the stored graph
   ├─ read its current mastery → choose a difficulty tier
   │     mastery < 0.5 → easy · < 0.8 → medium · ≥ 0.8 → hard
   └─ generateQuiz(concept, {difficulty})     (Gemini JSON, retried)
         └─ parseModelJson → sanitizeQuiz     (lib/quiz.js)
   → { questions[], difficulty }

POST /api/mastery/record { docId, nodeId, correct, difficulty }
   └─ recordMasteryAttempt()
         └─ updateMastery(prev, correct, difficulty)   (lib/mastery.js, Beta-Bernoulli)
         └─ upsert concept_mastery (alpha, beta, attempts, correct_count)
   → { mastery, attempts }

GET /api/mastery?docId=…
   ├─ join graph nodes (importance) with concept_mastery rows
   ├─ effectiveMastery() per concept (0 until first attempt)
   └─ summarizeMastery()  → readiness %, level counts, ranked weak spots
   → { masteryByNode, summary }   // powers both the dashboard and the 3D mastery map
```

**The belief model.** Each concept holds a Beta-Bernoulli belief `(alpha, beta)`.
A correct answer adds evidence to `alpha`, a wrong one to `beta`, weighted by the
question's difficulty (a hard question answered right is stronger evidence). The
posterior mean `alpha / (alpha + beta)` is the mastery probability; a concept
with no attempts is displayed as 0% (unstudied ≠ half-known). Exam readiness is
the importance-weighted average mastery, so mastering exam-critical concepts
moves the needle more than trivia.

## Data model (SQLite)

```
documents      graphs              chunks           flashcards          concept_mastery
──────────     ──────              ──────           ──────────          ───────────────
id  PK         id  PK              id  PK           id  PK              id  PK
filename       doc_id  FK          doc_id  FK       doc_id  FK          doc_id  FK
created_at     nodes_json          text             node_id             node_id
               links_json          embedding_json   flashcard           alpha / beta
                                                     ease / interval /   attempts /
                                                     repetitions /       correct_count /
                                                     next_due / …        last_practiced
```

(All `doc_id` columns are `FK → documents(id)` with `ON DELETE CASCADE`.)

- Foreign keys cascade on delete, so removing a document cleans up its graph,
  chunks, flashcards, and mastery rows.
- Indexes: `chunks(doc_id)`, `graphs(doc_id)`, `flashcards(doc_id, next_due)`,
  `flashcards(last_review)`, `concept_mastery(doc_id)`.
- `concept_mastery` is unique on `(doc_id, node_id)` — one belief state per
  concept, upserted on each graded answer.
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
