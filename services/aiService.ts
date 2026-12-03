import { GardenCategory, RootConnection, Thought } from "../types/garden";

export interface AutoTagApiResponse {
  tag?: string;
  isNew?: boolean;
  reason?: string;
  duplicate?: {
    isDuplicate?: boolean;
    matchedId?: string;
    reason?: string;
  };
}

export async function requestAutoTag(params: {
  content: string;
  existingCategories: Array<{ name: string; description: string }>;
  existingThoughts: Array<{ id: string; content: string }>;
}): Promise<AutoTagApiResponse | null> {
  const res = await fetch("/api/auto-tag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function requestTagConsolidation(
  existingCategories: Array<{ name: string }>
): Promise<Record<string, string>> {
  const res = await fetch("/api/auto-tag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      consolidateOnly: true,
      existingCategories,
    }),
  });
  if (!res.ok) return {};
  const data = await res.json();
  return data.renames || {};
}

export async function requestRootConnections(
  seedText: string,
  archivePool: Thought[],
  byId: Map<string, Thought>
): Promise<RootConnection[]> {
  if (!seedText.trim() || archivePool.length === 0) return [];
  try {
    const res = await fetch("/api/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seedText,
        archive: archivePool.map((t) => ({
          id: t.id,
          content: t.content,
          collection: t.category?.name || t.collection || "general",
          created_at: t.created_at,
        })),
      }),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json.connections || [])
      .map((item: { id: string; linkReason: string }) => {
        const found = byId.get(String(item.id).trim());
        return found ? { thought: found, linkReason: item.linkReason } : null;
      })
      .filter(Boolean) as RootConnection[];
  } catch {
    return [];
  }
}

export async function requestGatheredSeeds(
  topic: string,
  thoughts: Thought[],
  signal?: AbortSignal
): Promise<Array<{ id: string; relevance: string }>> {
  const res = await fetch("/api/workbench", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      topic,
      thoughts: thoughts.map((t) => ({
        id: t.id,
        content: t.content,
        collection: t.category?.name || t.collection || "general",
        created_at: t.created_at,
      })),
    }),
  });
  const json = await res.json();
  return json.matches || [];
}

export function buildCategoryList(
  savedCategories: GardenCategory[],
  thoughts: Thought[]
): GardenCategory[] {
  const map = new Map<string, GardenCategory>();
  for (const c of savedCategories) {
    const clean = c.name;
    if (clean) map.set(clean, { id: c.id, name: clean, description: c.description || "" });
  }
  for (const t of thoughts) {
    const clean = t.category?.name || t.collection || "general";
    if (!map.has(clean)) map.set(clean, { id: t.category?.id, name: clean, description: "" });
  }
  return Array.from(map.values());
}