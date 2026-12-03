"use client";

import { useMemo, useState } from "react";
import {
  getOrCreateCategoryRecord,
  getOrCreateCollectionRecord,
  updateThoughtRecord,
} from "../services/thoughtService";
import { requestTagConsolidation } from "../services/aiService";
import { GardenCategory, GardenCollection, normalizeTag, Thought } from "../types/garden";

export function useCategories(
  thoughts: Thought[],
  setThoughts: React.Dispatch<React.SetStateAction<Thought[]>>
) {
  const [savedCategories, setSavedCategories] = useState<GardenCategory[]>([]);
  const [savedCollections, setSavedCollections] = useState<GardenCollection[]>([]);
  const [manualCategory, setManualCategory] = useState<string>("auto");
  const [activeTagFilter, setActiveTagFilter] = useState<string>("all");
  const [activeCollectionFilter, setActiveCollectionFilter] = useState<string>("all");

  const allCategories = useMemo(() => {
    const map = new Map<string, GardenCategory>();
    for (const c of savedCategories) {
      const clean = normalizeTag(c.name);
      if (clean) map.set(clean, { id: c.id, name: clean, description: c.description || "" });
    }
    for (const t of thoughts) {
      const clean = normalizeTag(t.category?.name || t.collection || "general") || "general";
      if (!map.has(clean)) map.set(clean, { id: t.category?.id, name: clean, description: "" });
    }
    return Array.from(map.values());
  }, [savedCategories, thoughts]);

  const gardenTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of thoughts) {
      if (t.image_url) continue;
      const tag = normalizeTag(t.category?.name || t.collection || "general") || "general";
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [thoughts]);

  const gardenCollections = useMemo(() => {
    const counts = new Map<string, { collection: GardenCollection; count: number }>();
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

  const ensureCategoryExists = async (name: string, description = "") => {
    const clean = normalizeTag(name);
    if (!clean || allCategories.some((c) => c.name === clean)) return;
    const created = await getOrCreateCategoryRecord(clean, description);
    if (created) {
      setSavedCategories((prev) =>
        prev.some((c) => c.name === created.name) ? prev : [...prev, created]
      );
    } else {
      setSavedCategories((prev) => [...prev, { name: clean, description }]);
    }
  };

  const createCollection = async (
    name: string,
    description = ""
  ): Promise<GardenCollection | null> => {
    const clean = normalizeTag(name);
    if (!clean) return null;
    const existing = savedCollections.find((c) => normalizeTag(c.name) === clean);
    if (existing) return existing;

    const created = await getOrCreateCollectionRecord(clean, description);
    if (created) {
      setSavedCollections((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
    }
    return created;
  };

  const consolidateTagsWithAI = async (
    loadedThoughts: Thought[],
    loadedCats: GardenCategory[]
  ) => {
    if (sessionStorage.getItem("tg_tags_consolidated_v1")) return;
    const cats = Array.from(
      new Map(
        [
          ...loadedCats.map((c) => normalizeTag(c.name)),
          ...loadedThoughts.map((t) =>
            normalizeTag(t.category?.name || t.collection || "general")
          ),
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
        const current = normalizeTag(t.category?.name || t.collection || "general");
        return Boolean(renames[current]);
      });
      if (affected.length === 0) return;

      const resolvedMap = new Map<string, GardenCategory | null>();
      for (const nextTag of new Set(Object.values(renames))) {
        const catRecord = await getOrCreateCategoryRecord(nextTag);
        resolvedMap.set(nextTag, catRecord);
        if (catRecord) {
          setSavedCategories((prev) =>
            prev.some((c) => c.name === catRecord.name) ? prev : [...prev, catRecord]
          );
        }
      }

      setThoughts((prev) =>
        prev.map((t) => {
          const current = normalizeTag(t.category?.name || t.collection || "general");
          const nextTag = renames[current];
          if (!nextTag) return t;
          const catRecord = resolvedMap.get(nextTag) || { name: nextTag };
          return {
            ...t,
            collection: nextTag,
            category_id: catRecord.id ?? t.category_id,
            category: catRecord,
          };
        })
      );

      for (const t of affected) {
        const current = normalizeTag(t.category?.name || t.collection || "general");
        const nextTag = renames[current];
        if (nextTag) {
          await updateThoughtRecord(t.id, { categoryName: nextTag });
        }
      }
    } catch {
      // silent background cleanup
    }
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
    ensureCategoryExists,
    createCollection,
    consolidateTagsWithAI,
  };
}