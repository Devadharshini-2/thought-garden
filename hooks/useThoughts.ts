"use client";

import { useEffect, useRef, useState } from "react";
import { createWorker, PSM } from "tesseract.js";
import {
  deleteThoughtRecord,
  fetchGardenData,
  insertThoughtRecord,
  setThoughtCollections,
  updateThoughtRecord,
  uploadThoughtImage,
} from "../services/thoughtService";
import {
  requestAutoTag,
  requestGatheredSeeds,
  requestRootConnections,
} from "../services/aiService";
import {
  GardenCategory,
  GardenCollection,
  GatheredSeed,
  normalizeTag,
  RootConnection,
  Thought,
} from "../types/garden";

interface UseThoughtsParams {
  manualCategory: string;
  allCategories: GardenCategory[];
  savedCollections: GardenCollection[];
  setSavedCategories: React.Dispatch<React.SetStateAction<GardenCategory[]>>;
  setSavedCollections: React.Dispatch<React.SetStateAction<GardenCollection[]>>;
  ensureCategoryExists: (name: string, description?: string) => Promise<void>;
  createCollection: (name: string, description?: string) => Promise<GardenCollection | null>;
  consolidateTagsWithAI: (
    loadedThoughts: Thought[],
    loadedCats: GardenCategory[]
  ) => Promise<void>;
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
}

export function useThoughts({
  manualCategory,
  allCategories,
  savedCollections,
  setSavedCategories,
  setSavedCollections,
  ensureCategoryExists,
  createCollection,
  consolidateTagsWithAI,
  setActiveTab,
}: UseThoughtsParams) {
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [thoughtText, setThoughtText] = useState("");
  const [routingNotice, setRoutingNotice] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const [rootConnections, setRootConnections] = useState<RootConnection[]>([]);
  const [modalConnections, setModalConnections] = useState<RootConnection[]>([]);
  const [isCheckingModalLinks, setIsCheckingModalLinks] = useState(false);

  const [wbTopic, setWbTopic] = useState("");
  const [wbGathered, setWbGathered] = useState<GatheredSeed[]>([]);
  const [wbHasSearched, setWbHasSearched] = useState(false);
  const [isGathering, setIsGathering] = useState(false);

  const [editingThought, setEditingThought] = useState<Thought | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState("general");
  const [editCollectionIds, setEditCollectionIds] = useState<string[]>([]);

  const [pendingDuplicate, setPendingDuplicate] = useState<{
    text: string;
    tag: string;
    notice: string;
    reason: string;
    matchedThought?: Thought;
    imageUrl?: string;
    existingPool: Thought[];
  } | null>(null);

  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loadGarden = async () => {
      const {
        thoughts: thoughtsData,
        categories: catsData,
        collections: colsData,
      } = await fetchGardenData();
      setThoughts(thoughtsData);
      setSavedCategories(catsData);
      setSavedCollections(colsData);
      setIsLoading(false);
      await consolidateTagsWithAI(thoughtsData, catsData);
    };
    loadGarden();
  }, []);

  const fetchRootConnections = async (
    seedText: string,
    archivePool: Thought[]
  ): Promise<RootConnection[]> => {
    const byId = new Map(archivePool.map((t) => [String(t.id).trim(), t]));
    return requestRootConnections(seedText, archivePool, byId);
  };

  const resolveCategory = async (
    content: string
  ): Promise<{
    tag: string;
    notice: string;
    isDuplicate: boolean;
    duplicateReason: string;
    matchedThought?: Thought;
  }> => {
    if (manualCategory !== "auto") {
      const cleanManual = normalizeTag(manualCategory) || "general";
      return {
        tag: cleanManual,
        notice: `Saved to ${cleanManual}`,
        isDuplicate: false,
        duplicateReason: "",
      };
    }
    try {
      const json = await requestAutoTag({
        content,
        existingCategories: allCategories.map((c) => ({
          name: c.name,
          description: c.description || "",
        })),
        existingThoughts: thoughts.map((t) => ({
          id: t.id,
          content: t.content,
        })),
      });
      if (!json) {
        return { tag: "general", notice: "Saved to general", isDuplicate: false, duplicateReason: "" };
      }
      const tag = normalizeTag(json.tag || "") || "general";
      if (json.isNew) await ensureCategoryExists(tag);
      const matchedThought = json.duplicate?.matchedId
        ? thoughts.find((t) => String(t.id) === String(json.duplicate?.matchedId))
        : undefined;

      return {
        tag,
        notice: json.reason ? `${json.reason} (${tag})` : `Routed to ${tag}`,
        isDuplicate: Boolean(json.duplicate?.isDuplicate),
        duplicateReason: json.duplicate?.reason || "Similar note already exists",
        matchedThought,
      };
    } catch {
      return { tag: "general", notice: "Saved to general", isDuplicate: false, duplicateReason: "" };
    }
  };

  const commitThoughtToGarden = async (params: {
    text: string;
    tag: string;
    notice: string;
    existingPool: Thought[];
    imageUrl?: string;
  }) => {
    const { data, errorMessage } = await insertThoughtRecord({
      content: params.text,
      categoryName: params.tag,
      is_favourite: false,
      image_url: params.imageUrl,
      extracted_text: params.imageUrl ? params.text : undefined,
    });

    if (errorMessage) {
      alert("Database Error: " + errorMessage);
      return;
    }
    if (data) {
      if (data.category) {
        setSavedCategories((prev) =>
          prev.some((c) => c.name === data.category!.name) ? prev : [...prev, data.category!]
        );
      }
      setThoughts((prev) => [data, ...prev]);
      if (!params.imageUrl) setThoughtText("");
      setRoutingNotice(params.notice);
      setTimeout(() => setRoutingNotice(null), 4500);
      if (params.imageUrl) setActiveTab("images.");
      setRootConnections(await fetchRootConnections(params.text, params.existingPool));
    }
  };

  const handleSaveThought = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thoughtText.trim() || isSaving) return;
    const textToSave = thoughtText.trim();
    const existingPool = [...thoughts];
    setIsSaving(true);
    try {
      const { tag, notice, isDuplicate, duplicateReason, matchedThought } =
        await resolveCategory(textToSave);

      if (isDuplicate) {
        setPendingDuplicate({
          text: textToSave,
          tag,
          notice,
          reason: duplicateReason,
          matchedThought,
          existingPool,
        });
        return;
      }

      await commitThoughtToGarden({ text: textToSave, tag, notice, existingPool });
    } finally {
      setIsSaving(false);
    }
  };

  const preprocessImageForOCR = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = 2;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        let totalBrightness = 0;
        for (let i = 0; i < data.length; i += 4) {
          totalBrightness += (data[i] + data[i + 1] + data[i + 2]) / 3;
        }
        const isDarkTheme = totalBrightness / (data.length / 4) < 128;

        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const val = isDarkTheme ? (gray > 145 ? 0 : 255) : gray < 140 ? 0 : 255;
          data[i] = val;
          data[i + 1] = val;
          data[i + 2] = val;
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = URL.createObjectURL(file);
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const existingPool = [...thoughts];
    setIsExtracting(true);
    try {
      const { publicUrl, errorMessage } = await uploadThoughtImage(file);
      if (errorMessage || !publicUrl) {
        alert("Image Upload Error: " + (errorMessage || "Upload failed"));
        return;
      }

      const processedDataUrl = await preprocessImageForOCR(file);
      const worker = await createWorker("eng");
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const ret = await worker.recognize(processedDataUrl);
      await worker.terminate();

      const cleanedExtracted =
        ret.data.text
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.replace(/[^a-zA-Z0-9]/g, "").length >= 3)
          .join("\n") || "(No readable text detected in this image)";

      const { tag, notice, isDuplicate, duplicateReason, matchedThought } =
        await resolveCategory(cleanedExtracted);

      if (isDuplicate) {
        setPendingDuplicate({
          text: cleanedExtracted,
          tag,
          notice,
          reason: duplicateReason,
          matchedThought,
          imageUrl: publicUrl,
          existingPool,
        });
        return;
      }

      await commitThoughtToGarden({
        text: cleanedExtracted,
        tag,
        notice,
        existingPool,
        imageUrl: publicUrl,
      });
    } catch {
      alert("Could not extract text from this image.");
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleGatherSeeds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wbTopic.trim() || isGathering) return;
    setIsGathering(true);
    setWbHasSearched(true);

    const controller = new AbortController();
    const clientTimer = setTimeout(() => controller.abort(), 12000);

    try {
      const matchList = await requestGatheredSeeds(
        wbTopic.trim(),
        thoughts,
        controller.signal
      );
      const byId = new Map(thoughts.map((t) => [String(t.id).trim(), t]));
      const gathered: GatheredSeed[] = [];
      for (const m of matchList) {
        const found = byId.get(String(m.id).trim());
        if (found) {
          gathered.push({
            thought: found,
            relevance: m.relevance || "Related by meaning.",
            selected: true,
          });
        }
      }
      setWbGathered(gathered);
    } catch {
      setWbGathered([]);
    } finally {
      clearTimeout(clientTimer);
      setIsGathering(false);
    }
  };

  const handleSaveAsSeparateTextNote = async () => {
    if (!editContent.trim()) return;
    const { tag } = await resolveCategory(editContent);
    const { data, errorMessage } = await insertThoughtRecord({
      content: editContent,
      is_favourite: false,
      categoryName: tag,
    });
    if (!errorMessage && data) {
      setThoughts((prev) => [data, ...prev]);
      setEditingThought(null);
      setActiveTab("garden.");
    }
  };

  const toggleFavourite = async (e: React.MouseEvent, thought: Thought) => {
    e.stopPropagation();
    const updatedValue = !thought.is_favourite;
    setThoughts(
      thoughts.map((t) => (t.id === thought.id ? { ...t, is_favourite: updatedValue } : t))
    );
    await updateThoughtRecord(thought.id, { is_favourite: updatedValue });
  };

  const deleteThought = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setThoughts(thoughts.filter((t) => t.id !== id));
    await deleteThoughtRecord(id);
  };

  const openEditModal = (thought: Thought) => {
    setEditingThought(thought);
    setEditContent(thought.content);
    setEditCategory(thought.category?.name || thought.collection || "general");
    setEditCollectionIds((thought.collections || []).map((c) => c.id));
    setModalConnections([]);
  };

  const toggleEditCollection = (collectionId: string) => {
    setEditCollectionIds((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId]
    );
  };

  const handleCreateAndAssignCollection = async (name: string) => {
    const created = await createCollection(name);
    if (created) {
      setEditCollectionIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
    }
  };

  const handleCheckModalConnections = async () => {
    if (!editingThought || isCheckingModalLinks) return;
    setIsCheckingModalLinks(true);
    try {
      const otherThoughts = thoughts.filter((t) => t.id !== editingThought.id);
      setModalConnections(await fetchRootConnections(editContent, otherThoughts));
    } finally {
      setIsCheckingModalLinks(false);
    }
  };

  const handleUpdateThought = async () => {
    if (!editingThought || !editContent.trim()) return;
    const updatedText = editContent;
    const updatedCategoryName = normalizeTag(editCategory || "general") || "general";
    const idToUpdate = editingThought.id;
    const selectedIds = [...editCollectionIds];

    await ensureCategoryExists(updatedCategoryName);
    const resolvedCategory = await updateThoughtRecord(idToUpdate, {
      content: updatedText,
      categoryName: updatedCategoryName,
    });
    await setThoughtCollections(idToUpdate, selectedIds);

    const assignedCollections = savedCollections.filter((c) => selectedIds.includes(c.id));

    setThoughts(
      thoughts.map((t) =>
        t.id === idToUpdate
          ? {
              ...t,
              content: updatedText,
              collection: updatedCategoryName,
              category_id: resolvedCategory?.id ?? t.category_id,
              category: resolvedCategory ?? { name: updatedCategoryName },
              collections: assignedCollections,
            }
          : t
      )
    );
    setEditingThought(null);
  };

  const handleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecognition =
      (
        window as unknown as {
          SpeechRecognition?: new () => any;
          webkitSpeechRecognition?: new () => any;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice typing works best in Chrome or Edge!");
      return;
    }
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onresult = (event: any) => {
      let finalTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
      }
      let cleaned = finalTranscript.trim();
      if (cleaned) {
        cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
        if (!/[.!?]$/.test(cleaned)) {
          const questionPattern =
            /^(what|why|how|when|where|who|whom|whose|which|is|are|am|was|were|can|could|do|does|did|will|would|shall|should|have|has|had)\b/i;
          cleaned += questionPattern.test(cleaned) ? "?" : ".";
        }
        setThoughtText((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
      }
    };
    recognition.start();
  };

  return {
    thoughts,
    setThoughts,
    isLoading,
    isSaving,
    setIsSaving,
    isExtracting,
    thoughtText,
    setThoughtText,
    routingNotice,
    isListening,
    rootConnections,
    setRootConnections,
    modalConnections,
    isCheckingModalLinks,
    wbTopic,
    setWbTopic,
    wbGathered,
    wbHasSearched,
    isGathering,
    editingThought,
    setEditingThought,
    editContent,
    setEditContent,
    editCategory,
    setEditCategory,
    editCollectionIds,
    toggleEditCollection,
    handleCreateAndAssignCollection,
    pendingDuplicate,
    setPendingDuplicate,
    fileInputRef,
    commitThoughtToGarden,
    handleSaveThought,
    handleImageUpload,
    handleGatherSeeds,
    handleSaveAsSeparateTextNote,
    toggleFavourite,
    deleteThought,
    openEditModal,
    handleCheckModalConnections,
    handleUpdateThought,
    handleVoiceInput,
  };
}