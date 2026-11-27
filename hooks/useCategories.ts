"use client";

import { useMemo, useState } from "react";
import { createCollectionRecord, updateThoughtRecord } from "../services/thoughtService";
import { requestTagConsolidation } from "../services/aiService";
import { GardenCollection, normalizeTag, Thought } from "../types/garden";

export function useCategories(
  thoughts: Thought[],
  setThoughts: React.Dispatch<React.SetStateAction<Thought[]>>
) {
  const [savedCategories, setSavedCategories] = useState<GardenCollection[]>([]);
  const [manualCategory, setManualCategory] = useState<string>("auto");
  const [activeTagFilter, setActiveTagFilter] = useState<string>("all");

  const allCategories = useMemo(() => {
    const map = new Map<string, GardenCollection>();
    for (const c of savedCategories) {
      const clean = normalizeTag(c.name);
      if (clean) map.set(clean, { id: c.id, name: clean, description: c.description || "" });
    }
    for (const t of thoughts) {
      const clean = normalizeTag(t.collection || "general") || "general";
      if (!map.has(clean)) map.set(clean, { name: clean, description: "" });
    }
    return Array.from(map.values());
  }, [savedCategories, thoughts]);

  const gardenTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of thoughts) {
      if (t.image_url) continue;
      const tag = normalizeTag(t.collection || "general") || "general";
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [thoughts]);

  const ensureCategoryExists = async (name: string, description = "") => {
    const clean = normalizeTag(name);
    if (!clean || allCategories.some((c) => c.name === clean)) return;
    const created = await createCollectionRecord(clean, description);
    if (created) {
      setSavedCategories((prev) => [...prev, created]);
    } else {
      setSavedCategories((prev) => [...prev, { name: clean, description }]);
    }
  };

  const consolidateTagsWithAI = async (
    loadedThoughts: Thought[],
    loadedCols: GardenCollection[]
  ) => {
    if (sessionStorage.getItem("tg_tags_consolidated_v1")) return;
    const cats = Array.from(
      new Map(
        [
          ...loadedCols.map((c) => normalizeTag(c.name)),
          ...loadedThoughts.map((t) => normalizeTag(t.collection || "general")),
        ]
          .filter(Boolean)
          .map((name) => [name, { name }])
      ).values()
    );
    if (cats.length < 2) return;

    try {
      const renames = await requestTagConsolidation(cats);
      sessionStorage.setItem("tg_tags_consolidated_v1", "1");
      if (!renames || Object.keys(renames).length === 0) return;

      const affected = loadedThoughts.filter((t) => {
        const current = normalizeTag(t.collection || "general");
        return Boolean(renames[current]);
      });
      if (affected.length === 0) return;

      setThoughts((prev) =>
        prev.map((t) => {
          const current = normalizeTag(t.collection || "general");
          const nextTag = renames[current];
          return nextTag ? { ...t, collection: nextTag } : t;
        })
      );

      for (const t of affected) {
        const current = normalizeTag(t.collection || "general");
        const nextTag = renames[current];
        if (nextTag) {
          await updateThoughtRecord(t.id, { collection: nextTag });
        }
      }
    } catch {
      // silent background cleanup
    }
  };

  return {
    savedCategories,
    setSavedCategories,
    manualCategory,
    setManualCategory,
    activeTagFilter,
    setActiveTagFilter,
    allCategories,
    gardenTags,
    ensureCategoryExists,
    consolidateTagsWithAI,
  };
}