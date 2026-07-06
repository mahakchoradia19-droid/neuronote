import { describe, it, expect } from 'vitest';
import { parseModelJson, sanitizeGraph, MAX_NODES } from './graph';

describe('parseModelJson', () => {
  it('parses plain JSON', () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('strips ```json markdown fences', () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('strips bare ``` fences', () => {
    expect(parseModelJson('```\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('recovers a JSON object embedded in surrounding prose', () => {
    expect(parseModelJson('Here you go: {"a":1} hope that helps')).toEqual({ a: 1 });
  });

  it('throws when there is no JSON object at all', () => {
    expect(() => parseModelJson('not json')).toThrow();
  });
});

describe('sanitizeGraph', () => {
  const baseNode = { id: 'a', label: 'A', importance: 5 };

  it('throws when nodes or links are missing', () => {
    expect(() => sanitizeGraph({})).toThrow();
    expect(() => sanitizeGraph({ nodes: [] })).toThrow();
    expect(() => sanitizeGraph(null)).toThrow();
  });

  it('throws when no usable nodes survive', () => {
    expect(() => sanitizeGraph({ nodes: [{ id: '' }], links: [] })).toThrow();
  });

  it('keeps valid nodes and fills defaults', () => {
    const { nodes } = sanitizeGraph({ nodes: [{ id: 'x' }], links: [] });
    expect(nodes[0]).toMatchObject({ id: 'x', label: 'x', summary: '', formulas: '' });
    expect(nodes[0].importance).toBe(5); // default when missing
    expect(nodes[0].val).toBe(5); // falls back to importance
  });

  it('clamps importance to 1..10 and val to 1..20', () => {
    const { nodes } = sanitizeGraph({
      nodes: [{ id: 'x', importance: 99, val: 999 }],
      links: [],
    });
    expect(nodes[0].importance).toBe(10);
    expect(nodes[0].val).toBe(20);
  });

  it('deduplicates nodes by id', () => {
    const { nodes } = sanitizeGraph({
      nodes: [baseNode, { ...baseNode, label: 'dupe' }],
      links: [],
    });
    expect(nodes).toHaveLength(1);
    expect(nodes[0].label).toBe('A');
  });

  it('drops links that reference non-existent or self nodes', () => {
    const { links } = sanitizeGraph({
      nodes: [{ id: 'a' }, { id: 'b' }],
      links: [
        { source: 'a', target: 'b' }, // valid
        { source: 'a', target: 'ghost' }, // dangling target
        { source: 'a', target: 'a' }, // self-loop
      ],
    });
    expect(links).toEqual([{ source: 'a', target: 'b' }]);
  });

  it('caps the number of nodes at MAX_NODES', () => {
    const many = Array.from({ length: MAX_NODES + 10 }, (_, i) => ({ id: `n${i}` }));
    const { nodes } = sanitizeGraph({ nodes: many, links: [] });
    expect(nodes).toHaveLength(MAX_NODES);
  });

  it('coerces non-string fields to safe strings', () => {
    const { nodes } = sanitizeGraph({
      nodes: [{ id: 'a', label: 123, summary: null }],
      links: [],
    });
    expect(nodes[0].label).toBe('123');
    expect(nodes[0].summary).toBe('');
  });
});
