"use client";
import { useMemo, useState } from "react";
import { getOrCreateCollectionRecord } from "../services/thoughtService";
import {
  GardenCategory,
  GardenCollection,
  normalizeTag,
  Thought,
} from "../types/garden";
export function useCategories(thoughts: Thought[]) {
  const [savedCategories, setSavedCategories] = useState<GardenCategory[]>([]);
  const [savedCollections, setSavedCollections] = useState<GardenCollection[]>(
    [],
  );
  const [manualCategory, setManualCategory] = useState<string>("auto");
  const [activeTagFilter, setActiveTagFilter] = useState<string>("all");
  const [activeCollectionFilter, setActiveCollectionFilter] =
    useState<string>("all");
  const allCategories = useMemo(() => {
    const map = new Map<string, GardenCategory>();
    for (const c of savedCategories) {
      const clean = normalizeTag(c.name);
      if (clean)
        map.set(clean, {
          id: c.id,
          name: clean,
          description: c.description || "",
        });
    }
    for (const t of thoughts) {
      const clean =
        normalizeTag(t.category?.name || t.collection || "general") ||
        "general";
      if (!map.has(clean))
        map.set(clean, { id: t.category?.id, name: clean, description: "" });
    }
    return Array.from(map.values());
  }, [savedCategories, thoughts]);
  const gardenTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of thoughts) {
      if (t.image_url) continue;
      const tag =
        normalizeTag(t.category?.name || t.collection || "general") ||
        "general";
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [thoughts]);
  const gardenCollections = useMemo(() => {
    const counts = new Map<
      string,
      { collection: GardenCollection; count: number }
    >();
    for (const c of savedCollections) {
      counts.set(c.id, { collection: c, count: 0 });
    }
    for (const t of thoughts) {
      for (const c of t.collections || []) {
        const entry = counts.get(c.id);
        if (entry) entry.count += 1;
        else counts.set(c.id, { collection: c, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [savedCollections, thoughts]);
  const createCollection = async (
    name: string,
    description = "",
  ): Promise<GardenCollection | null> => {
    const clean = normalizeTag(name);
    if (!clean) return null;
    const existing = savedCollections.find(
      (c) => normalizeTag(c.name) === clean,
    );
    if (existing) return existing;
    const created = await getOrCreateCollectionRecord(clean, description);
    if (created) {
      setSavedCollections((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created],
      );
    }
    return created;
  };
  return {
    savedCategories,
    setSavedCategories,
    savedCollections,
    setSavedCollections,
    manualCategory,
    setManualCategory,
    activeTagFilter,
    setActiveTagFilter,
    activeCollectionFilter,
    setActiveCollectionFilter,
    allCategories,
    gardenTags,
    gardenCollections,
    createCollection,
  };
}
