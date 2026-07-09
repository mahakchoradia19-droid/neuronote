# ScholarNode

Turn any PDF textbook into an **interactive 3D knowledge graph that tracks how close you are to exam-ready** — with AI-generated summaries, adaptive quizzing, spaced-repetition review, a per-concept mastery engine, and a RAG-powered tutor you can chat with about the material.

Upload a PDF (optionally alongside a photo of your syllabus and a custom prompt), and ScholarNode extracts the text, asks Gemini to distill it into interconnected concepts, renders them as a force-directed 3D graph, and indexes the full document so you can ask grounded questions about it. As you practice, the graph recolours into a personal **mastery map** and a dashboard shows your live exam-readiness and what to study next.

Built with Next.js (App Router), React 19, Three.js, Google Gemini, and SQLite.

---

## Features

### The Mastery Engine (the learning loop)
- **Per-concept mastery.** Every concept has a mastery score derived from your quiz performance using a Bayesian (Beta-Bernoulli) belief model — evidence-weighted by question difficulty.
- **Adaptive quizzing.** Generate quizzes per concept whose difficulty scales with your current mastery (weak → recall; strong → application & misconceptions). Every answer updates your mastery in real time.
- **Mastery map.** Toggle the 3D graph from "Importance" to "My Mastery" and watch concepts recolour red → green as you learn; unstudied concepts dim so your eye goes to what's in progress.
- **Exam-readiness dashboard.** An importance-weighted readiness %, a mastered/learning/needs-work/not-started breakdown, and a ranked list of the highest-leverage concepts to study next — one click drops you into a quiz for the weakest one.

### Content & study tools
- **PDF → 3D knowledge graph.** Concepts become nodes (sized by exam importance); relationships become links you can fly through.
- **Multimodal, steerable generation.** Attach reference photos (syllabus, extra pages, handwritten notes) and free-text instructions like *"focus on chapters 3–5"* — Gemini factors them into what it emphasises.
- **Auto study material.** Every concept comes with an engaging summary, key formulas, an active-recall flashcard, and an exam-style MCQ.
- **Spaced-repetition review.** Flashcards are scheduled with the SM-2 algorithm (the one behind Anki); a daily review queue surfaces cards exactly when you're about to forget them.
- **RAG-powered tutor.** Ask anything about the document; answers are grounded in the most relevant passages via embedding + cosine-similarity retrieval.
- **Free-tier resilient.** Retries with backoff, request pacing, chunk sampling, and graceful partial-indexing so large books work on a free Gemini key instead of hard-failing.

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) | Co-locate the UI and API route handlers in one deployable app |
| UI | React 19 + Framer Motion | Declarative components with polished animation |
| 3D | Three.js via `react-force-graph-3d` | Battle-tested force-directed graph rendering in WebGL |
| AI | Google Gemini (`@google/generative-ai`) | Multimodal generation + embeddings from one provider |
| Storage | SQLite (`sqlite` / `sqlite3`) | Zero-config local persistence; trivial to swap for Postgres |
| PDF | `pdf2json` | Pure-JS text extraction, no native/binary dependency |
| Tests | Vitest | Fast unit tests for the pure-logic core |

---

## Getting started

**Prerequisites:** Node.js ≥ 18.18 (see `.nvmrc`) and a free [Google AI Studio API key](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local     # then paste your GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), upload a PDF, and click **Generate 3D Mind Map**.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core-web-vitals config) |
| `npm test` | Run the Vitest unit suite |
| `npm run test:watch` | Watch-mode tests |

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google AI Studio API key |
| `GEMINI_GRAPH_MODEL` | No | `gemini-2.5-flash` | Graph generation model (use `gemini-2.5-pro` on a paid key for richer graphs) |
| `GEMINI_CHAT_MODEL` | No | `gemini-2.5-flash` | Tutor chat model |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` | Embedding model for RAG |
| `DATABASE_PATH` | No | `./scholar.sqlite` | SQLite file location |

---

## Architecture

```
                 ┌────────────────────────── Browser (React / Three.js) ──────────────────────────┐
                 │  page.js: upload form + saved graphs   GraphViewer: 3D graph   SidePanel: tutor  │
                 └───────────────┬─────────────────────────────────┬──────────────────────────────┘
                                 │ multipart upload                 │ chat / review
                                 ▼                                  ▼
        ┌─────────────────────────────────┐        ┌──────────────────────────────────────┐
        │  POST /api/upload               │        │  POST /api/chat                       │
        │  1. extract PDF text (pdf2json) │        │  1. embed the question                │
        │  2. Gemini → knowledge graph    │        │  2. cosine-similarity search chunks   │
        │  3. embed chunks for RAG        │        │  3. Gemini answers from top passages  │
        │  4. persist graph + flashcards  │        └──────────────────────────────────────┘
        └────────────────┬────────────────┘
                         ▼
                 ┌────────────────┐    GET  /api/graphs, /api/graphs/[id]
                 │  SQLite        │    POST /api/review/grade, GET /api/review/queue
                 │  documents     │    POST /api/quiz/generate  (adaptive quiz)
                 │  graphs        │    POST /api/mastery/record (Bayesian update)
                 │  chunks        │    GET  /api/mastery        (dashboard + map)
                 │  flashcards    │
                 │  concept_mastery│
                 └────────────────┘
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full request lifecycle and data model.

### Project structure

```
src/
├── app/
│   ├── page.js                  # Upload form, saved graphs, 3D canvas orchestration
│   ├── layout.js / globals.css  # Root layout + design tokens
│   └── api/
│       ├── upload/route.js       # PDF + images + prompt → graph + embeddings → SQLite
│       ├── chat/route.js         # RAG chat endpoint
│       ├── graphs/…              # List / fetch saved graphs
│       ├── review/               # Spaced-repetition queue + grading
│       ├── quiz/generate/route.js  # Adaptive quiz for a concept
│       └── mastery/              # Record answers + dashboard/mastery-map data
├── components/
│   ├── GraphViewer.jsx          # 3D graph; recolours by importance OR mastery
│   ├── SidePanel.jsx            # Node details, flashcards, quiz, tutor chat
│   ├── QuizPanel.jsx            # Adaptive quiz flow that updates mastery
│   ├── MasteryDashboard.jsx     # Exam-readiness %, breakdown, weak spots
│   └── ReviewMode.jsx           # Flip-card spaced-repetition session
└── lib/
    ├── ai/processor.js          # Gemini I/O: graph gen, embeddings, chat, quiz, retries
    ├── graph.js                 # Pure: parse + sanitize graph output   (unit-tested)
    ├── quiz.js                  # Pure: sanitize AI quiz output         (unit-tested)
    ├── mastery.js               # Pure: Bayesian mastery + readiness     (unit-tested)
    ├── mastery-colors.js        # Pure: shared mastery colour vocabulary
    ├── similarity.js            # Pure: cosine similarity                (unit-tested)
    ├── spaced-repetition.js     # SM-2 scheduling                        (unit-tested)
    ├── db.js                    # SQLite schema + queries
    └── rate-limit.js            # Per-client in-memory rate limiter
```

---

## Testing

The pure-logic core — graph/quiz sanitization, cosine similarity, SM-2 scheduling, and the Bayesian mastery engine — is separated from I/O and covered by fast unit tests:

```bash
npm test
```

```
✓ src/lib/similarity.test.js        (7 tests)
✓ src/lib/spaced-repetition.test.js (8 tests)
✓ src/lib/graph.test.js             (13 tests)
✓ src/lib/quiz.test.js              (10 tests)
✓ src/lib/mastery.test.js           (18 tests)
—— 56 tests
```

---

## Design decisions & trade-offs

- **Separation of pure logic from I/O.** Graph sanitization, similarity, and scheduling live in dependency-free modules so they're unit-testable without a database or network — and reusable if the storage/AI layers change.
- **Defensive AI boundaries.** Model output is never trusted: JSON is fence-stripped and recovered, every field is type-checked, clamped, and length-capped, node ids are deduped, and dangling links are dropped before anything reaches the DB or renderer.
- **Free-tier first.** Defaults, chunk sampling, batch pacing, and retry/backoff are tuned so a large textbook works on a free Gemini key. Embedding is best-effort: if quota runs out mid-index, the graph still saves and the user is told chat coverage is partial.
- **SQLite over a hosted DB.** Keeps the project zero-config to clone and run; the `db.js` boundary is thin enough to swap for Postgres + pgvector when scale demands it.

---

## Security notes

- Uploads are validated (PDF magic bytes, MIME/extension, 25 MB cap); reference images are allow-listed by type and magic-byte-verified. Filenames are sanitized.
- All SQL uses parameterized queries. API inputs are validated; errors return generic messages while details stay in server logs.
- Upload/chat/review endpoints are rate-limited per client (in-memory — swap for Redis/Upstash across multiple instances).
- **No authentication yet:** every uploaded document is visible to anyone with access to the instance. Add auth before deploying publicly with sensitive material.

---

## Known limitations & roadmap

- **Graph scope.** The graph is built from the first ~80k characters (~40–50 pages) of a document to fit one free-tier request; RAG/chat covers the whole book via sampled embeddings.
- **Single-user.** No accounts or per-user ownership yet.
- **Next:** user auth · streaming chat responses · sqlite-vec / pgvector for scalable retrieval · Anki export · a guided multi-concept study session that walks the whole weak-spot queue · mastery decay over time.

---

## License

[MIT](LICENSE)
