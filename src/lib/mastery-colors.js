// Shared colour vocabulary for mastery UI (dashboard chips + 3D graph nodes).
// Pure, so it's safe to import in both client components and any module.

export const LEVEL_COLORS = {
  mastered: '#10b981', // green
  learning: '#3b82f6', // blue
  weak: '#f59e0b', // amber
  new: '#64748b', // slate
};

export const LEVEL_LABELS = {
  mastered: 'Mastered',
  learning: 'Learning',
  weak: 'Needs work',
  new: 'Not started',
};

// Continuous red→green hue for a 0..1 mastery, for colouring graph nodes.
// Returns HSL components in the ranges Three.js expects (h,s,l all 0..1).
export function masteryHSL(mastery) {
  const m = Math.max(0, Math.min(1, Number(mastery) || 0));
  const hueDegrees = m * 130; // 0deg red → 130deg green
  return { h: hueDegrees / 360, s: 0.75, l: 0.5 };
}
