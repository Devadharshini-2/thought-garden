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

export const DAY = 86400000;
export function due(at = 0, now = Date.now()) {
  return now - at >= DAY;
}
export type History = { id: string; at: number }[];
export function forgotten(
  pool: Thought[],
  recent: string[],
  now = Date.now(),
  visits: Record<string, number> = {},
) {
  const score = (t: Thought) =>
    (now - Date.parse(t.created_at) >= 7 * DAY ? 4 : 0) +
    Math.min(
      1,
      (now - (visits[t.id] || Date.parse(t.created_at))) / (30 * DAY),
    ) +
    (t.is_favourite ? 0.35 : 0) -
    (visits[t.id] > now - 7 * DAY ? 1 : 0);
  return pool
    .filter((t) => !recent.includes(t.id) && !t.image_url)
    .sort((a, b) => score(b) - score(a))[0];
}
export function nextSeed(
  pool: Thought[],
  history: History,
  visits: Record<string, number>,
  now = Date.now(),
) {
  const recent = history.filter((h) => now - h.at < 30 * DAY);
  const seed =
    forgotten(
      pool,
      recent.map((h) => h.id),
      now,
      visits,
    ) ??
    [...recent]
      .reverse()
      .map((h) => pool.find((t) => t.id === h.id))
      .find(Boolean);
  return seed
    ? [{ id: seed.id, at: now }, ...recent.filter((h) => h.id !== seed.id)]
    : [];
}
export function combination(ids: string[]) {
  return [...ids].sort().join(",");
}
export function crossoverSources(pool: Thought[], previous: string[][]) {
  const distinct = [
    ...new Map(
      pool
        .filter((t) => t.content.trim())
        .map((t) => [t.content.trim().toLowerCase(), t]),
    ).values(),
  ];
  if (distinct.length < 2) return [];
  const category = (t: Thought) => t.group_title || t.collection;
  const max = Math.min(5, distinct.length);
  const preferred = Math.min(
    max,
    Math.max(2, new Set(distinct.map(category)).size),
  );
  const seen = new Set(previous.map(combination));
  let best: Thought[] = [];
  for (let i = 0; i < 12; i++) {
    const used = new Set(previous[0]);
    const picked: Thought[] = [];
    const size = i < 4 ? preferred : 2 + ((i - 4) % (max - 1));
    const candidates = distinct
      .map((t, index) => ({
        t,
        score:
          Math.random() + (used.has(t.id) ? 0 : 0.8) + (index < 3 ? 0.35 : 0),
      }))
      .sort((a, b) => b.score - a.score);
    const groups = new Set();
    while (picked.length < size) {
      const index = candidates.findIndex(({ t }) => !groups.has(category(t)));
      const [{ t }] = candidates.splice(Math.max(0, index), 1);
      groups.add(category(t));
      picked.push(t);
    }
    if (!seen.has(combination(picked.map((t) => t.id)))) return picked;
    if (
      !best.length ||
      combination(picked.map((t) => t.id)) !== combination(previous[0])
    )
      best = picked;
  }
  return best;
}

export function completedWeek(pool: Thought[], now = new Date()) {
  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - ((now.getDay() + 6) % 7),
  );
  const start = new Date(end);
  start.setDate(start.getDate() - 7);
  const key = [
    start.getFullYear(),
    String(start.getMonth() + 1).padStart(2, "0"),
    String(start.getDate()).padStart(2, "0"),
  ].join("-");
  const entries = pool.filter((t) => {
    const at = Date.parse(t.created_at);
    return (
      !t.image_url &&
      !t.merged_into &&
      at >= start.getTime() &&
      at < end.getTime()
    );
  });
  // Sample across the week, rather than just taking the latest eight.
  const notes =
    entries.length <= 8
      ? entries
      : Array.from(
          { length: 8 },
          (_, i) => entries[Math.round((i * (entries.length - 1)) / 7)],
        );
  return { key, notes };
}
