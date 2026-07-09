import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import { cosineSimilarity } from './similarity';
import { updateMastery, PRIOR_ALPHA, PRIOR_BETA, effectiveMastery } from './mastery';

// Cache on globalThis so Next.js dev-server hot reloads reuse the same
// connection instead of leaking one per reload.
const globalForDb = globalThis;

export async function openDb() {
  if (globalForDb.__scholarDb) return globalForDb.__scholarDb;

  const db = await open({
    filename: process.env.DATABASE_PATH || path.join(process.cwd(), 'scholar.sqlite'),
    driver: sqlite3.Database,
  });

  await db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS graphs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      nodes_json TEXT NOT NULL,
      links_json TEXT NOT NULL,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
    CREATE INDEX IF NOT EXISTS idx_graphs_doc_id ON graphs(doc_id);

    CREATE TABLE IF NOT EXISTS flashcards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      node_id TEXT NOT NULL,
      flashcard TEXT NOT NULL,
      quality INTEGER DEFAULT 0,
      ease REAL DEFAULT 2.5,
      interval INTEGER DEFAULT 0,
      repetitions INTEGER DEFAULT 0,
      next_due DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_review DATETIME,
      review_count INTEGER DEFAULT 0,
      suspended INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE,
      UNIQUE(doc_id, node_id)
    );

    CREATE INDEX IF NOT EXISTS idx_flashcards_doc_due ON flashcards(doc_id, next_due);
    CREATE INDEX IF NOT EXISTS idx_flashcards_review ON flashcards(last_review);

    CREATE TABLE IF NOT EXISTS concept_mastery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      node_id TEXT NOT NULL,
      alpha REAL DEFAULT ${PRIOR_ALPHA},
      beta REAL DEFAULT ${PRIOR_BETA},
      attempts INTEGER DEFAULT 0,
      correct_count INTEGER DEFAULT 0,
      last_practiced DATETIME,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE,
      UNIQUE(doc_id, node_id)
    );

    CREATE INDEX IF NOT EXISTS idx_mastery_doc ON concept_mastery(doc_id);
  `);

  globalForDb.__scholarDb = db;
  return db;
}

export async function saveDocumentChunks(docId, chunks) {
  const db = await openDb();
  await db.exec('BEGIN');
  try {
    const stmt = await db.prepare(
      'INSERT INTO chunks (doc_id, text, embedding_json) VALUES (?, ?, ?)'
    );
    for (const chunk of chunks) {
      await stmt.run([docId, chunk.text, JSON.stringify(chunk.embedding)]);
    }
    await stmt.finalize();
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}

export async function searchDocumentChunks(docId, queryEmbedding, topK = 3) {
  const db = await openDb();
  const allChunks = await db.all(
    'SELECT text, embedding_json FROM chunks WHERE doc_id = ?',
    [docId]
  );

  const scoredChunks = allChunks.map(chunk => ({
    text: chunk.text,
    score: cosineSimilarity(queryEmbedding, JSON.parse(chunk.embedding_json)),
  }));

  scoredChunks.sort((a, b) => b.score - a.score);
  return scoredChunks.slice(0, topK);
}

export async function saveDocumentGraph(filename, nodes, links) {
  const db = await openDb();
  await db.exec('BEGIN');
  try {
    const docResult = await db.run('INSERT INTO documents (filename) VALUES (?)', [filename]);
    const docId = docResult.lastID;
    await db.run(
      'INSERT INTO graphs (doc_id, nodes_json, links_json) VALUES (?, ?, ?)',
      [docId, JSON.stringify(nodes), JSON.stringify(links)]
    );
    await db.exec('COMMIT');
    return docId;
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}

export async function getDocumentGraph(docId) {
  const db = await openDb();
  const graph = await db.get(
    'SELECT nodes_json, links_json FROM graphs WHERE doc_id = ?',
    [docId]
  );

  if (!graph) return null;

  return {
    docId,
    nodes: JSON.parse(graph.nodes_json),
    links: JSON.parse(graph.links_json),
  };
}

export async function getAllDocuments() {
  const db = await openDb();
  return db.all('SELECT id, filename, created_at FROM documents ORDER BY created_at DESC');
}

// --- Mastery ---------------------------------------------------------------

// Record one graded quiz answer for a concept and return its updated mastery.
// The Bayesian update itself lives in the pure `mastery` module; this function
// only persists the new belief state.
export async function recordMasteryAttempt(docId, nodeId, correct, difficulty = 'medium') {
  const db = await openDb();
  const row = await db.get(
    'SELECT alpha, beta, attempts, correct_count FROM concept_mastery WHERE doc_id = ? AND node_id = ?',
    [docId, nodeId]
  );

  const prev = row
    ? { alpha: row.alpha, beta: row.beta }
    : { alpha: PRIOR_ALPHA, beta: PRIOR_BETA };
  const next = updateMastery(prev, correct, difficulty);
  const attempts = (row?.attempts || 0) + 1;
  const correctCount = (row?.correct_count || 0) + (correct ? 1 : 0);

  if (row) {
    await db.run(
      `UPDATE concept_mastery
       SET alpha = ?, beta = ?, attempts = ?, correct_count = ?, last_practiced = datetime('now')
       WHERE doc_id = ? AND node_id = ?`,
      [next.alpha, next.beta, attempts, correctCount, docId, nodeId]
    );
  } else {
    await db.run(
      `INSERT INTO concept_mastery (doc_id, node_id, alpha, beta, attempts, correct_count, last_practiced)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
      [docId, nodeId, next.alpha, next.beta, attempts, correctCount]
    );
  }

  return {
    nodeId,
    attempts,
    correctCount,
    mastery: effectiveMastery(next, attempts),
  };
}

// Raw mastery rows for a document, keyed by node_id.
export async function getMasteryRows(docId) {
  const db = await openDb();
  const rows = await db.all(
    'SELECT node_id, alpha, beta, attempts, correct_count, last_practiced FROM concept_mastery WHERE doc_id = ?',
    [docId]
  );
  const byNode = {};
  for (const r of rows) byNode[r.node_id] = r;
  return byNode;
}
