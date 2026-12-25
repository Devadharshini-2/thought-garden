import { supabase } from "../lib/supabase";
import {
  normalizeTag,
  type Thought,
  type GardenCategory,
} from "../types/garden";
import { duplicate, localMatches, words } from "./discovery";

async function ask(action: string, input: unknown) {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const response = await fetch("/api/garden", {
      method: "POST",
      signal: AbortSignal.timeout(12500),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + data.session.access_token,
      },
      body: JSON.stringify({ action, input }),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function sources(notes: Thought[]) {
  return notes.slice(0, 8).map((t, i) => ({
    number: i + 1,
    id: String(t.id),
    content: words(t).slice(0, 1300),
    category: t.collection,
    date: t.created_at,
  }));
}
export async function generate(
  action: "synthesis" | "crossover",
  topic: string,
  notes: Thought[],
) {
  if (!notes.length) return "";
  const result = await ask(action, {
    topic: topic.slice(0, 600),
    sources: sources(notes),
  });
  return typeof result?.text === "string"
    ? result.text.trim().slice(0, 1500)
    : "";
}
async function nearest(vec: number[] | null, skip = "") {
  const scores = new Map<string, number>();
  if (vec) {
    const { data } = await supabase.rpc("garden_match", {
      vec,
      skip_id: String(skip),
    });
    for (const row of data ?? []) scores.set(row.id, row.score);
  }
  return scores;
}
export async function indexNote(t: Thought, vec?: number[] | null) {
  if (t.indexed) return true;
  const embedding =
    vec === undefined ? await ask("embed", words(t).slice(0, 5000)) : vec;
  if (!embedding) return false;
  const { error } = await supabase.rpc("garden_index", {
    seed: String(t.id),
    original: t.content,
    vec: embedding,
  });
  return !error;
}
export async function organize(
  content: string,
  pool: Thought[],
  categories: GardenCategory[],
  skip = "",
  image = false,
) {
  const unchanged = pool.find(
    (t) =>
      t.content === content &&
      (!t.extracted_text || t.extracted_text === content),
  );
  if (
    unchanged &&
    !unchanged.image_url &&
    !unchanged.merged_into &&
    unchanged.id !== skip &&
    !image
  ) {
    return {
      tag: unchanged.collection || "general",
      vec: null,
      roots: [],
      merged_into: String(unchanged.id),
    };
  }
  let vec: number[] | null = null;
  if (unchanged) {
    const { data } = await supabase
      .from("garden_vectors")
      .select("embedding")
      .eq("seed", String(unchanged.id))
      .maybeSingle();
    if (data?.embedding)
      vec =
        typeof data.embedding === "string"
          ? JSON.parse(data.embedding)
          : data.embedding;
  }
  vec ??= await ask("embed", content.slice(0, 5000));
  const scores = await nearest(vec, skip);
  const candidates = pool.filter((t) => !t.merged_into && t.id !== skip);
  const related = candidates
    .filter((t) => (scores.get(String(t.id)) ?? 0) >= 0.67)
    .sort((a, b) => scores.get(String(b.id))! - scores.get(String(a.id))!)
    .slice(0, 6);
  const result = await ask("organize", {
    content: content.slice(0, 5000),
    categories: categories.slice(0, 100).map((c) => c.name),
    sources: sources(related),
  });
  const tag = typeof result?.tag === "string" ? normalizeTag(result.tag) : "";
  const roots: NonNullable<Thought["roots"]> = [];
  for (const item of Array.isArray(result?.links) ? result.links : []) {
    const target = related.find((t) => String(t.id) === String(item?.id));
    if (
      target &&
      String(target.id) !== String(result?.duplicate) &&
      typeof item.reason === "string" &&
      item.reason.trim() &&
      !roots.some((r) => r.id === target.id) &&
      roots.length < 2
    )
      roots.push({
        id: target.id,
        reason: item.reason.slice(0, 250),
        revision: target.revision,
      });
  }
  const match = image
    ? undefined
    : duplicate(
        content,
        candidates,
        scores,
        related.some((t) => String(t.id) === result?.duplicate)
          ? result.duplicate
          : null,
      );
  return { tag, vec, roots, merged_into: match ? String(match.id) : null };
}
export async function search(query: string, pool: Thought[]) {
  const local = localMatches(query, pool);
  const dated = /\blast month\b/i.test(query);
  const scores = dated
    ? new Map<string, number>()
    : await nearest(await ask("embed", query.slice(0, 600)));
  const ranked = pool
    .filter((t) => (scores.get(String(t.id)) ?? 0) >= 0.64)
    .sort((a, b) => scores.get(String(b.id))! - scores.get(String(a.id))!);
  const candidates = [...new Set([...local, ...ranked])].slice(0, 8);
  if (!candidates.length) return { matches: local, answer: "" };
  const result = await ask("answer", {
    topic: query.slice(0, 600),
    sources: sources(candidates),
  });
  const selected = candidates.filter((t) =>
    Array.isArray(result?.ids)
      ? result.ids.includes(String(t.id))
      : (scores.get(String(t.id)) ?? 0) >= 0.76,
  );
  const matches = [...new Set([...local, ...selected])];
  const answer =
    selected.length && typeof result?.text === "string"
      ? result.text.slice(0, 1000)
      : "";
  return { matches, answer };
}
