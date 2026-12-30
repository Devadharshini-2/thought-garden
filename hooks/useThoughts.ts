"use client";

import { useVoice } from "./useVoice";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  readOriginal,
  removeImage,
  ImageSaveError,
  imageFailure,
} from "../services/images";
import {
  fetchGroups,
  manageGroup,
  assignGroup,
  deleteThoughtRecord,
  fetchGardenData,
  insertThoughtRecord,
  storeOriginal,
  saveEdit,
  patchThought,
} from "../services/thoughtService";
import { classifyBatch, organize, indexNote } from "../services/aiService";
import {
  CategoryGroup,
  GardenCategory,
  GardenCollection,
  normalizeTag,
  RootConnection,
  Thought,
} from "../types/garden";

interface UseThoughtsParams {
  quick?: boolean;
  thoughts: Thought[];
  setThoughts: React.Dispatch<React.SetStateAction<Thought[]>>;
  manualCategory: string;
  allCategories: GardenCategory[];
  savedCollections: GardenCollection[];
  setSavedCategories: React.Dispatch<React.SetStateAction<GardenCategory[]>>;
  setSavedCollections: React.Dispatch<React.SetStateAction<GardenCollection[]>>;
  createCollection: (
    name: string,
    description?: string,
  ) => Promise<GardenCollection | null>;
  setActiveTab: (tab: string) => void;
}

export function useThoughts({
  quick = false,
  thoughts,
  setThoughts,
  manualCategory,
  allCategories,
  savedCollections,
  setSavedCategories,
  setSavedCollections,
  createCollection,
  setActiveTab,
}: UseThoughtsParams) {
  const [registry, setRegistry] = useState<CategoryGroup[]>([]);
  const [version, refresh] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [thoughtText, setThoughtText] = useState("");
  const [routingNotice, setRoutingNotice] = useState<string | null>(null);
  const { isListening, handleVoiceInput } = useVoice(setThoughtText);

  const [rootConnections, setRootConnections] = useState<RootConnection[]>([]);
  const [modalConnections, setModalConnections] = useState<RootConnection[]>(
    [],
  );
  const [isCheckingModalLinks, setIsCheckingModalLinks] = useState(false);

  const [editingThought, setEditingThought] = useState<Thought | null>(null);
  const [editContent, setEditContent] = useState("");

  const [editCollectionIds, setEditCollectionIds] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const grouping = useRef(new Set<string>());
  const regroup = useCallback(
    async function regroup(
      batch: Thought[],
      pool: Thought[],
      groups: CategoryGroup[],
      categories: GardenCategory[],
      cancelled: () => boolean,
    ) {
      const entries = batch.filter((t) => !grouping.current.has(t.id));
      if (!entries.length) return 0;
      entries.forEach((t) => grouping.current.add(t.id));
      let count = 0;
      try {
        const decisions = await classifyBatch(
          entries,
          pool.filter((t) => !t.image_url && !t.merged_into),
          groups,
          categories,
        );
        for (const { t, title } of decisions) {
          if (cancelled()) break;
          const fields = await assignGroup(t, title, false);
          if (!fields) continue;
          if (fields.group_title) count++;
          setThoughts((prev) =>
            prev.map((n) =>
              n.id === t.id &&
              n.revision === t.revision &&
              !n.group_manual &&
              !n.group_title
                ? { ...n, ...fields }
                : n,
            ),
          );
        }
        return count;
      } finally {
        entries.forEach((t) => grouping.current.delete(t.id));
      }
    },
    [setThoughts],
  );
  function retryGrouping(batch: Thought[]) {
    return perform(async () => {
      const count = await regroup(
        batch
          .filter(
            (t) =>
              !t.group_title &&
              !t.group_manual &&
              !t.image_url &&
              !t.merged_into,
          )
          .slice(0, 5),
        thoughts,
        registry,
        allCategories,
        () => false,
      );
      setRoutingNotice(
        count
          ? "Organized " + count + " thoughts"
          : "No confident matches or AI unavailable. Try again later.",
      );
    });
  }
  useEffect(() => {
    let cancelled = false;
    const loadGarden = async () => {
      const {
        thoughts: thoughtsData,
        categories: catsData,
        collections: colsData,
      } = await fetchGardenData(quick);
      const groups = await fetchGroups();
      if (cancelled) return;
      setRegistry(groups);
      setThoughts(thoughtsData);
      setSavedCategories(catsData);
      setSavedCollections(colsData);
      setIsLoading(false);
      if (quick) return;
      const pending = thoughtsData.filter(
        (t) =>
          !t.image_url &&
          !t.merged_into &&
          !t.group_manual &&
          t.group_title === null,
      );
      void regroup(
        pending.slice(0, 5),
        thoughtsData,
        groups,
        catsData,
        () => cancelled,
      ).catch(() => console.warn("Grouping paused"));
      for (const t of thoughtsData
        .filter((t) => !t.image_url && !t.indexed && !t.merged_into)
        .slice(0, 8)) {
        if (cancelled || !(await indexNote(t))) break;
      }
    };
    loadGarden().catch(() => {
      if (cancelled) return;
      setIsLoading(false);
      alert("Could not load garden. Check your connection and reload.");
    });
    return () => {
      cancelled = true;
    };
  }, [
    quick,
    version,
    regroup,
    setThoughts,
    setSavedCategories,
    setSavedCollections,
  ]);

  const busy = useRef(false);
  async function perform(action: () => Promise<void>) {
    if (busy.current || isLoading) {
      alert("Please wait for the current operation.");
      return false;
    }
    busy.current = true;
    setIsSaving(true);
    try {
      await action();
      return true;
    } catch (error) {
      alert(
        error instanceof ImageSaveError
          ? error.message
          : "Could not save changes. Check the category name or connection and try again.",
      );
      return false;
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  }

  async function plant(
    content: string,
    categoryName = manualCategory,
    {
      sourceImageId,
      captureId,
      evolvedFrom,
    }: {
      sourceImageId?: string;
      captureId?: string;
      evolvedFrom?: string;
    } = {},
  ) {
    const info = await organize(
      content,
      thoughts,
      allCategories,
      "",
      registry,
      !!categoryName,
    ).catch(() => ({
      tag: "",
      roots: [],
      vec: null,
      merged_into: null,
      group_title: null,
    }));
    const { data, errorMessage } = await insertThoughtRecord({
      content,
      source_image_id: sourceImageId,
      capture_id: captureId,
      evolved_from: evolvedFrom,
      group_title: categoryName || info.group_title,
      group_manual: !!categoryName,
      categoryName: info.tag || "general",
      roots: info.roots,
      merged_into: evolvedFrom || sourceImageId ? null : info.merged_into,
    });
    if (!data) throw new Error(errorMessage);

    setThoughts((prev) => [data, ...prev]);
    if (!data.merged_into) void indexNote(data, info.vec);
    setRootConnections(resolveRoots(data));
    setRoutingNotice(
      data.merged_into
        ? "Merged · undo in garden"
        : data.group_title
          ? "Saved to " + data.group_title
          : "Saved · choose a category in Needs organization",
    );
    setTimeout(() => setRoutingNotice(null), 4500);
    return data;
  }

  function resolveRoots(note: Thought): RootConnection[] {
    return (note.roots ?? []).flatMap((r) => {
      const thought = thoughts.find(
        (t) =>
          t.id === r.id &&
          !t.image_url &&
          !t.merged_into &&
          t.revision === r.revision,
      );
      return thought ? [{ thought, linkReason: r.reason }] : [];
    });
  }
  async function handleCheckModalConnections() {
    if (!editingThought || isCheckingModalLinks) return;
    if (
      editContent === editingThought.content &&
      resolveRoots(editingThought).length
    ) {
      setModalConnections(resolveRoots(editingThought));
      return;
    }
    setIsCheckingModalLinks(true);
    try {
      const info = await organize(
        editContent,
        thoughts,
        allCategories,
        editingThought.id,
        registry,
        true,
      );
      const links = resolveRoots({ ...editingThought, roots: info.roots });
      setModalConnections(links);
      if (!links.length)
        alert("No strong connections found or AI unavailable.");
      else if (editContent === editingThought.content) {
        await patchThought(editingThought.id, { roots: info.roots });
        setThoughts((prev) =>
          prev.map((t) =>
            t.id === editingThought.id ? { ...t, roots: info.roots } : t,
          ),
        );
      }
    } catch {
      alert("Could not store connections.");
    } finally {
      setIsCheckingModalLinks(false);
    }
  }
  async function recognize(image: Thought, file: Blob, category: string) {
    try {
      const { extract } = await import("../services/ocr");
      const text = await extract(file);
      if (!text) {
        alert("Image saved. No readable text found. Retry OCR in Gallery.");
        return;
      }
      const note = await plant(text, category, {
        sourceImageId: String(image.id),
      });
      setActiveTab("garden.");
      if (!quick && !note.merged_into) openEditModal(note);
    } catch {
      alert(
        "Image saved. Could not finish the text note. Retry OCR in Gallery.",
      );
    }
  }
  function retryImage(image: Thought) {
    return perform(async () => {
      setIsExtracting(true);
      try {
        await recognize(image, await readOriginal(image.image_path!), "");
      } finally {
        setIsExtracting(false);
      }
    });
  }
  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) return saveImage(file);
  }
  function saveImage(file: File, knownFingerprint?: string) {
    if (
      !/^image\/(jpeg|png|webp|bmp)$/.test(file.type) ||
      file.size > 10 * 1024 * 1024
    )
      return alert("Choose a PNG, JPEG, BMP or WebP under 10 MB.");
    return perform(async () => {
      setIsExtracting(true);
      try {
        const fingerprint =
          knownFingerprint ??
          Array.from(
            new Uint8Array(
              await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
            ),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
        const existing = thoughts.find(
          (t) => t.image_fingerprint === fingerprint,
        );
        const image = existing ?? (await storeOriginal(file, fingerprint));
        if (!existing) setThoughts((prev) => [image, ...prev]);
        setActiveTab("images.");
        if (!thoughts.some((t) => t.source_image_id === String(image.id)))
          await recognize(image, file, manualCategory);
      } catch (error) {
        throw error instanceof ImageSaveError
          ? error
          : imageFailure("Could not process the image", error);
      } finally {
        setIsExtracting(false);
      }
    });
  }
  function manage(operation: string, original: string[], destination: string) {
    return perform(async () => {
      await manageGroup(operation, original, destination);
      setIsLoading(true);
      refresh((n) => n + 1);
    });
  }
  function moveEntry(t: Thought, title: string) {
    return perform(async () => {
      const fields = await assignGroup(t, title, true);
      if (!fields) throw Error("Stale entry");
      rememberCategory(t.group_title);
      setThoughts((prev) =>
        prev.map((n) => (n.id === t.id ? { ...n, ...fields } : n)),
      );
    });
  }
  function undoMerge(id: string) {
    return perform(async () => {
      const original = thoughts.find((t) => t.id === id);
      const restored =
        original?.group_title === undefined
          ? { merged_into: null }
          : { merged_into: null, group_title: "", group_manual: true };
      await patchThought(id, restored);
      if (original && !original.indexed) void indexNote(original);
      setThoughts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...restored } : t)),
      );
    });
  }
  function saveGenerated(text: string) {
    return perform(async () => {
      await plant(text, "");
    });
  }
  function handleSaveThought(e: React.FormEvent) {
    e.preventDefault();
    if (thoughtText.trim())
      return perform(async () => {
        await plant(thoughtText.trim());
        setThoughtText((prev) => (prev === thoughtText ? "" : prev));
      });
  }

  function rememberCategory(title: Thought["group_title"]) {
    if (title)
      setRegistry((groups) =>
        groups.some((g) => g.title === title)
          ? groups
          : [...groups, { title, aliases: [] }],
      );
  }
  function toggleFlag(t: Thought, field: "is_pinned" | "is_favourite") {
    return perform(async () => {
      const change = { [field]: !t[field] };
      await patchThought(t.id, change);
      setThoughts((prev) =>
        prev.map((n) => (n.id === t.id ? { ...n, ...change } : n)),
      );
    });
  }
  function togglePin(t: Thought) {
    return toggleFlag(t, "is_pinned");
  }
  function toggleFavourite(e: React.MouseEvent, t: Thought) {
    e.stopPropagation();
    return toggleFlag(t, "is_favourite");
  }

  function deleteThought(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    return perform(async () => {
      const title = thoughts.find((t) => t.id === id)?.group_title;
      await deleteThoughtRecord(id);
      rememberCategory(title);
      setThoughts((prev) =>
        prev
          .filter((t) => t.id !== id)
          .map((t) =>
            t.merged_into === String(id) ? { ...t, merged_into: null } : t,
          ),
      );
      setRootConnections([]);
      const path = thoughts.find((t) => t.id === id)?.image_path;
      if (path && !thoughts.some((t) => t.id !== id && t.image_path === path))
        await removeImage(path);
    });
  }

  const openEditModal = (thought: Thought) => {
    setEditingThought(thought);
    setEditContent(thought.content);

    setEditCollectionIds((thought.collections || []).map((c) => c.id));
    setModalConnections(resolveRoots(thought));
  };

  const toggleEditCollection = (collectionId: string) => {
    setEditCollectionIds((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId],
    );
  };

  const handleCreateAndAssignCollection = async (name: string) => {
    const created = await createCollection(name).catch(() => {
      alert("Could not create collection.");
      return null;
    });
    if (created) {
      setEditCollectionIds((prev) =>
        prev.includes(created.id) ? prev : [...prev, created.id],
      );
    }
  };

  function handleUpdateThought() {
    if (!editingThought || !editContent.trim()) return;
    return perform(async () => {
      const changed = editingThought.content !== editContent;
      const info = changed
        ? await organize(
            editContent,
            thoughts,
            allCategories,
            editingThought.id,
            registry,
            !!editingThought.group_manual,
          )
        : null;
      const auto = info?.tag || editingThought.collection || "general";
      const updated = await saveEdit(
        { ...editingThought, content: editContent },
        normalizeTag(auto) || "general",
        editCollectionIds,
      );
      if (info) {
        if (!updated.group_manual) updated.group_title = null;
        updated.revision++;
        updated.indexed = false;
        updated.roots = info.roots;
        updated.merged_into = info.merged_into;
        try {
          await patchThought(updated.id, {
            roots: info.roots,
            merged_into: info.merged_into,
          });
        } catch {
          updated.roots = null;
          updated.merged_into = null;
          alert("Saved text, but not AI metadata.");
        }
        if (
          !updated.group_manual &&
          !updated.merged_into &&
          info.group_title !== null
        ) {
          const fields = await assignGroup(
            updated,
            info.group_title,
            false,
          ).catch(() => null);
          if (fields) Object.assign(updated, fields);
        }
        void indexNote(updated, info.vec);
        setRootConnections(resolveRoots(updated));
      }
      updated.collections = savedCollections.filter((c) =>
        editCollectionIds.includes(c.id),
      );
      setThoughts((prev) =>
        prev.map((t) =>
          t.id === updated.id
            ? updated
            : changed && t.merged_into === String(updated.id)
              ? { ...t, merged_into: null }
              : t,
        ),
      );
      setEditingThought(null);
    });
  }

  return {
    saveEvolution: (original: Thought, text: string) =>
      perform(async () => {
        await plant(text, "", { evolvedFrom: String(original.id) });
      }),
    saveImage,
    saveCapture: (text: string, id: string) =>
      perform(async () => {
        if (!thoughts.some((t) => t.capture_id === id))
          await plant(text, "", { captureId: id });
      }),
    retryGrouping,
    moveEntry,
    registry,
    manage,
    undoMerge,
    saveGenerated,
    isLoading,
    isSaving,
    isExtracting,
    thoughtText,
    setThoughtText,
    routingNotice,
    isListening,
    rootConnections,
    setRootConnections,
    modalConnections,
    isCheckingModalLinks,

    editingThought,
    setEditingThought,
    editContent,
    setEditContent,

    editCollectionIds,
    toggleEditCollection,
    handleCreateAndAssignCollection,
    fileInputRef,
    handleSaveThought,
    handleImageUpload,

    retryImage,
    togglePin,
    toggleFavourite,
    deleteThought,
    openEditModal,
    handleCheckModalConnections,
    handleUpdateThought,
    handleVoiceInput,
  };
}
