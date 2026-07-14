# NeuroNote

Turn any PDF textbook into an **interactive 3D knowledge graph that tracks how close you are to exam-ready** — with AI-generated summaries, adaptive quizzing, spaced-repetition review, a per-concept mastery engine, and a RAG-powered tutor you can chat with about the material.

Upload a PDF (optionally alongside a photo of your syllabus and a custom prompt), and NeuroNote extracts the text, asks Gemini to distill it into interconnected concepts, renders them as a force-directed 3D graph, and indexes the full document so you can ask grounded questions about it. As you practice, the graph recolours into a personal **mastery map** and a dashboard shows your live exam-readiness and what to study next.

Built with Next.js (App Router), React 19, Three.js, Google Gemini, and SQLite.

---

## The Vision

Most study tools assume you just want to read text or flip flashcards. We built NeuroNote because learning isn't linear—it's a web of concepts. When you can see the 3D map of a subject, identify the exact nodes where your understanding is weak, and attack them with active recall, you learn exponentially faster.

## Core Features

- **The Mastery Engine:** Every concept has a mastery score derived from your quiz performance using a Bayesian belief model.
- **Adaptive Quizzing:** Generate quizzes per concept whose difficulty scales with your current mastery.
- **Mastery Map:** Toggle the 3D graph from "Importance" to "My Mastery" and watch concepts turn from red to green as you learn.
- **PDF to 3D Map:** We turn flat textbook pages into a living, interconnected 3D web using Gemini 1.5 Flash.
- **RAG-Powered Tutor:** Don't just read the book; talk to it. The embedded AI tutor uses semantic vector search to ground its answers exclusively in the text you uploaded.
- **Syllabus Steering:** Upload a photo of your syllabus, and the AI will automatically weigh the graph's importance scores toward what you're actually being tested on.

## Tech Stack

| Layer | Technology | Why we chose it |
| --- | --- | --- |
| **Framework** | Next.js 16 (App Router) | We wanted a single deployable unit for both our React UI and our RAG/AI backend routes. |
| **UI** | React 19 + Framer Motion | Fluid, spring-based animations that make the dashboard feel like a luxury SaaS product. |
| **3D Rendering** | Three.js (`react-force-graph-3d`) | WebGL-accelerated force-directed graphs handle hundreds of interconnected nodes smoothly. |
| **AI Backend** | Google Gemini | Generous rate limits, multimodal vision (for syllabus parsing), and fast text embeddings natively from one provider. |
| **Database** | SQLite | Zero-config persistence that handles our vectors and flashcards locally. Trivial to migrate to Postgres later. |

## Quick Start

**Requirements:** Node.js ≥ 18.18 and a free [Google AI Studio API key](https://aistudio.google.com/apikey).

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Set up your environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and add your `GEMINI_API_KEY`.

3. Boot up the development server:
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000). Upload a PDF, generate your first graph, and start exploring!

---

## Architecture Breakdown

NeuroNote runs entirely on a Next.js full-stack architecture.

1. **Upload & Processing (`/api/upload`)**: We parse the PDF locally using `pdf2json` to bypass Vercel/Next.js worker issues. The text is chunked and sent to Gemini to extract a JSON knowledge graph.
2. **Vector Embeddings**: As the graph generates, we simultaneously embed every chunk of text using `text-embedding-004` and save the vectors to SQLite.
3. **Retrieval-Augmented Generation (`/api/chat`)**: When you ask a question in the Side Panel, we embed your query, run a cosine similarity search against SQLite, and pass the top chunks to Gemini to formulate an answer.

For a deeper dive into the Bayesian mastery algorithm and database schemas, check out [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Local Development Scripts

- `npm run dev`: Start the dev server
- `npm run build`: Production build (recommended if you encounter Turbopack PDF worker issues)
- `npm start`: Serve the production build
- `npm test`: Run the Vitest unit suite for our pure-logic math/similarity core

## License

[MIT](LICENSE)
