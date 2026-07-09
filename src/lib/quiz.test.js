import { describe, it, expect } from 'vitest';
import { sanitizeQuiz } from './quiz';

const valid = {
  question: 'What is 2 + 2?',
  options: ['3', '4', '5', '6'],
  correctIndex: 1,
  explanation: 'Basic arithmetic.',
  difficulty: 'easy',
};

describe('sanitizeQuiz', () => {
  it('accepts a bare array', () => {
    expect(sanitizeQuiz([valid])).toHaveLength(1);
  });

  it('accepts a { questions: [...] } wrapper', () => {
    expect(sanitizeQuiz({ questions: [valid] })).toHaveLength(1);
  });

  it('returns [] for junk input instead of throwing', () => {
    expect(sanitizeQuiz(null)).toEqual([]);
    expect(sanitizeQuiz({})).toEqual([]);
    expect(sanitizeQuiz('nope')).toEqual([]);
  });

  it('drops questions without exactly 4 non-empty options', () => {
    expect(sanitizeQuiz([{ ...valid, options: ['a', 'b', 'c'] }])).toEqual([]);
    expect(sanitizeQuiz([{ ...valid, options: ['a', 'b', 'c', ''] }])).toEqual([]);
    expect(sanitizeQuiz([{ ...valid, options: ['a', 'b', 'c', 'd', 'e'] }])).toEqual([]);
  });

  it('drops questions with an out-of-range correctIndex', () => {
    expect(sanitizeQuiz([{ ...valid, correctIndex: 4 }])).toEqual([]);
    expect(sanitizeQuiz([{ ...valid, correctIndex: -1 }])).toEqual([]);
    expect(sanitizeQuiz([{ ...valid, correctIndex: 'x' }])).toEqual([]);
  });

  it('drops questions with an empty prompt', () => {
    expect(sanitizeQuiz([{ ...valid, question: '   ' }])).toEqual([]);
  });

  it('defaults an invalid difficulty to medium', () => {
    expect(sanitizeQuiz([{ ...valid, difficulty: 'impossible' }])[0].difficulty).toBe('medium');
  });

  it('coerces a missing explanation to an empty string', () => {
    const { explanation } = sanitizeQuiz([{ ...valid, explanation: undefined }])[0];
    expect(explanation).toBe('');
  });

  it('caps the number of questions', () => {
    const many = Array.from({ length: 20 }, () => valid);
    expect(sanitizeQuiz(many, { max: 5 })).toHaveLength(5);
  });

  it('preserves the correct answer mapping', () => {
    const [q] = sanitizeQuiz([valid]);
    expect(q.options[q.correctIndex]).toBe('4');
  });
});
