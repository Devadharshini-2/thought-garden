import { supabase } from "../lib/supabase";
import { GardenCollection, Thought } from "../types/garden";

export async function fetchGardenData(): Promise<{
  thoughts: Thought[];
  collections: GardenCollection[];
}> {
  const [{ data: thoughtsData }, { data: colsData }] = await Promise.all([
    supabase.from("thoughts").select("*").order("created_at", { ascending: false }),
    supabase.from("collections").select("*").order("created_at", { ascending: true }),
  ]);

  return {
    thoughts: thoughtsData || [],
    collections: colsData || [],
  };
}

export async function createCollectionRecord(
  name: string,
  description = ""
): Promise<GardenCollection | null> {
  const { data, error } = await supabase
    .from("collections")
    .insert([{ name, description }])
    .select()
    .single();

  if (error || !data) return null;
  return data;
}

export async function insertThoughtRecord(payload: {
  content: string;
  collection: string;
  is_favourite?: boolean;
  image_url?: string;
  extracted_text?: string;
}): Promise<{ data: Thought | null; errorMessage?: string }> {
  const { data, error } = await supabase
    .from("thoughts")
    .insert([{ is_favourite: false, ...payload }])
    .select()
    .single();

  if (error) return { data: null, errorMessage: error.message };
  return { data };
}

export async function updateThoughtRecord(
  id: string,
  updates: Partial<Pick<Thought, "content" | "collection" | "is_favourite">>
): Promise<void> {
  await supabase.from("thoughts").update(updates).eq("id", id);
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