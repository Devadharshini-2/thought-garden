export interface GardenCategory {
  id?: string;
  name: string;
  description?: string | null;
}

export interface GardenCollection {
  id: string;
  name: string;
  description?: string | null;
}

export interface Thought {
  id: string;
  content: string;
  created_at: string;
  is_favourite: boolean;
  image_url?: string | null;
  extracted_text?: string | null;
  collection?: string | null;
  category_id?: string | null;
  category?: GardenCategory | null;
  collections?: GardenCollection[];
}

export interface GatheredSeed {
  thought: Thought;
  relevance: string;
  selected: boolean;
}

export interface RootConnection {
  thought: Thought;
  linkReason: string;
}

export type WeatherMode = "auto" | "sunny" | "golden" | "rainy" | "night";

export function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join("-");
}