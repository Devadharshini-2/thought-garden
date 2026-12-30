import { supabase } from "../lib/supabase";
import { generate } from "./aiService";
import type { Thought } from "../types/garden";
export type Reflection = {
  week_start: string;
  body: string | null;
  source_ids: string[];
};
export async function listReflections(user: string): Promise<Reflection[]> {
  const { data } = await supabase
    .from("garden_reflections")
    .select("week_start,body,source_ids")
    .eq("user_id", user)
    .order("week_start", { ascending: false })
    .throwOnError();
  return data;
}
export async function reflect(
  user: string,
  key: string,
  notes: Thought[],
  manual: boolean,
) {
  const { data: claimed } = await supabase
    .rpc("garden_claim_week", { start_date: key, manual })
    .throwOnError();
  if (!claimed) return null;
  const body = await generate("reflection", key, notes);
  if (!body) throw Error("AI unavailable");
  const row = {
    week_start: key,
    body,
    source_ids: notes.map((t) => String(t.id)),
  };
  await supabase
    .from("garden_reflections")
    .update({ body, source_ids: row.source_ids })
    .eq("user_id", user)
    .eq("week_start", key)
    .select("week_start")
    .single()
    .throwOnError();
  return row;
}
