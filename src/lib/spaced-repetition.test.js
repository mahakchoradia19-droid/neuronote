import { describe, it, expect } from 'vitest';
import { SM2 } from './spaced-repetition';

describe('SM2.grade', () => {
  const fresh = { ease: 2.5, interval: 0, repetitions: 0 };

  it('rejects out-of-range quality', () => {
    expect(() => SM2.grade(fresh, -1)).toThrow();
    expect(() => SM2.grade(fresh, 6)).toThrow();
  });

  it('schedules a first successful review 1 day out', () => {
    const r = SM2.grade(fresh, 5);
    expect(r.repetitions).toBe(1);
    expect(r.interval).toBe(1);
  });

  it('schedules the second successful review 3 days out', () => {
    const afterFirst = { ease: 2.5, interval: 1, repetitions: 1 };
    const r = SM2.grade(afterFirst, 4);
    expect(r.repetitions).toBe(2);
    expect(r.interval).toBe(3);
  });

  it('multiplies interval by ease from the third review on', () => {
    const afterSecond = { ease: 2.5, interval: 3, repetitions: 2 };
    const r = SM2.grade(afterSecond, 5);
    expect(r.repetitions).toBe(3);
    expect(r.interval).toBe(Math.round(3 * afterSecond.ease));
  });

  it('resets repetitions and interval on a failed review (quality < 3)', () => {
    const mature = { ease: 2.5, interval: 30, repetitions: 6 };
    const r = SM2.grade(mature, 1);
    expect(r.repetitions).toBe(0);
    expect(r.interval).toBe(1);
  });

  it('never lets the ease factor drop below 1.3', () => {
    let card = { ease: 1.3, interval: 10, repetitions: 5 };
    // Repeatedly grade poorly; ease must floor at 1.3.
    for (let i = 0; i < 10; i++) card = SM2.grade(card, 3);
    expect(card.ease).toBeGreaterThanOrEqual(1.3);
  });

  it('raises ease for easy answers and lowers it for hard ones', () => {
    const easy = SM2.grade(fresh, 5);
    const hard = SM2.grade(fresh, 3);
    expect(easy.ease).toBeGreaterThan(hard.ease);
  });

  it('returns an ISO nextDue string in the future', () => {
    const r = SM2.grade(fresh, 5);
    expect(typeof r.nextDue).toBe('string');
    expect(new Date(r.nextDue).getTime()).toBeGreaterThan(Date.now() - 1000);
  });
});
