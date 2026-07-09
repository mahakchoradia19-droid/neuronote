import { describe, it, expect } from 'vitest';
import {
  betaMean,
  effectiveMastery,
  updateMastery,
  masteryLevel,
  examReadiness,
  studyPriority,
  rankWeakSpots,
  summarizeMastery,
  difficultyWeight,
} from './mastery';

describe('betaMean', () => {
  it('is 0.5 for the uniform prior', () => {
    expect(betaMean({ alpha: 1, beta: 1 })).toBe(0.5);
  });
  it('rises with alpha, falls with beta', () => {
    expect(betaMean({ alpha: 4, beta: 1 })).toBeCloseTo(0.8);
    expect(betaMean({ alpha: 1, beta: 4 })).toBeCloseTo(0.2);
  });
});

describe('effectiveMastery', () => {
  it('is 0 for an unstudied concept regardless of prior', () => {
    expect(effectiveMastery({ alpha: 1, beta: 1 }, 0)).toBe(0);
  });
  it('uses the posterior mean once there is evidence', () => {
    expect(effectiveMastery({ alpha: 3, beta: 1 }, 2)).toBeCloseTo(0.75);
  });
});

describe('updateMastery', () => {
  it('adds evidence to alpha on a correct answer', () => {
    const next = updateMastery({ alpha: 1, beta: 1 }, true, 'medium');
    expect(next).toEqual({ alpha: 2, beta: 1 });
  });
  it('adds evidence to beta on a wrong answer', () => {
    const next = updateMastery({ alpha: 1, beta: 1 }, false, 'medium');
    expect(next).toEqual({ alpha: 1, beta: 2 });
  });
  it('weights hard questions more than easy ones', () => {
    const hard = updateMastery({ alpha: 1, beta: 1 }, true, 'hard');
    const easy = updateMastery({ alpha: 1, beta: 1 }, true, 'easy');
    expect(hard.alpha).toBeGreaterThan(easy.alpha);
  });
  it('does not mutate the input state', () => {
    const state = { alpha: 1, beta: 1 };
    updateMastery(state, true, 'medium');
    expect(state).toEqual({ alpha: 1, beta: 1 });
  });
  it('converges toward 1.0 after repeated correct answers', () => {
    let s = { alpha: 1, beta: 1 };
    for (let i = 0; i < 20; i++) s = updateMastery(s, true, 'medium');
    expect(betaMean(s)).toBeGreaterThan(0.9);
  });
});

describe('difficultyWeight', () => {
  it('falls back to medium for unknown difficulty', () => {
    expect(difficultyWeight('bogus')).toBe(difficultyWeight('medium'));
  });
});

describe('masteryLevel', () => {
  it('classifies by threshold and attempts', () => {
    expect(masteryLevel(0.9, 3)).toBe('mastered');
    expect(masteryLevel(0.6, 3)).toBe('learning');
    expect(masteryLevel(0.2, 3)).toBe('weak');
    expect(masteryLevel(0.0, 0)).toBe('new');
  });
});

describe('examReadiness', () => {
  it('is 0 with no concepts', () => {
    expect(examReadiness([])).toBe(0);
  });
  it('weights high-importance concepts more heavily', () => {
    // Mastered the critical topic, ignored a trivial one → high readiness.
    const readyHi = examReadiness([
      { importance: 10, mastery: 1 },
      { importance: 1, mastery: 0 },
    ]);
    // Opposite: mastered only the trivial one → low readiness.
    const readyLo = examReadiness([
      { importance: 10, mastery: 0 },
      { importance: 1, mastery: 1 },
    ]);
    expect(readyHi).toBeGreaterThan(readyLo);
    expect(readyHi).toBe(91); // (10*1 + 1*0) / 11 ≈ 0.909
    expect(readyLo).toBe(9);
  });
  it('returns 100 when everything is fully mastered', () => {
    expect(examReadiness([{ importance: 5, mastery: 1 }, { importance: 8, mastery: 1 }])).toBe(100);
  });
});

describe('studyPriority', () => {
  it('ranks important + unknown highest', () => {
    const critical = studyPriority({ importance: 10, mastery: 0 });
    const known = studyPriority({ importance: 10, mastery: 1 });
    const trivial = studyPriority({ importance: 1, mastery: 0 });
    expect(critical).toBeGreaterThan(known);
    expect(critical).toBeGreaterThan(trivial);
    expect(known).toBe(0);
  });
});

describe('rankWeakSpots', () => {
  const concepts = [
    { id: 'a', importance: 10, mastery: 0.1 }, // critical & weak → top
    { id: 'b', importance: 9, mastery: 0.95 }, // already mastered → excluded
    { id: 'c', importance: 3, mastery: 0.2 },
    { id: 'd', importance: 8, mastery: 0.4 },
  ];
  it('excludes mastered concepts and orders by priority', () => {
    const spots = rankWeakSpots(concepts, 5);
    expect(spots.map(s => s.id)).toEqual(['a', 'd', 'c']);
  });
  it('respects the limit', () => {
    expect(rankWeakSpots(concepts, 1)).toHaveLength(1);
  });
});

describe('summarizeMastery', () => {
  it('produces dashboard counts, readiness, and weak spots', () => {
    const summary = summarizeMastery([
      { id: 'a', importance: 10, mastery: 0.9, attempts: 4 },
      { id: 'b', importance: 5, mastery: 0.6, attempts: 2 },
      { id: 'c', importance: 8, mastery: 0.2, attempts: 1 },
      { id: 'd', importance: 4, mastery: 0, attempts: 0 },
    ]);
    expect(summary.total).toBe(4);
    expect(summary.counts).toEqual({ mastered: 1, learning: 1, weak: 1, new: 1 });
    expect(summary.readiness).toBeGreaterThan(0);
    expect(summary.weakSpots[0].id).toBe('c'); // highest importance*gap among unmastered
  });
});
