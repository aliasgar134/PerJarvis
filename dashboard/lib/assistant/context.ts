export type SavedMemoryRow = { category?: unknown; content?: unknown };

const DEFAULT_PERSONALITY = 'Helpful, calm, intelligent, direct, honest about uncertainty.';

export function buildSavedAssistantContext(preferences: unknown, rows: SavedMemoryRow[]) {
  const saved = preferences && typeof preferences === 'object' && !Array.isArray(preferences)
    ? preferences as Record<string, unknown>
    : {};
  const personality = typeof saved.personality === 'string' && saved.personality.trim()
    ? saved.personality.slice(0, 2500)
    : DEFAULT_PERSONALITY;
  const memories = saved.memory_enabled === true
    ? rows.slice(0, 20).flatMap(row => {
      if (typeof row.category !== 'string' || typeof row.content !== 'string' || !row.content.trim()) return [];
      return [`${row.category.slice(0, 60)}: ${row.content.slice(0, 400)}`];
    })
    : [];
  return { personality, memories };
}
