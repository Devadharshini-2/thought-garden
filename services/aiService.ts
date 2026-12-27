import { supabase } from "../lib/supabase";
import {
  normalizeTag,
  type CategoryGroup,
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
    group: t.group_title,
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
async function nearest(vec: number[] | null, skip = "", images = false) {
  const scores = new Map<string, number>();
  if (vec) {
    const params = { vec, skip_id: String(skip) };
    let result = await supabase.rpc("garden_match_entries", {
      ...params,
      images,
    });
    if (result.error?.code === "PGRST202")
      result = await supabase.rpc("garden_match", params);
    const { data } = result;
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
  registry: CategoryGroup[] = [],
  manual = false,
) {
  pool = pool.filter((t) => !t.image_url && !t.merged_into);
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
    !image &&
    !manual
  ) {
    return {
      group_title: null,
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
  const result = await ask(manual ? "connect" : "organize", {
    content: content.slice(0, 5000),
    categories: categories.slice(0, 100).map((c) => c.name),
    sources: sources(related),
    ...(manual ? {} : groupContext(candidates, registry)),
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
  const match =
    image || manual
      ? undefined
      : duplicate(
          content,
          candidates,
          scores,
          related.some((t) => String(t.id) === result?.duplicate)
            ? result.duplicate
            : null,
        );
  return {
    group_title: image ? "" : decision(result, candidates),
    tag,
    vec,
    roots,
    merged_into: match ? String(match.id) : null,
  };
}
export async function search(query: string, pool: Thought[]) {
  const local = localMatches(query, pool);
  const dated = /\blast month\b/i.test(query);
  const scores = dated
    ? new Map<string, number>()
    : await nearest(
        await ask("embed", query.slice(0, 600)),
        "",
        !!pool[0]?.image_url,
      );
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

function groupContext(pool: Thought[], registry: CategoryGroup[]) {
  const groups = new Map<string, string>();
  for (const t of [...pool].sort(
    (a, b) => Number(!!b.group_manual) - Number(!!a.group_manual),
  )) {
    if (t.group_title && !groups.has(t.group_title))
      groups.set(t.group_title, t.content.slice(0, 60));
    if (groups.size >= 25) break;
  }
  return {
    existing: registry.slice(0, 65).map((g) => [g.title, g.aliases.slice(-3)]),
    corrections: pool
      .filter((t) => t.group_manual && t.group_title)
      .slice(0, 12)
      .map((t) => [t.content.slice(0, 120), t.group_title]),
    groups: [...groups],
    recent: pool.slice(0, 5).map((t) => t.content.slice(0, 120)),
  };
}

// null means pending (provider failure); empty string requests manual organization.
function decision(
  value: { group?: unknown; confidence?: unknown } | null,
  pool: Thought[],
) {
  if (!value || value.group === undefined) return null;
  if (
    typeof value.group !== "string" ||
    typeof value.confidence !== "number" ||
    value.confidence < 0.85 ||
    value.confidence > 1
  )
    return "";
  const title = value.group.trim().replace(/\s+/g, " ");
  if (
    !title ||
    title.length > 80 ||
    title === "-" ||
    /^(needs organization|general|miscellaneous|uncategorized|other)$/i.test(
      title,
    )
  )
    return "";
  return (
    pool.find((t) => t.group_title?.toLowerCase() === title.toLowerCase())
      ?.group_title ?? title
  );
}

export async function classifyBatch(
  batch: Thought[],
  pool: Thought[],
  registry: CategoryGroup[],
) {
  const result = await ask("group", {
    ...groupContext(pool, registry),
    entries: batch.map((t, number) => ({
      number,
      previous: t.previous_group,
      content: t.content.slice(0, 1000),
    })),
  });
  if (!Array.isArray(result?.entries)) return [];
  return batch.flatMap((t, number) => {
    const rows = result.entries.filter(
      (r: { number: number }) => r?.number === number,
    );
    const title = rows.length === 1 ? decision(rows[0], pool) : null;
    return title === null ? [] : [{ t, title }];
  });
}
