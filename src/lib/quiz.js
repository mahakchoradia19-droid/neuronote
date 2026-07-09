// Pure sanitizer for AI-generated quizzes. Like graph.js, this guards the
// boundary between untrusted model output and the rest of the app: it never
// throws on malformed questions, it drops them.

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const MAX_QUESTIONS = 8;

// Accepts either a bare array or an object with a `questions` array. Returns a
// clean array of { question, options[4], correctIndex, explanation, difficulty }.
export function sanitizeQuiz(raw, { max = MAX_QUESTIONS } = {}) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.questions) ? raw.questions : [];

  const clean = [];
  for (const q of list) {
    if (!q || typeof q.question !== 'string' || !q.question.trim()) continue;
    if (!Array.isArray(q.options)) continue;

    const options = q.options
      .filter(o => typeof o === 'string' && o.trim())
      .map(o => o.trim().slice(0, 400));
    if (options.length !== 4) continue;

    const correctIndex = Number(q.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) continue;

    const difficulty = VALID_DIFFICULTIES.has(q.difficulty) ? q.difficulty : 'medium';

    clean.push({
      question: q.question.trim().slice(0, 600),
      options,
      correctIndex,
      explanation: String(q.explanation ?? '').slice(0, 800),
      difficulty,
    });

    if (clean.length >= max) break;
  }

  return clean;
}
