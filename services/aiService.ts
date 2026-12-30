import { supabase } from "../lib/supabase";
import {
  normalizeTag,
  type CategoryGroup,
  type Thought,
  type GardenCategory,
} from "../types/garden";
import { duplicate, localMatches, words } from "./discovery";

export async function ask(action: string, input: unknown) {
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
    category: t.group_title || t.collection,
    group: t.group_title,
    date: t.created_at,
  }));
}
export async function generate(
  action: "synthesis" | "crossover" | "reflection" | "evolve",
  topic: string,
  notes: Thought[],
) {
  if (!notes.length) return "";
  const result = await ask(action, {
    topic: topic.slice(0, 600),
    sources: sources(notes).map(({ number, content, category }) => ({
      number,
      content,
      category,
    })),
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
async function embedding(
  text: string,
  note?: Thought,
): Promise<number[] | null> {
  if (note) {
    const { data } = await supabase
      .from("garden_vectors")
      .select("embedding")
      .eq("seed", String(note.id))
      .maybeSingle();
    if (data?.embedding)
      return typeof data.embedding === "string"
        ? JSON.parse(data.embedding)
        : data.embedding;
  }
  return ask("embed", text.slice(0, 5000));
}
async function relatedThoughts(
  pool: Thought[],
  vec: number[] | null,
  skip: string,
) {
  const scores = await nearest(vec, skip).catch(
    () => new Map<string, number>(),
  );
  const related = pool
    .filter((t) => (scores.get(String(t.id)) ?? 0) >= 0.67)
    .sort((a, b) => scores.get(String(b.id))! - scores.get(String(a.id))!)
    .slice(0, 6);
  return { related, scores };
}
export async function evolutionSources(original: Thought, pool: Thought[]) {
  const vec = await embedding(words(original), original);
  const { related } = await relatedThoughts(
    pool.filter((t) => t.id !== original.id),
    vec,
    String(original.id),
  );
  return related.slice(0, 3);
}
export async function organize(
  content: string,
  pool: Thought[],
  categories: GardenCategory[],
  skip = "",
  registry: CategoryGroup[] = [],
  manual = false,
) {
  pool = pool.filter((t) => !t.image_url && !t.merged_into);
  const unchanged = pool.find(
    (t) =>
      t.content === content &&
      (!t.extracted_text || t.extracted_text === content),
  );
  if (unchanged && unchanged.id !== skip && !manual) {
    return {
      group_title: unchanged.group_title??null,
      tag: unchanged.collection || "general",
      vec: null,
      roots: [],
      merged_into: String(unchanged.id),
    };
  }
  const vec = await embedding(content, unchanged);
  const candidates = pool.filter((t) => t.id !== skip);
  const { related, scores } = await relatedThoughts(candidates, vec, skip);
  const result = await ask(manual ? "connect" : "organize", {
    content: content.slice(0, 5000),
    sources: sources(related),
    ...(manual ? {} : groupContext(candidates, registry, categories)),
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
  const match = manual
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
    group_title: decision(result, candidates, registry),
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

function groupContext(
  pool: Thought[],
  registry: CategoryGroup[],
  categories: GardenCategory[] = [],
) {
  const groups = new Map(
    registry.map((g) => [
      g.title,
      { aliases: g.aliases.slice(-3), examples: [] as string[] },
    ]),
  );
  for (const manual of [true, false]) {
    for (const t of pool) {
      if (!t.group_title || !!t.group_manual !== manual) continue;
      const group = groups.get(t.group_title) ?? {
        aliases: [],
        examples: [] as string[],
      };
      if (group.examples.length < 2)
        group.examples.push(words(t).slice(0, 120));
      groups.set(t.group_title, group);
    }
  }
  const descriptions = new Map(
    categories.map((c) => [c.name.toLowerCase(), c.description]),
  );
  const limit = Math.min(120, Math.floor(9000 / Math.max(groups.size, 1)));
  return {
    existing: [...groups].map(([title, g]) => [
      title,
      g.aliases,
      g.examples.map((e) => e.slice(0, limit)),
      (
        descriptions.get(title.toLowerCase()) ??
        descriptions.get(normalizeTag(title))
      )?.slice(0, limit),
    ]),
    // Legacy tags are supporting context, not the visible category registry.
    tags: categories
      .filter((c) => c.description)
      .map((c) => [c.name, c.description?.slice(0, 80)]),
    corrections: pool
      .filter((t) => t.group_manual && t.group_title)
      .slice(0, 12)
      .map((t) => [t.content.slice(0, 120), t.group_title]),

    recent: pool.slice(0, 5).map((t) => t.content.slice(0, 120)),
  };
}

// null means pending (provider failure); empty string requests manual organization.
function decision(
  value: { group?: unknown; confidence?: unknown } | null,
  pool: Thought[],
  registry: CategoryGroup[],
) {
  if (!value || value.group === undefined) return null;
  if (
    typeof value.group !== "string" ||
    (typeof value.confidence !== "string" &&
      typeof value.confidence !== "number") ||
    !(Number(value.confidence) >= 0.65 && Number(value.confidence) <= 1)
  )
    return "";
  const title = value.group.trim().replace(/\s+/g, " ");
  if (
    !title ||
    title.length > 80 ||
    title === "-" ||
    /^(needs organi[sz](ation|ing)|general|miscellaneous|uncategorized|other)$/i.test(
      title,
    )
  )
    return "";
  return (
    registry.find((g) =>
      [g.title, ...g.aliases].some(
        (name) => name.toLowerCase() === title.toLowerCase(),
      ),
    )?.title ??
    pool.find((t) => t.group_title?.toLowerCase() === title.toLowerCase())
      ?.group_title ??
    title
  );
}

export async function classifyBatch(
  batch: Thought[],
  pool: Thought[],
  registry: CategoryGroup[],
  categories: GardenCategory[] = [],
) {
  const result = await ask("group", {
    ...groupContext(pool, registry, categories),
    entries: batch.map((t, number) => ({
      number,
      previous: t.previous_group,
      content: words(t).slice(0, 5000),
    })),
  });
  if (!Array.isArray(result?.entries)) return [];
  return batch.flatMap((t, number) => {
    const rows = result.entries.filter(
      (r: { number: number }) => String(r?.number) === String(number),
    );
    const title = rows.length === 1 ? decision(rows[0], pool, registry) : null;
    return title === null ? [] : [{ t, title }];
  });
}
