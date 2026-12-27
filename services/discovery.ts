import type { Thought } from "../types/garden";

export function words(t: Thought) {
  return [t.content, t.extracted_text !== t.content ? t.extracted_text : null]
    .filter(Boolean)
    .join("\n");
}
export function localMatches(
  query: string,
  notes: Thought[],
  now = new Date(),
) {
  const q = query.trim().toLowerCase();
  const last = /\blast month\b/.test(q);
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 1);
  return notes.filter((t) => {
    const date = new Date(t.created_at);
    if (last) return date >= start && date < end;
    return [
      words(t),
      t.group_title,
      t.collection,
      ...(t.collections || []).map((c) => c.name),
    ].some((v) => v?.toLowerCase().includes(q));
  });
}
export function duplicate(
  content: string,
  pool: Thought[],
  scores: Map<string, number>,
  confirmed: unknown,
) {
  const normalized = (s: string) => s.trim().replace(/\s+/g, " ");
  return (
    pool.find(
      (t) => !t.image_url && normalized(t.content) === normalized(content),
    ) ??
    pool.find(
      (t) =>
        !t.image_url &&
        String(t.id) === confirmed &&
        (scores.get(String(t.id)) ?? 0) >= 0.88 &&
        content.length <= 5000 &&
        t.content.length <= 1300,
    )
  );
}
export function forgotten(pool: Thought[], recent: string[], now = Date.now()) {
  const ranked = pool
    .map((t) => ({ t, days: (now - Date.parse(t.created_at)) / 86400000 }))
    .filter(({ t, days }) => days >= 14 && !recent.includes(String(t.id)))
    .map(({ t, days }) => ({
      t,
      score:
        Math.random() +
        Math.min(days / 365, 1) +
        (t.is_favourite ? 0.3 : 0) +
        (pool.slice(0, 4).some((n) => n.collection === t.collection) ? 0.2 : 0),
    }));
  return ranked.sort((a, b) => b.score - a.score)[0]?.t;
}
