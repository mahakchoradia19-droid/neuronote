// Pure helpers for turning a language model's raw response into a safe,
// well-formed knowledge graph. Kept free of any I/O or SDK imports so they
// can be unit-tested in isolation.

export const MAX_NODES = 40;

// Gemini occasionally wraps JSON in markdown fences even in JSON mode, or
// emits leading/trailing prose. Recover the JSON object as robustly as we can.
export function parseModelJson(text) {
  const trimmed = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('Model did not return valid JSON');
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

// Validate and sanitize an AI-generated graph so malformed model output can
// never reach the database or the 3D renderer. Enforces field types, length
// caps, numeric ranges, unique node ids, and drops dangling links.
export function sanitizeGraph(raw) {
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.links)) {
    throw new Error('Model returned an invalid graph structure');
  }

  const seen = new Set();
  const nodes = [];
  for (const n of raw.nodes) {
    if (!n || typeof n.id !== 'string' || !n.id.trim()) continue;
    const id = n.id.trim().slice(0, 100);
    if (seen.has(id)) continue;
    seen.add(id);

    const importance = Math.min(10, Math.max(1, Math.round(Number(n.importance) || 5)));
    nodes.push({
      id,
      label: String(n.label ?? id).slice(0, 200),
      summary: String(n.summary ?? '').slice(0, 2000),
      formulas: String(n.formulas ?? '').slice(0, 2000),
      importance,
      val: Math.min(20, Math.max(1, Math.round(Number(n.val) || importance))),
      flashcard: String(n.flashcard ?? '').slice(0, 1000),
      mcq: String(n.mcq ?? '').slice(0, 2000),
    });
    if (nodes.length >= MAX_NODES) break;
  }

  const links = raw.links
    .filter(l => l && seen.has(l.source) && seen.has(l.target) && l.source !== l.target)
    .map(l => ({ source: l.source, target: l.target }));

  if (nodes.length === 0) throw new Error('Model returned no usable concepts');
  return { nodes, links };
}
