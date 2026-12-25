import { signImages } from "./images";
import { supabase } from "../lib/supabase";
import {
  GardenCategory,
  GardenCollection,
  normalizeTag,
  Thought,
} from "../types/garden";

// Supabase limits responses to one page even for unfiltered selects.
async function pages<T>(load: (offset: number) => PromiseLike<{ data: T[] }>) {
  const rows: T[] = [];
  for (;;) {
    const { data } = await load(rows.length);
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
export async function fetchGardenData(): Promise<{
  thoughts: Thought[];
  categories: GardenCategory[];
  collections: GardenCollection[];
}> {
  const [thoughtsData, catsData, colsData, linksData] = await Promise.all([
    pages<Thought>((offset) =>
      supabase
        .from("thoughts")
        .select("*, category:categories(id, name, description)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499)
        .throwOnError(),
    ),
    pages<GardenCategory>((offset) =>
      supabase
        .from("categories")
        .select("*")
        .order("created_at")
        .order("id")
        .range(offset, offset + 499)
        .throwOnError(),
    ),
    pages<GardenCollection>((offset) =>
      supabase
        .from("collections")
        .select("*")
        .order("created_at")
        .order("id")
        .range(offset, offset + 499)
        .throwOnError(),
    ),
    pages<{ thought_id: string; collection_id: string }>((offset) =>
      supabase
        .from("thought_collections")
        .select("thought_id,collection_id")
        .order("thought_id")
        .order("collection_id")
        .range(offset, offset + 499)
        .throwOnError(),
    ),
  ]);
  const colById = new Map<string, GardenCollection>(
    (colsData || []).map((c: GardenCollection) => [c.id, c]),
  );

  const colsByThoughtId = new Map<string, GardenCollection[]>();
  for (const row of linksData || []) {
    const col = colById.get(row.collection_id);
    if (!col) continue;
    const list = colsByThoughtId.get(row.thought_id) || [];
    list.push(col);
    colsByThoughtId.set(row.thought_id, list);
  }

  const hydratedThoughts: Thought[] = (thoughtsData || []).map(
    (raw: Thought) => {
      const joinedCategory: GardenCategory | null = Array.isArray(raw.category)
        ? raw.category[0] || null
        : raw.category || null;
      const categoryName =
        joinedCategory?.name ||
        normalizeTag(raw.collection || "general") ||
        "general";

      return {
        ...raw,
        collection: categoryName,
        category: joinedCategory,
        collections: colsByThoughtId.get(raw.id) || [],
      };
    },
  );

  await signImages(hydratedThoughts);
  return {
    thoughts: hydratedThoughts,
    categories: catsData || [],
    collections: colsData || [],
  };
}

export async function getOrCreateCategoryRecord(
  name: string,
  description = "",
): Promise<GardenCategory | null> {
  const clean = normalizeTag(name) || "general";
  const { data: existing } = await supabase
    .from("categories")
    .select("*")
    .eq("name", clean)
    .maybeSingle()
    .throwOnError();

  if (existing) return existing;

  const { data, error } = await supabase
    .from("categories")
    .insert([{ name: clean, description }])
    .select()
    .single();

  if (error || !data) throw error;
  return data;
}

export async function getOrCreateCollectionRecord(
  name: string,
  description = "",
): Promise<GardenCollection | null> {
  const clean = normalizeTag(name);
  if (!clean) return null;

  const { data: existing } = await supabase
    .from("collections")
    .select("*")
    .eq("name", clean)
    .maybeSingle()
    .throwOnError();

  if (existing) return existing;

  const { data, error } = await supabase
    .from("collections")
    .insert([{ name: clean, description }])
    .select()
    .single();

  if (error || !data) throw error;
  return data;
}

export async function insertThoughtRecord(payload: {
  roots: Thought["roots"];
  merged_into: string | null;
  content: string;
  categoryName: string;
  is_favourite?: boolean;
  image_url?: string;
  extracted_text?: string;
}): Promise<{ data: Thought | null; errorMessage?: string }> {
  const categoryRecord = await getOrCreateCategoryRecord(payload.categoryName);
  const cleanName =
    categoryRecord?.name || normalizeTag(payload.categoryName) || "general";

  const insertBody: Record<string, unknown> = {
    content: payload.content,
    roots: payload.roots,
    merged_into: payload.merged_into,
    is_favourite: payload.is_favourite ?? false,
    collection: cleanName,
    category_id: categoryRecord?.id ?? null,
  };
  if (payload.image_url) insertBody.image_url = payload.image_url;
  if (payload.extracted_text)
    insertBody.extracted_text = payload.extracted_text;

  const { data, error } = await supabase
    .from("thoughts")
    .insert([insertBody])
    .select("*")
    .single();

  if (error || !data) return { data: null, errorMessage: error?.message };

  return {
    data: {
      ...data,
      collection: cleanName,
      category: categoryRecord,
      collections: [],
    },
  };
}

export async function patchThought(id: string, fields: Partial<Thought>) {
  await supabase
    .from("thoughts")
    .update(fields)
    .eq("id", id)
    .select("id")
    .single()
    .throwOnError();
}

export async function deleteThoughtRecord(id: string) {
  await supabase
    .from("thoughts")
    .delete()
    .eq("id", id)
    .select("id")
    .single()
    .throwOnError();
}

export async function saveEdit(
  thought: Thought,
  categoryName: string,
  ids: string[],
) {
  const category = await getOrCreateCategoryRecord(categoryName);
  await supabase
    .rpc("garden_edit", {
      seed: String(thought.id),
      body: thought.content,
      category_key: String(category?.id),
      boxes: ids.map(String),
    })
    .throwOnError();
  return {
    ...thought,
    category,
    category_id: category?.id,
    collection: categoryName,
    extracted_text: thought.image_url
      ? thought.content
      : thought.extracted_text,
  };
}
