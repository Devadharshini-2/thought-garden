"use client";

import { useVoice } from "./useVoice";
import { useEffect, useRef, useState } from "react";
import { extract, upload, removeImage, signImages } from "../services/images";
import {
  deleteThoughtRecord,
  fetchGardenData,
  insertThoughtRecord,
  saveEdit,
  patchThought,
} from "../services/thoughtService";
import { organize, indexNote } from "../services/aiService";
import {
  GardenCategory,
  GardenCollection,
  normalizeTag,
  RootConnection,
  Thought,
} from "../types/garden";

interface UseThoughtsParams {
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
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
}

export function useThoughts({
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
  const [editCategory, setEditCategory] = useState("general");
  const [editCollectionIds, setEditCollectionIds] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadGarden = async () => {
      const {
        thoughts: thoughtsData,
        categories: catsData,
        collections: colsData,
      } = await fetchGardenData();
      if (cancelled) return;
      setThoughts(thoughtsData);
      setSavedCategories(catsData);
      setSavedCollections(colsData);
      setIsLoading(false);
      for (const t of thoughtsData
        .filter((t) => !t.indexed && !t.merged_into)
        .slice(0, 10)) {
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
  }, [setThoughts, setSavedCategories, setSavedCollections]);

  const busy = useRef(false);
  async function perform(action: () => Promise<void>) {
    if (busy.current || isLoading) {
      alert("Please wait for the current operation.");
      return;
    }
    busy.current = true;
    setIsSaving(true);
    try {
      await action();
    } catch {
      alert("Could not save changes. Check your connection and try again.");
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  }

  async function plant(
    content: string,
    categoryName = manualCategory,
    image?: string,
  ) {
    const info = await organize(content, thoughts, allCategories, "", !!image);
    const { data, errorMessage } = await insertThoughtRecord({
      content,
      categoryName:
        categoryName === "auto" ? info.tag || "general" : categoryName,
      roots: info.roots,
      merged_into: info.merged_into,
      image_url: image,
      extracted_text: image ? content : undefined,
    });
    if (!data) throw new Error(errorMessage);
    if (image) await signImages([data]);
    setThoughts((prev) => [data, ...prev]);
    if (!data.merged_into) void indexNote(data, info.vec);
    setRootConnections(resolveRoots(data));
    setRoutingNotice(
      data.merged_into
        ? "Merged · restore under merged originals"
        : "Saved to " + data.collection,
    );
    setTimeout(() => setRoutingNotice(null), 4500);
  }

  function resolveRoots(note: Thought): RootConnection[] {
    return (note.roots ?? []).flatMap((r) => {
      const thought = thoughts.find(
        (t) => t.id === r.id && !t.merged_into && t.revision === r.revision,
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
  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (
      !/^image\/(jpeg|png|webp|bmp)$/.test(file.type) ||
      file.size > 10 * 1024 * 1024
    )
      return alert("Choose a PNG, JPEG, BMP or WebP under 10 MB.");
    return perform(async () => {
      setIsExtracting(true);
      try {
        const text = await extract(file).catch(() => "");
        if (
          !text &&
          !confirm(
            "No readable text. Save the original image and add text in the editor?",
          )
        )
          return;
        const path = await upload(file);
        try {
          await plant(
            text || "Image without readable text",
            manualCategory,
            path,
          );
        } catch (error) {
          await removeImage(path);
          throw error;
        }
        setActiveTab("images.");
      } finally {
        setIsExtracting(false);
      }
    });
  }
  function undoMerge(id: string) {
    return perform(async () => {
      await patchThought(id, { merged_into: null });
      const original = thoughts.find((t) => t.id === id);
      if (original && !original.indexed) void indexNote(original);
      setThoughts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, merged_into: null } : t)),
      );
    });
  }
  function saveGenerated(text: string) {
    return perform(async () => {
      await plant(text, "auto");
      setActiveTab("home.");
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

  function handleSaveAsSeparateTextNote() {
    return perform(async () => {
      if (!editContent.trim()) return;
      await plant(editContent.trim(), "auto");
      setEditingThought(null);
      setActiveTab("garden.");
    });
  }

  function toggleFavourite(e: React.MouseEvent, thought: Thought) {
    e.stopPropagation();
    return perform(async () => {
      const change = { is_favourite: !thought.is_favourite };
      await patchThought(thought.id, change);
      setThoughts((prev) =>
        prev.map((t) => (t.id === thought.id ? { ...t, ...change } : t)),
      );
    });
  }

  function deleteThought(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    return perform(async () => {
      await deleteThoughtRecord(id);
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
    setEditCategory(thought.category?.name || thought.collection || "general");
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
            !!editingThought.image_url,
          )
        : null;
      const auto =
        info?.tag && editCategory === editingThought.collection
          ? info.tag
          : editCategory;
      const updated = await saveEdit(
        { ...editingThought, content: editContent },
        normalizeTag(auto) || "general",
        editCollectionIds,
      );
      if (info) {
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
    editCategory,
    setEditCategory,
    editCollectionIds,
    toggleEditCollection,
    handleCreateAndAssignCollection,
    fileInputRef,
    handleSaveThought,
    handleImageUpload,

    handleSaveAsSeparateTextNote,
    toggleFavourite,
    deleteThought,
    openEditModal,
    handleCheckModalConnections,
    handleUpdateThought,
    handleVoiceInput,
  };
}
