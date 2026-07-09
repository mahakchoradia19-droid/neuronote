// Mastery scoring — the core of the learning loop.
//
// Each concept's knowledge state is modeled as a Beta-Bernoulli belief:
// `alpha` accumulates evidence of knowing it, `beta` evidence of not.
// The Beta mean (alpha / (alpha + beta)) is our probability the learner
// knows the concept. Correct/incorrect quiz answers are Bernoulli trials
// that update the belief, weighted by question difficulty (a hard question
// answered correctly is stronger evidence than an easy one).
//
// This module is pure (no I/O) so it is fully unit-testable and reusable.

export const PRIOR_ALPHA = 1;
export const PRIOR_BETA = 1;

export const MASTERED_THRESHOLD = 0.8;
export const LEARNING_THRESHOLD = 0.5;

// Evidence weight per question difficulty. Harder questions move the belief
// more; easier ones less.
const DIFFICULTY_WEIGHT = { easy: 0.6, medium: 1, hard: 1.6 };

export function difficultyWeight(difficulty) {
  return DIFFICULTY_WEIGHT[difficulty] ?? DIFFICULTY_WEIGHT.medium;
}

// Beta mean of a raw belief state. Always in (0, 1).
export function betaMean({ alpha = PRIOR_ALPHA, beta = PRIOR_BETA } = {}) {
  return alpha / (alpha + beta);
}

// Effective, display-facing mastery. A concept with zero attempts is treated
// as 0% mastery (unstudied ≠ half-known), even though its Beta prior mean is
// 0.5. Once there's evidence, we use the posterior mean.
export function effectiveMastery(state = {}, attempts = 0) {
  if (!attempts || attempts <= 0) return 0;
  return clamp01(betaMean(state));
}

// Update a belief state with one graded answer. Returns a new state; does not
// mutate the input.
export function updateMastery(state = {}, correct, difficulty = 'medium') {
  const alpha = Number(state.alpha) || PRIOR_ALPHA;
  const beta = Number(state.beta) || PRIOR_BETA;
  const w = difficultyWeight(difficulty);

  return correct
    ? { alpha: alpha + w, beta }
    : { alpha, beta: beta + w };
}

// Bucket a concept for the dashboard / graph colouring.
export function masteryLevel(mastery, attempts = 1) {
  if (!attempts || attempts <= 0) return 'new';
  if (mastery >= MASTERED_THRESHOLD) return 'mastered';
  if (mastery >= LEARNING_THRESHOLD) return 'learning';
  return 'weak';
}

// Importance-weighted exam readiness across all concepts, as an integer 0–100.
// High-importance concepts count more, so mastering the exam-critical topics
// moves the needle further than mastering trivia. Unstudied concepts count as
// 0 mastery and therefore drag readiness down until you study them.
export function examReadiness(concepts = []) {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const c of concepts) {
    const importance = clampImportance(c.importance);
    weightedSum += importance * clamp01(c.mastery ?? 0);
    totalWeight += importance;
  }
  if (totalWeight === 0) return 0;
  return Math.round((weightedSum / totalWeight) * 100);
}

// How urgently a concept should be studied: important + poorly-known first.
// Range ~0 (mastered/unimportant) to ~10 (critical + unknown).
export function studyPriority(concept = {}) {
  const importance = clampImportance(concept.importance);
  const gap = 1 - clamp01(concept.mastery ?? 0);
  return importance * gap;
}

// The top-N concepts most worth studying next: highest priority among those
// not yet mastered.
export function rankWeakSpots(concepts = [], limit = 5) {
  return [...concepts]
    .filter(c => (c.mastery ?? 0) < MASTERED_THRESHOLD)
    .map(c => ({ ...c, priority: studyPriority(c) }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit);
}

// Roll a concept list up into the numbers the dashboard shows.
export function summarizeMastery(concepts = []) {
  const counts = { mastered: 0, learning: 0, weak: 0, new: 0 };
  for (const c of concepts) {
    counts[masteryLevel(c.mastery ?? 0, c.attempts ?? 0)] += 1;
  }
  return {
    total: concepts.length,
    counts,
    readiness: examReadiness(concepts),
    weakSpots: rankWeakSpots(concepts),
  };
}

function clamp01(x) {
  const n = Number(x);
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function clampImportance(x) {
  const n = Number(x);
  if (Number.isNaN(n)) return 1;
  return Math.min(10, Math.max(1, n));
}
