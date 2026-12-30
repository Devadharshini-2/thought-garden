import { imageFailure, upload, removeImage } from "./images";
import { supabase } from "../lib/supabase";
import {
  CategoryGroup,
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
export async function fetchGardenData(quick = false): Promise<{
  thoughts: Thought[];
  categories: GardenCategory[];
  collections: GardenCollection[];
}> {
  const [thoughtsData, catsData, colsData, linksData] = await Promise.all([
    pages<Thought>((offset) =>
      supabase
        .from("thoughts")
        .select("*")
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
    quick
      ? []
      : pages<GardenCollection>((offset) =>
          supabase
            .from("collections")
            .select("*")
            .order("created_at")
            .order("id")
            .range(offset, offset + 499)
            .throwOnError(),
        ),
    quick
      ? []
      : pages<{ thought_id: string; collection_id: string }>((offset) =>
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

  const hydratedThoughts: Thought[] = (thoughtsData || [])
    .filter((t) => !t.archived_transcript)
    .map((raw: Thought) => {
      const joinedCategory =
        catsData.find((c) => c.id === raw.category_id) ?? null;
      const categoryName =
        joinedCategory?.name ||
        normalizeTag(raw.collection || "general") ||
        "general";

      return {
        ...raw,
        image_path: raw.image_url?.split("/thought-images/").pop(),
        collection: categoryName,
        category: joinedCategory,
        collections: colsByThoughtId.get(raw.id) || [],
      };
    });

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

  if (error?.code === "23505")
    return supabase
      .from("categories")
      .select("*")
      .eq("name", clean)
      .single()
      .throwOnError()
      .then((r) => r.data);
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

export async function storeOriginal(file: File, fingerprint: string) {
  const path = await upload(file);
  try {
    const { data, errorMessage } = await insertThoughtRecord({
      content: "Image without readable text",
      image_url: path,
      image_fingerprint: fingerprint,
      categoryName: "general",
      roots: [],
      merged_into: null,
    });
    if (!data)
      throw imageFailure("Could not save the image record", {
        message: errorMessage,
      });
    return data;
  } catch (error) {
    await removeImage(path).catch(() => {});
    throw error;
  }
}
export async function insertThoughtRecord(payload: {
  group_title?: string | null;
  group_manual?: boolean;
  image_fingerprint?: string;
  source_image_id?: string;
  evolved_from?: string;
  capture_id?: string;
  roots: Thought["roots"];
  merged_into: string | null;
  content: string;
  categoryName: string;
  is_favourite?: boolean;
  image_url?: string;
}): Promise<{ data: Thought | null; errorMessage?: string }> {
  const categoryRecord = await getOrCreateCategoryRecord(
    payload.categoryName,
  ).catch((error) => {
    if (payload.image_url)
      throw imageFailure("Could not prepare the image category", error);
    throw error;
  });
  const cleanName =
    categoryRecord?.name || normalizeTag(payload.categoryName) || "general";

  const insertBody: Record<string, unknown> = {
    content: payload.content,
    group_title: payload.group_title,
    group_manual: payload.group_manual ?? false,
    image_fingerprint: payload.image_fingerprint,
    source_image_id: payload.source_image_id,
    capture_id: payload.capture_id,
    evolved_from: payload.evolved_from,
    roots: payload.roots,
    merged_into: payload.merged_into,
    is_favourite: payload.is_favourite ?? false,
    collection: cleanName,
    category_id: categoryRecord?.id ?? null,
  };
  if (payload.image_url) insertBody.image_url = payload.image_url;

  // A bulk insert lists even undefined keys as columns, turning omitted values
  // into NULL instead of database defaults. This operation saves exactly one row.
  const insert = () =>
    supabase.from("thoughts").insert(insertBody).select("*").single();
  let result = await insert();
  if (
    result.error?.code === "PGRST204" &&
    /group_title|group_manual/.test(result.error.message) &&
    !payload.group_manual
  ) {
    // Older installations can still capture while the additive migration is pending.
    delete insertBody.group_title;
    delete insertBody.group_manual;
    result = await insert();
  }
  const { data, error } = result;
  if (payload.image_url && error)
    throw imageFailure("Could not save the image record", error);
  if (error || !data) return { data: null, errorMessage: error?.message };

  return {
    data: {
      ...data,
      image_path: data.image_url ?? undefined,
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

export async function assignGroup(
  t: Pick<Thought, "id" | "revision">,
  title: string,
  manual: boolean,
) {
  let query = supabase
    .from("thoughts")
    .update({ group_title: title, group_manual: manual })
    .eq("id", t.id)
    .eq("revision", t.revision)
    .is("merged_into", null);
  if (!manual)
    query = query
      .or('group_title.is.null,group_title.eq.""')
      .eq("group_manual", false);
  const { data } = await query
    .select("group_title,group_manual")
    .maybeSingle()
    .throwOnError();
  return data;
}

export async function fetchGroups(): Promise<CategoryGroup[]> {
  return pages<CategoryGroup>(async (offset) => {
    const { data, error } = await supabase
      .from("garden_groups")
      .select("title,aliases")
      .order("title")
      .range(offset, offset + 499);
    if (error && error.code !== "PGRST205") throw error;
    return { data: data ?? [] };
  });
}
export async function manageGroup(
  operation: string,
  sources: string[],
  destination: string,
) {
  if (operation === "merge" || operation === "delete") {
    await supabase
      .rpc("garden_reorganize", { sources, destination })
      .throwOnError();
    return;
  }
  const original = sources[0] ?? "";
  await supabase
    .rpc("garden_manage", { operation, original, destination })
    .throwOnError();
}
