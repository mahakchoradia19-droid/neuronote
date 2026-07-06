# ScholarNode

Turn any PDF textbook into an **interactive 3D knowledge graph** — with AI-generated summaries, flashcards, MCQs, and a RAG-powered tutor you can chat with about the material.

Built with Next.js (App Router), React 19, Three.js / react-force-graph-3d, Google Gemini, and SQLite.

## How it works

1. **Upload** a PDF textbook. The server extracts its text with `pdf-parse`.
2. **Gemini** converts the text into a knowledge graph: concepts (nodes) with summaries, formulas, exam-importance scores, flashcards, and MCQs, plus the relationships (links) between them.
3. The text is also **chunked and embedded** (`gemini-embedding-001`) and stored in SQLite for retrieval.
4. Explore the graph in **3D** — click a node to see its summary and practice material, or ask the **AI tutor** anything; answers are grounded in your document via cosine-similarity retrieval (RAG).

## Getting started

```bash
npm install
cp .env.example .env   # then add your GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), upload a PDF, and click "Generate 3D Mind Map".

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Google AI Studio API key ([get one here](https://aistudio.google.com/apikey)) |
| `GEMINI_GRAPH_MODEL` | No | Model for graph generation (default `gemini-2.5-pro`) |
| `GEMINI_CHAT_MODEL` | No | Model for tutor chat (default `gemini-2.5-flash`) |
| `GEMINI_EMBEDDING_MODEL` | No | Embedding model (default `gemini-embedding-001`) |
| `DATABASE_PATH` | No | SQLite file path (default `./scholar.sqlite`) |

## Project structure

```
src/
├── app/
│   ├── page.js                  # Main UI: upload form, saved graphs, 3D canvas
│   └── api/
│       ├── upload/route.js      # PDF → text → graph + embeddings → SQLite
│       ├── chat/route.js        # RAG chat endpoint
│       ├── graphs/route.js      # List saved documents
│       └── graphs/[id]/route.js # Fetch a saved graph
├── components/
│   ├── GraphViewer.jsx          # 3D force-directed graph (Three.js)
│   ├── SidePanel.jsx            # Node details, flashcards, MCQs, tutor chat
│   └── Paywall.jsx              # Demo subscription gate (no real payments)
└── lib/
    ├── db.js                    # SQLite access + cosine-similarity search
    ├── rate-limit.js            # Best-effort in-memory rate limiter
    └── ai/processor.js          # Gemini graph generation, embeddings, chat
```

## Security notes

- Uploads are validated (PDF magic bytes, MIME/extension, 25 MB cap) and filenames sanitized.
- All SQL uses parameterized queries; API inputs are validated and errors are returned as generic messages (details stay in server logs).
- Upload and chat endpoints are rate limited per client (in-memory — swap in Redis/Upstash for multi-instance deployments).
- There is **no authentication yet**: all uploaded documents are visible to anyone with access to the instance. Don't deploy publicly with sensitive documents until auth is added.
- The paywall is a UI demo only — it performs no real payment and gates nothing server-side.

## Roadmap ideas

- User accounts + per-user document ownership
- Streaming chat responses
- sqlite-vec / pgvector for scalable similarity search
- Spaced-repetition scheduling for flashcards
- Export to Anki
