// SM-2 Algorithm (Supermemo-2) — gold standard for spaced repetition
// See: https://www.supermemo.com/en/archives1990-2015/english/ol/2to3stages.htm
// Quality: 0-5 (0=blackout, 3=hard, 5=perfect)

export const SM2 = {
  // Returns next review date and updated interval
  calculateNextReview(card) {
    const { ease = 2.5, interval = 0, repetitions = 0 } = card;

    return {
      ease,
      interval,
      repetitions,
      dueDate: new Date(Date.now() + interval * 24 * 60 * 60 * 1000),
    };
  },

  // Call after user rates a flashcard (quality 0-5)
  grade(card, quality) {
    if (quality < 0 || quality > 5) throw new Error('Quality must be 0-5');

    let { ease = 2.5, interval = 0, repetitions = 0 } = card;

    if (quality < 3) {
      // Failed — restart
      repetitions = 0;
      interval = 1;
    } else if (repetitions === 0) {
      // First successful review
      interval = 1;
      repetitions = 1;
    } else if (repetitions === 1) {
      // Second review — 3 days
      interval = 3;
      repetitions = 2;
    } else {
      // Subsequent reviews — use formula
      interval = Math.round(interval * ease);
      repetitions += 1;
    }

    // Adjust the ease factor (EF) using the canonical SM-2 formula: easy
    // answers raise EF (longer intervals), hard answers lower it (shorter
    // intervals), floored at 1.3 so a card never gets stuck at zero spacing.
    const q = 5 - quality;
    ease = Math.max(1.3, ease + (0.1 - q * (0.08 + q * 0.02)));

    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + interval);

    return {
      ease: Math.round(ease * 100) / 100,
      interval,
      repetitions,
      nextDue: nextDue.toISOString(),
      lastReview: new Date().toISOString(),
      quality,
    };
  },
};

// Query today's review queue (most urgent first)
export async function getTodayQueue(db, docId) {
  const now = new Date().toISOString();
  const cards = await db.all(
    `
    SELECT fc.id, fc.flashcard, fc.node_id, fc.quality, fc.interval, fc.ease, fc.next_due
    FROM flashcards fc
    WHERE fc.doc_id = ? AND fc.next_due <= ? AND fc.suspended = 0
    ORDER BY fc.next_due ASC, fc.interval ASC
    `,
    [docId, now]
  );
  return cards;
}

// Log a review
export async function recordReview(db, flashcardId, quality) {
  const card = await db.get('SELECT * FROM flashcards WHERE id = ?', [flashcardId]);
  if (!card) throw new Error('Card not found');

  const updated = SM2.grade(card, quality);
  await db.run(
    `UPDATE flashcards
     SET quality = ?, ease = ?, interval = ?, repetitions = ?, next_due = ?, last_review = ?, review_count = review_count + 1
     WHERE id = ?`,
    [updated.quality, updated.ease, updated.interval, updated.repetitions, updated.nextDue, updated.lastReview, flashcardId]
  );

  return updated;
}

// Get stats for dashboard
export async function getStudyStats(db, docId) {
  const due = await db.get(
    'SELECT COUNT(*) as count FROM flashcards WHERE doc_id = ? AND next_due <= datetime("now") AND suspended = 0',
    [docId]
  );

  const totalCards = await db.get(
    'SELECT COUNT(*) as count FROM flashcards WHERE doc_id = ? AND suspended = 0',
    [docId]
  );

  const avgEase = await db.get(
    'SELECT AVG(ease) as ease FROM flashcards WHERE doc_id = ? AND review_count > 0',
    [docId]
  );

  const thisWeek = await db.get(
    `SELECT COUNT(*) as count FROM flashcards
     WHERE doc_id = ? AND last_review >= datetime("now", "-7 days")`,
    [docId]
  );

  return {
    cardsReviewToday: due?.count || 0,
    totalCards: totalCards?.count || 0,
    averageEase: Math.round(avgEase?.ease * 100 || 0) / 100,
    reviewsThisWeek: thisWeek?.count || 0,
    estimatedNextReview: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // rough guess
  };
}
