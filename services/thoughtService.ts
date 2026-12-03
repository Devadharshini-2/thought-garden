import { supabase } from "../lib/supabase";
import { GardenCategory, GardenCollection, normalizeTag, Thought } from "../types/garden";

export async function fetchGardenData(): Promise<{
  thoughts: Thought[];
  categories: GardenCategory[];
  collections: GardenCollection[];
}> {
  const [
    { data: thoughtsData },
    { data: catsData },
    { data: colsData },
    { data: linksData },
  ] = await Promise.all([
    supabase
      .from("thoughts")
      .select("*, category:categories(id, name, description)")
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("*").order("created_at", { ascending: true }),
    supabase.from("collections").select("*").order("created_at", { ascending: true }),
    supabase.from("thought_collections").select("thought_id, collection_id"),
  ]);

  const colById = new Map<string, GardenCollection>(
    (colsData || []).map((c: GardenCollection) => [c.id, c])
  );

  const colsByThoughtId = new Map<string, GardenCollection[]>();
  for (const row of linksData || []) {
    const col = colById.get(row.collection_id);
    if (!col) continue;
    const list = colsByThoughtId.get(row.thought_id) || [];
    list.push(col);
    colsByThoughtId.set(row.thought_id, list);
  }

  const hydratedThoughts: Thought[] = (thoughtsData || []).map((raw: any) => {
    const joinedCategory: GardenCategory | null = Array.isArray(raw.category)
      ? raw.category[0] || null
      : raw.category || null;
    const categoryName =
      joinedCategory?.name || normalizeTag(raw.collection || "general") || "general";

    return {
      ...raw,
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
  description = ""
): Promise<GardenCategory | null> {
  const clean = normalizeTag(name) || "general";
  const { data: existing } = await supabase
    .from("categories")
    .select("*")
    .eq("name", clean)
    .maybeSingle();

  if (existing) return existing;

  const { data, error } = await supabase
    .from("categories")
    .insert([{ name: clean, description }])
    .select()
    .single();

  if (error || !data) return null;
  return data;
}

export async function getOrCreateCollectionRecord(
  name: string,
  description = ""
): Promise<GardenCollection | null> {
  const clean = normalizeTag(name);
  if (!clean) return null;

  const { data: existing } = await supabase
    .from("collections")
    .select("*")
    .eq("name", clean)
    .maybeSingle();

  if (existing) return existing;

  const { data, error } = await supabase
    .from("collections")
    .insert([{ name: clean, description }])
    .select()
    .single();

  if (error || !data) return null;
  return data;
}

export async function setThoughtCollections(
  thoughtId: string,
  collectionIds: string[]
): Promise<void> {
  await supabase.from("thought_collections").delete().eq("thought_id", thoughtId);

  const uniqueIds = Array.from(new Set(collectionIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  await supabase.from("thought_collections").insert(
    uniqueIds.map((collection_id) => ({
      thought_id: thoughtId,
      collection_id,
    }))
  );
}

export async function insertThoughtRecord(payload: {
  content: string;
  categoryName: string;
  is_favourite?: boolean;
  image_url?: string;
  extracted_text?: string;
}): Promise<{ data: Thought | null; errorMessage?: string }> {
  const categoryRecord = await getOrCreateCategoryRecord(payload.categoryName);
  const cleanName = categoryRecord?.name || normalizeTag(payload.categoryName) || "general";

  const insertBody: Record<string, unknown> = {
    content: payload.content,
    is_favourite: payload.is_favourite ?? false,
    collection: cleanName,
    category_id: categoryRecord?.id ?? null,
  };
  if (payload.image_url) insertBody.image_url = payload.image_url;
  if (payload.extracted_text) insertBody.extracted_text = payload.extracted_text;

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

export async function updateThoughtRecord(
  id: string,
  updates: {
    content?: string;
    categoryName?: string;
    is_favourite?: boolean;
  }
): Promise<GardenCategory | null> {
  const dbUpdates: Record<string, unknown> = {};
  let resolvedCategory: GardenCategory | null = null;

  if (updates.content !== undefined) dbUpdates.content = updates.content;
  if (updates.is_favourite !== undefined) dbUpdates.is_favourite = updates.is_favourite;

  if (updates.categoryName !== undefined) {
    resolvedCategory = await getOrCreateCategoryRecord(updates.categoryName);
    const cleanName = resolvedCategory?.name || normalizeTag(updates.categoryName) || "general";
    dbUpdates.collection = cleanName;
    dbUpdates.category_id = resolvedCategory?.id ?? null;
  }

  await supabase.from("thoughts").update(dbUpdates).eq("id", id);
  return resolvedCategory;
}

export async function deleteThoughtRecord(id: string): Promise<void> {
  await supabase.from("thoughts").delete().eq("id", id);
}

export async function uploadThoughtImage(
  file: File
): Promise<{ publicUrl: string | null; errorMessage?: string }> {
  const fileExt = file.name.split(".").pop();
  const fileName = `${Date.now()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from("thought-images")
    .upload(fileName, file);

  if (uploadError) {
    return { publicUrl: null, errorMessage: uploadError.message };
  }

  const { data: publicUrlData } = supabase.storage
    .from("thought-images")
    .getPublicUrl(fileName);

  return { publicUrl: publicUrlData.publicUrl };
}