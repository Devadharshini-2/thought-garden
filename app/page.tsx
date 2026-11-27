"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { createWorker, PSM } from "tesseract.js";
import { supabase } from "../lib/supabase";

interface Thought {
  id: string;
  content: string;
  created_at: string;
  is_favourite: boolean;
  image_url?: string | null;
  extracted_text?: string | null;
  collection?: string | null;
}

interface GardenCollection {
  id?: string;
  name: string;
  description?: string | null;
}

interface GatheredSeed {
  thought: Thought;
  relevance: string;
  selected: boolean;
}

interface RootConnection {
  thought: Thought;
  linkReason: string;
}

type WeatherMode = "auto" | "sunny" | "golden" | "rainy" | "night";

function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join("-");
}

function FolderVineIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <path d="M5 12 C5 9.5 7 8 9.5 8 L16 8 L19 11 L32.5 11 C34.5 11 36 12.5 36 14.5 L36 30 C36 32 34.5 33.5 32.5 33.5 L8.5 33.5 C6.5 33.5 5 32 5 30 Z" fill="#9A3829" stroke="#000" strokeWidth="2.2" strokeLinejoin="round" />
      <rect x="5" y="13.5" width="31" height="20" rx="4" fill="#C86D51" stroke="#000" strokeWidth="2.2" />
      <path d="M21 9 C27 11, 24 18, 28 21 C33 25, 31 32, 25 35" fill="none" stroke="#4E6E49" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M4 21 C9 20, 11 25, 15 24" fill="none" stroke="#4E6E49" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="25.5" cy="14" r="2" fill="#5E8358" />
      <circle cx="29.5" cy="24" r="2" fill="#5E8358" />
      <circle cx="10" cy="22.5" r="2" fill="#5E8358" />
      <g transform="translate(10, 12)">
        <circle cx="0" cy="0" r="3.2" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.3" fill="#F6C344" />
      </g>
      <g transform="translate(32, 21)">
        <circle cx="0" cy="0" r="3.2" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.3" fill="#F6C344" />
      </g>
      <g transform="translate(17, 29)">
        <circle cx="0" cy="0" r="3" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.2" fill="#F6C344" />
      </g>
    </svg>
  );
}

function LotusMicIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <ellipse cx="12" cy="30" rx="6" ry="3" transform="rotate(-15 12 30)" fill="#76A85E" stroke="#000" strokeWidth="1.8" />
      <ellipse cx="28" cy="30" rx="6" ry="3" transform="rotate(15 28 30)" fill="#76A85E" stroke="#000" strokeWidth="1.8" />
      <path d="M20 29 C11 29, 5 24, 6 19 C11 19, 16 23, 20 29 Z" fill="#F2799B" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C29 29, 35 24, 34 19 C29 19, 24 23, 20 29 Z" fill="#F2799B" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C12 27, 9 19, 12 13 C16 15, 19 21, 20 29 Z" fill="#F89CB6" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C28 27, 31 19, 28 13 C24 15, 21 21, 20 29 Z" fill="#F89CB6" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="15.5" y="7" width="9" height="15" rx="4.5" fill="#C98E55" stroke="#000" strokeWidth="1.9" />
      <line x1="16.5" y1="12" x2="23.5" y2="12" stroke="#5C3A21" strokeWidth="1.2" />
      <line x1="16.5" y1="15.5" x2="23.5" y2="15.5" stroke="#5C3A21" strokeWidth="1.2" />
      <path d="M20 31 C16 28, 16 22, 20 19 C24 22, 24 28, 20 31 Z" fill="#F484A4" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <line x1="20" y1="31" x2="20" y2="36" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function Cloud({ className = "", isNight = false }: { className?: string; isNight?: boolean }) {
  const fill = isNight ? "bg-[#7986CB]/60" : "bg-white";
  return (
    <div className={`absolute w-28 h-10 pointer-events-none animate-cloud-slow transition-opacity ${className}`}>
      <div className={`absolute bottom-0 left-3 w-22 h-7 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-3 left-5 w-10 h-10 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-2 left-12 w-9 h-9 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-[2px] left-4 w-20 h-6 ${fill} rounded-full`} />
      <div className={`absolute bottom-3 left-6 w-8 h-8 ${fill} rounded-full`} />
      <div className={`absolute bottom-2 left-13 w-7 h-7 ${fill} rounded-full`} />
    </div>
  );
}

function Sunflower({ className = "" }: { className?: string }) {
  const petals = [0, 30, 60, 90, 120, 150];
  return (
    <div className={`absolute flex flex-col items-center pointer-events-none animate-sunflower-sway ${className}`}>
      <div className="relative w-14 h-14 flex items-center justify-center">
        {petals.map((deg) => (
          <div key={deg} style={{ transform: `rotate(${deg}deg)` }} className="absolute w-4 h-14 bg-[#F6C344] border-2 border-black rounded-full" />
        ))}
        <div className="relative z-10 w-6 h-6 bg-[#5C3A21] border-2 border-black rounded-full" />
      </div>
      <div className="relative w-2 h-14 bg-[#5E8C4A] border-x-2 border-black -mt-1">
        <div className="absolute top-4 -left-4 w-4 h-2.5 bg-[#76A85E] border-2 border-black rounded-full -rotate-25" />
        <div className="absolute top-7 -right-4 w-4 h-2.5 bg-[#76A85E] border-2 border-black rounded-full rotate-25" />
      </div>
    </div>
  );
}

const FIREFLY_SPOTS = [
  { left: "8%", bottom: "18%", delay: "0s", duration: "6.5s" },
  { left: "16%", bottom: "32%", delay: "1.4s", duration: "8s" },
  { left: "24%", bottom: "14%", delay: "2.7s", duration: "7.2s" },
  { left: "34%", bottom: "26%", delay: "0.8s", duration: "6.8s" },
  { left: "66%", bottom: "24%", delay: "1.9s", duration: "7.6s" },
  { left: "75%", bottom: "15%", delay: "3.1s", duration: "6.4s" },
  { left: "84%", bottom: "30%", delay: "0.5s", duration: "8.2s" },
  { left: "91%", bottom: "20%", delay: "2.2s", duration: "7s" },
  { left: "12%", bottom: "48%", delay: "3.6s", duration: "7.8s" },
  { left: "88%", bottom: "46%", delay: "1.1s", duration: "6.9s" },
  { left: "45%", bottom: "12%", delay: "2.9s", duration: "7.4s" },
  { left: "55%", bottom: "13%", delay: "0.3s", duration: "6.7s" },
];

const STAR_SPOTS = [
  { left: "10%", top: "12%", delay: "0.2s" },
  { left: "22%", top: "8%", delay: "1.5s" },
  { left: "38%", top: "14%", delay: "2.4s" },
  { left: "52%", top: "7%", delay: "0.9s" },
  { left: "68%", top: "11%", delay: "1.8s" },
  { left: "82%", top: "9%", delay: "2.9s" },
  { left: "92%", top: "16%", delay: "0.6s" },
  { left: "15%", top: "24%", delay: "2.1s" },
  { left: "86%", top: "25%", delay: "1.2s" },
];

const RAIN_DROPS = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 4.2 + 2) % 98}%`,
  delay: `${(i * 0.17) % 1.4}s`,
  duration: `${1.05 + (i % 4) * 0.15}s`,
}));

export default function HomePage() {
  const [thoughtText, setThoughtText] = useState("");
  const [manualCategory, setManualCategory] = useState<string>("auto");
  const [routingNotice, setRoutingNotice] = useState<string | null>(null);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("auto");
  const [currentHour, setCurrentHour] = useState<number>(12);
  const [rootConnections, setRootConnections] = useState<RootConnection[]>([]);
  const [modalConnections, setModalConnections] = useState<RootConnection[]>([]);
  const [isCheckingModalLinks, setIsCheckingModalLinks] = useState(false);
  const [savedCategories, setSavedCategories] = useState<GardenCollection[]>([]);
  const [activeTagFilter, setActiveTagFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [wbTopic, setWbTopic] = useState("");
  const [wbGathered, setWbGathered] = useState<GatheredSeed[]>([]);
  const [wbHasSearched, setWbHasSearched] = useState(false);
  const [isGathering, setIsGathering] = useState(false);
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [activeTab, setActiveTab] = useState("home.");
  const [isListening, setIsListening] = useState(false);
  const [editingThought, setEditingThought] = useState<Thought | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCollection, setEditCollection] = useState("general");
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
    const syncHour = () => setCurrentHour(new Date().getHours());
    syncHour();
    const timer = setInterval(syncHour, 60000);
    return () => clearInterval(timer);
  }, []);

  const effectiveWeather: Exclude<WeatherMode, "auto"> = useMemo(() => {
    if (weatherMode !== "auto") return weatherMode;
    if (isExtracting) return "rainy";
    if (currentHour >= 20 || currentHour < 5) return "night";
    if (currentHour >= 16 && currentHour < 20) return "golden";
    return "sunny";
  }, [weatherMode, isExtracting, currentHour]);

  const cycleWeatherMode = () => {
    const order: WeatherMode[] = ["auto", "sunny", "golden", "rainy", "night"];
    setWeatherMode(order[(order.indexOf(weatherMode) + 1) % order.length]);
  };

  const skyGradientClass =
    effectiveWeather === "night"
      ? "from-[#1B2244] via-[#2F3A6E] to-[#4A538A]"
      : effectiveWeather === "golden"
      ? "from-[#F6C6D8] via-[#FCE1BD] to-[#E6D7F5]"
      : effectiveWeather === "rainy"
      ? "from-[#9FB5D6] via-[#B8C7DF] to-[#CFD8EA]"
      : "from-[#B9D0F6] via-[#D3D8F8] to-[#E5E0FA]";

  const grassColorClass =
    effectiveWeather === "night"
      ? "bg-[#5D7A52]"
      : effectiveWeather === "golden"
      ? "bg-[#9EC27E]"
      : "bg-[#A8CC8C]";

  const activeFireflies = useMemo(() => {
    const count =
      effectiveWeather === "night"
        ? Math.min(FIREFLY_SPOTS.length, Math.max(4, thoughts.length))
        : effectiveWeather === "golden"
        ? Math.min(5, Math.max(2, Math.floor(thoughts.length / 2)))
        : 0;
    return FIREFLY_SPOTS.slice(0, count);
  }, [effectiveWeather, thoughts.length]);

  const navItems = [
    { id: "home.", label: "home", icon: "🌻" },
    { id: "garden.", label: "garden", icon: "🌱" },
    { id: "images.", label: "images", icon: "🖼️" },
    { id: "favourites.", label: "favourites", icon: "⭐" },
    { id: "explore.", label: "explore", icon: "✨" },
  ];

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
    const { data, error } = await supabase
      .from("collections")
      .insert([{ name: clean, description }])
      .select()
      .single();
    if (!error && data) setSavedCategories((prev) => [...prev, data]);
    else setSavedCategories((prev) => [...prev, { name: clean, description }]);
  };

  const fetchRootConnections = async (seedText: string, archivePool: Thought[]): Promise<RootConnection[]> => {
    if (!seedText.trim() || archivePool.length === 0) return [];
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seedText,
          archive: archivePool.map((t) => ({
            id: t.id,
            content: t.content,
            collection: t.collection || "general",
            created_at: t.created_at,
          })),
        }),
      });
      if (!res.ok) return [];
      const json = await res.json();
      const byId = new Map(archivePool.map((t) => [String(t.id).trim(), t]));
      return (json.connections || [])
        .map((item: { id: string; linkReason: string }) => {
          const found = byId.get(String(item.id).trim());
          return found ? { thought: found, linkReason: item.linkReason } : null;
        })
        .filter(Boolean) as RootConnection[];
    } catch {
      return [];
    }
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
      const res = await fetch("/api/auto-tag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          existingCategories: allCategories.map((c) => ({
            name: c.name,
            description: c.description || "",
          })),
          existingThoughts: thoughts.map((t) => ({
            id: t.id,
            content: t.content,
          })),
        }),
      });
      if (!res.ok) {
        return { tag: "general", notice: "Saved to general", isDuplicate: false, duplicateReason: "" };
      }
      const json = await res.json();
      const tag = normalizeTag(json.tag || "") || "general";
      if (json.isNew) await ensureCategoryExists(tag);
      const matchedThought = json.duplicate?.matchedId
        ? thoughts.find((t) => String(t.id) === String(json.duplicate.matchedId))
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
      const res = await fetch("/api/auto-tag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consolidateOnly: true,
          existingCategories: cats,
        }),
      });
      sessionStorage.setItem("tg_tags_consolidated_v1", "1");
      if (!res.ok) return;
      const { renames } = (await res.json()) as { renames?: Record<string, string> };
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
          await supabase.from("thoughts").update({ collection: nextTag }).eq("id", t.id);
        }
      }
    } catch {
      // silent background cleanup
    }
  };

  useEffect(() => {
    const loadGarden = async () => {
      const [{ data: thoughtsData }, { data: colsData }] = await Promise.all([
        supabase.from("thoughts").select("*").order("created_at", { ascending: false }),
        supabase.from("collections").select("*").order("created_at", { ascending: true }),
      ]);
      if (thoughtsData) setThoughts(thoughtsData);
      if (colsData) setSavedCategories(colsData);
      setIsLoading(false);
      if (thoughtsData) {
        consolidateTagsWithAI(thoughtsData, colsData || []);
      }
    };
    loadGarden();
  }, []);

  const commitThoughtToGarden = async (params: {
    text: string;
    tag: string;
    notice: string;
    existingPool: Thought[];
    imageUrl?: string;
  }) => {
    const insertPayload: Record<string, unknown> = {
      content: params.text,
      is_favourite: false,
      collection: params.tag,
    };
    if (params.imageUrl) {
      insertPayload.extracted_text = params.text;
      insertPayload.image_url = params.imageUrl;
    }

    const { data, error } = await supabase
      .from("thoughts")
      .insert([insertPayload])
      .select()
      .single();

    if (error) {
      alert("Database Error: " + error.message);
      return;
    }
    if (data) {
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
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("thought-images")
        .upload(fileName, file);
      if (uploadError) {
        alert("Image Upload Error: " + uploadError.message);
        return;
      }
      const { data: publicUrlData } = supabase.storage
        .from("thought-images")
        .getPublicUrl(fileName);
      const publicUrl = publicUrlData.publicUrl;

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
      const res = await fetch("/api/workbench", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          topic: wbTopic.trim(),
          thoughts: thoughts.map((t) => ({
            id: t.id,
            content: t.content,
            collection: t.collection || "general",
            created_at: t.created_at,
          })),
        }),
      });
      const json = await res.json();
      const byId = new Map(thoughts.map((t) => [String(t.id).trim(), t]));
      const gathered: GatheredSeed[] = [];
      for (const m of json.matches || []) {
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
    const { data, error } = await supabase
      .from("thoughts")
      .insert([{ content: editContent, is_favourite: false, collection: tag }])
      .select()
      .single();
    if (!error && data) {
      setThoughts((prev) => [data, ...prev]);
      setEditingThought(null);
      setActiveTab("garden.");
    }
  };

  const toggleFavourite = async (e: React.MouseEvent, thought: Thought) => {
    e.stopPropagation();
    const updatedValue = !thought.is_favourite;
    setThoughts(thoughts.map((t) => (t.id === thought.id ? { ...t, is_favourite: updatedValue } : t)));
    await supabase.from("thoughts").update({ is_favourite: updatedValue }).eq("id", thought.id);
  };

  const deleteThought = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setThoughts(thoughts.filter((t) => t.id !== id));
    await supabase.from("thoughts").delete().eq("id", id);
  };

  const openEditModal = (thought: Thought) => {
    setEditingThought(thought);
    setEditContent(thought.content);
    setEditCollection(thought.collection || "general");
    setModalConnections([]);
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
    const updatedCollection = normalizeTag(editCollection || "general") || "general";
    const idToUpdate = editingThought.id;
    await ensureCategoryExists(updatedCollection);
    setThoughts(
      thoughts.map((t) =>
        t.id === idToUpdate ? { ...t, content: updatedText, collection: updatedCollection } : t
      )
    );
    setEditingThought(null);
    await supabase
      .from("thoughts")
      .update({ content: updatedText, collection: updatedCollection })
      .eq("id", idToUpdate);
  };

  const handleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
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

  const formatTimestamp = (isoString: string) => {
    const date = new Date(isoString);
    return (
      date.toLocaleDateString([], { month: "short", day: "numeric" }) +
      " • " +
      date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  };

  const filteredThoughts = thoughts.filter((t) => {
    const matchesSearch =
      !searchQuery.trim() ||
      t.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.collection || "").toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (activeTab === "favourites.") return t.is_favourite;
    if (activeTab === "images.") return Boolean(t.image_url);
    if (activeTab === "garden.") {
      if (t.image_url) return false;
      if (activeTagFilter !== "all") {
        return (normalizeTag(t.collection || "general") || "general") === activeTagFilter;
      }
    }
    return true;
  });

  const visibleThoughts =
    activeTab === "home." && !searchQuery.trim() ? filteredThoughts.slice(0, 4) : filteredThoughts;

  const weatherBadgeLabel =
    weatherMode === "auto"
      ? effectiveWeather === "night"
        ? "🌙 auto • firefly night"
        : effectiveWeather === "golden"
        ? "🌅 auto • golden hour"
        : effectiveWeather === "rainy"
        ? "🌧️ auto • gentle rain"
        : "☀️ auto • sunny meadow"
      : weatherMode === "night"
      ? "🌙 firefly night"
      : weatherMode === "golden"
      ? "🌅 golden hour"
      : weatherMode === "rainy"
      ? "🌧️ gentle rain"
      : "☀️ sunny meadow";

  return (
    <main className={`relative min-h-screen w-full bg-gradient-to-b ${skyGradientClass} transition-colors duration-1000 flex flex-col justify-between overflow-hidden`}>
      <div className="absolute top-3 right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={cycleWeatherMode}
          title="Click to switch garden sky & fireflies"
          className="px-3 py-1 rounded-full border-2 border-black bg-[#FFFDF7]/90 shadow-[2px_2px_0px_#000] font-mono text-[11px] font-bold text-[#1F1A17] hover:bg-[#F6C344] transition-colors cursor-pointer"
        >
          {weatherBadgeLabel}
        </button>
      </div>

      {effectiveWeather === "night" &&
        STAR_SPOTS.map((star, idx) => (
          <div
            key={idx}
            style={{ left: star.left, top: star.top, animationDelay: star.delay }}
            className="absolute w-1.5 h-1.5 rounded-full bg-[#FFF7C2] shadow-[0_0_8px_#FFF7C2] pointer-events-none animate-star"
          />
        ))}

      {effectiveWeather === "rainy" &&
        RAIN_DROPS.map((drop, idx) => (
          <div
            key={idx}
            style={{ left: drop.left, animationDelay: drop.delay, animationDuration: drop.duration }}
            className="absolute top-0 w-[2px] h-5 rounded-full bg-white/60 pointer-events-none animate-rain"
          />
        ))}

      {activeFireflies.map((fly, idx) => (
        <div
          key={idx}
          style={{ left: fly.left, bottom: fly.bottom, animationDelay: fly.delay, animationDuration: fly.duration }}
          className="absolute z-20 w-2.5 h-2.5 rounded-full bg-[#FFE869] border border-[#F6C344] shadow-[0_0_12px_4px_rgba(255,232,105,0.85)] pointer-events-none animate-firefly"
        />
      ))}

      <Cloud isNight={effectiveWeather === "night"} className="top-8 left-12 scale-95 opacity-95" />
      <Cloud isNight={effectiveWeather === "night"} className="top-32 left-4 scale-75 opacity-85 animate-cloud-slower" />
      <Cloud isNight={effectiveWeather === "night"} className="top-12 right-14 scale-110 opacity-95" />
      <Cloud isNight={effectiveWeather === "night"} className="top-36 right-6 scale-80 opacity-90 animate-cloud-slower" />
      <Cloud isNight={effectiveWeather === "night"} className="top-64 right-24 scale-75 opacity-80" />

      <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 pt-10 pb-24 flex flex-col md:flex-row items-center md:items-start justify-center gap-8 md:gap-12">
        <nav className="flex md:flex-col flex-wrap justify-center gap-3 md:gap-4 md:pt-4">
          {navItems.map((item) => {
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setActiveTagFilter("all");
                  setSearchQuery("");
                }}
                className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
              >
                <div
                  className={`w-12 h-12 rounded-2xl border-2 border-black flex items-center justify-center text-xl transition-transform group-hover:-translate-y-1 ${
                    isSelected
                      ? "bg-[#F6C344] shadow-[3px_3px_0px_#000]"
                      : "bg-[#FFFDF7] shadow-[3px_3px_0px_#000] hover:bg-[#FFF5D6]"
                  }`}
                >
                  {item.icon}
                </div>
                <span className="font-mono text-[11px] font-bold tracking-tight text-[#1F1A17] bg-white/85 px-2.5 py-0.5 rounded-full border border-black/30">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <section className="w-full max-w-3xl bg-[#FFFDF7] border-2 border-black rounded-2xl shadow-[6px_6px_0px_#000] flex flex-col h-[520px] justify-between overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b-2 border-black bg-[#F7F3E8] shrink-0">
            <div className="flex items-center gap-2 shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-[#E88D72] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#F6C344] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#8BBF78] border-2 border-black" />
            </div>

            {activeTab === "explore." ? (
              <span className="font-mono text-xs text-[#5C534E]">gather seeds by meaning</span>
            ) : activeTab !== "home." ? (
              <div className="flex-1 max-w-xs relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`filter in ${activeTab.replace(".", "")}...`}
                  className="w-full bg-white border border-black rounded-full px-3 py-0.5 text-xs font-mono text-[#1F1A17] placeholder-[#8A817C] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#5C534E] cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            ) : (
              <span className="font-mono text-xs text-[#5C534E]">
                {thoughts.length} {thoughts.length === 1 ? "seed" : "seeds"} planted in your garden
              </span>
            )}

            <span className="font-mono text-sm font-bold text-[#1F1A17] shrink-0">{activeTab}</span>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {isExtracting ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2">
                <span className="text-3xl animate-bounce">🔍</span>
                <p className="font-mono text-sm font-bold text-[#1F1A17]">reading image & routing category...</p>
                <p className="text-xs text-[#5C534E]">saving image & extracting words</p>
              </div>
            ) : isLoading ? (
              <div className="h-full flex items-center justify-center font-mono text-sm text-[#5C534E]">
                watering your garden...
              </div>
            ) : activeTab === "explore." ? (
              <div className="flex flex-col gap-4">
                <form
                  onSubmit={handleGatherSeeds}
                  className="bg-[#FAF6EC] border-2 border-black rounded-2xl p-3.5 flex flex-col gap-2"
                >
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={wbTopic}
                      onChange={(e) => setWbTopic(e.target.value)}
                      placeholder="search by theme, emotion, or idea across all notes..."
                      className="flex-1 bg-white border border-black rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-[#1F1A17] placeholder-[#8A817C] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isGathering || !wbTopic.trim()}
                      className="px-4 py-1.5 rounded-full border-2 border-black bg-[#F6C344] text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#f0b929] cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isGathering ? "gathering..." : "gather seeds ✨"}
                    </button>
                  </div>
                  <span className="text-[11px] font-mono text-[#5C534E] px-1">
                    reads all {thoughts.length} notes by <b>meaning & context</b> — click any card to open
                  </span>
                </form>

                {wbHasSearched && !isGathering && wbGathered.length === 0 ? (
                  <div className="py-8 text-center font-mono text-xs text-[#5C534E]">
                    no matching seeds found in your archive yet—try a broader theme!
                  </div>
                ) : (
                  wbGathered.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <span className="font-mono text-xs font-bold text-[#1F1A17]">
                        found {wbGathered.length} matching {wbGathered.length === 1 ? "seed" : "seeds"}:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {wbGathered.map((item) => (
                          <div
                            key={item.thought.id}
                            onClick={() => openEditModal(item.thought)}
                            className="bg-white border-2 border-black rounded-xl p-3.5 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-2.5"
                          >
                            {item.thought.image_url && (
                              <div className="w-full h-24 rounded-lg border border-black overflow-hidden bg-[#F7F3E8]">
                                <img
                                  src={item.thought.image_url}
                                  alt="Seed preview"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <p className="text-xs sm:text-sm text-[#1F1A17] whitespace-pre-wrap line-clamp-4 leading-relaxed">
                              {item.thought.content}
                            </p>
                            <div className="flex flex-col gap-1.5 border-t border-black/15 pt-2">
                              <p className="text-[11px] font-mono text-[#4E6E49] font-bold">
                                🌱 {item.relevance}
                              </p>
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#5C534E]">
                                <span className="px-2 py-0.5 rounded-full bg-[#F7F3E8] border border-black/25 font-bold text-[#1F1A17]">
                                  {normalizeTag(item.thought.collection || "general")}
                                </span>
                                <span>{formatTimestamp(item.thought.created_at).split(" • ")[0]}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
            ) : (
              <>
                {pendingDuplicate && (
                  <div className="mb-4 bg-[#FFF8E1] border-2 border-black rounded-2xl p-3.5 shadow-[3px_3px_0px_#000] flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1F1A17]">
                        🌿 similar seed spotted: {pendingDuplicate.reason}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDuplicate(null)}
                        className="font-mono text-xs font-bold text-[#5C534E] hover:text-black cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    {pendingDuplicate.matchedThought && (
                      <p className="text-xs text-[#5C534E] bg-white border border-black/25 rounded-xl p-2 line-clamp-2">
                        “{pendingDuplicate.matchedThought.content}”
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!pendingDuplicate.imageUrl) setThoughtText("");
                          setPendingDuplicate(null);
                        }}
                        className="px-3 py-1 rounded-full border-2 border-black bg-white text-[#1F1A17] font-mono text-xs font-bold hover:bg-[#F7F3E8] cursor-pointer"
                      >
                        don&apos;t duplicate
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const item = pendingDuplicate;
                          setPendingDuplicate(null);
                          setIsSaving(true);
                          try {
                            await commitThoughtToGarden({
                              text: item.text,
                              tag: item.tag,
                              notice: item.notice,
                              existingPool: item.existingPool,
                              imageUrl: item.imageUrl,
                            });
                          } finally {
                            setIsSaving(false);
                          }
                        }}
                        className="px-3 py-1 rounded-full border-2 border-black bg-[#F6C344] text-[#1F1A17] font-mono text-xs font-bold hover:bg-[#f0b929] cursor-pointer"
                      >
                        plant anyway
                      </button>
                    </div>
                  </div>
                )}

                {rootConnections.length > 0 && (
                  <div className="mb-4 bg-[#EBF5E6] border-2 border-black rounded-2xl p-3.5 shadow-[3px_3px_0px_#000] flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#1F1A17]">
                        🌱 root connections discovered in your garden
                      </span>
                      <button
                        type="button"
                        onClick={() => setRootConnections([])}
                        className="font-mono text-xs font-bold text-[#5C534E] hover:text-black cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {rootConnections.map((rc) => (
                        <div
                          key={rc.thought.id}
                          onClick={() => openEditModal(rc.thought)}
                          className="bg-white border border-black rounded-xl p-2.5 cursor-pointer hover:bg-[#FFFDF7] flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] font-bold text-[#4E6E49]">
                              {normalizeTag(rc.thought.collection || "general")}
                            </span>
                            <span className="font-mono text-[10px] text-[#5C534E]">
                              {formatTimestamp(rc.thought.created_at).split(" • ")[0]}
                            </span>
                          </div>
                          <p className="text-xs text-[#1F1A17] line-clamp-2">“{rc.thought.content}”</p>
                          <p className="font-mono text-[10px] font-bold text-[#1F1A17] bg-[#F6C344]/40 px-2 py-0.5 rounded">
                            ↳ {rc.linkReason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "garden." && gardenTags.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveTagFilter("all")}
                      className={`px-3 py-1 rounded-full border-2 border-black font-mono text-[11px] font-bold cursor-pointer ${
                        activeTagFilter === "all"
                          ? "bg-[#F6C344] text-[#1F1A17]"
                          : "bg-[#FAF6EC] text-[#1F1A17] hover:bg-[#F7F3E8]"
                      }`}
                    >
                      all
                    </button>
                    {gardenTags.map(([tagName, count]) => (
                      <button
                        key={tagName}
                        type="button"
                        onClick={() => setActiveTagFilter(tagName)}
                        className={`px-3 py-1 rounded-full border-2 border-black font-mono text-[11px] font-bold cursor-pointer ${
                          activeTagFilter === tagName
                            ? "bg-[#F6C344] text-[#1F1A17]"
                            : "bg-[#FAF6EC] text-[#1F1A17] hover:bg-[#F7F3E8]"
                        }`}
                      >
                        {tagName} ({count})
                      </button>
                    ))}
                  </div>
                )}

                {activeTab === "home." && visibleThoughts.length > 0 && (
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs font-bold text-[#5C534E]">
                      recent thoughts ({visibleThoughts.length} of {thoughts.length})
                    </span>
                    {thoughts.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("garden.")}
                        className="font-mono text-xs font-bold text-[#1F1A17] underline hover:text-[#9A3829] cursor-pointer"
                      >
                        view all in garden →
                      </button>
                    )}
                  </div>
                )}

                {visibleThoughts.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F1A17] mb-2">
                      {searchQuery
                        ? "no matching notes found"
                        : activeTab === "favourites."
                        ? "no starred thoughts yet"
                        : activeTab === "images."
                        ? "no images yet"
                        : activeTab === "garden."
                        ? "no notes in garden yet"
                        : "welcome to thought garden"}
                    </h1>
                    <p className="text-sm text-[#5C534E] max-w-md">
                      {searchQuery
                        ? "try searching a different word or tag."
                        : activeTab === "home."
                        ? "type a thought below, upload an image, or tap the lotus mic."
                        : "head to home to plant a new thought or upload an image."}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {visibleThoughts.map((thought) => {
                      const tagName = normalizeTag(thought.collection || "general") || "general";
                      return (
                        <div
                          key={thought.id}
                          onClick={() => openEditModal(thought)}
                          className="bg-white border-2 border-black rounded-xl p-4 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-3"
                        >
                          {thought.image_url && (
                            <div className="w-full h-32 rounded-lg border-2 border-black overflow-hidden bg-[#F7F3E8]">
                              <img
                                src={thought.image_url}
                                alt="Uploaded image"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <p className="text-sm text-[#1F1A17] whitespace-pre-wrap line-clamp-4 leading-relaxed">
                            {thought.content}
                          </p>
                          <div className="flex items-center justify-between pt-2 border-t border-black/15 text-xs font-mono text-[#5C534E]">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-[#F7F3E8] border border-black/25 text-[10px] font-bold text-[#1F1A17]">
                                {tagName}
                              </span>
                              <span className="text-[11px]">
                                {formatTimestamp(thought.created_at).split(" • ")[0]}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => toggleFavourite(e, thought)}
                                title="Favourite"
                                className="hover:scale-110 transition-transform cursor-pointer"
                              >
                                {thought.is_favourite ? "⭐" : "☆"}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => deleteThought(e, thought.id)}
                                title="Delete"
                                className="hover:text-red-600 transition-colors cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {activeTab === "home." && (
            <form
              onSubmit={handleSaveThought}
              className="px-4 sm:px-8 pb-4 pt-2 border-t-2 border-black/10 bg-[#FAF6EC] flex flex-col items-center gap-2 shrink-0"
            >
              <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-[#5C534E]">category:</span>
                  <select
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    className="bg-white border border-black rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1F1A17] focus:outline-none cursor-pointer"
                  >
                    <option value="auto">auto</option>
                    {allCategories.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {routingNotice && (
                  <span className="font-mono text-[11px] font-bold text-[#1F1A17] bg-[#F6C344] border border-black rounded-full px-2.5 py-0.5">
                    {routingNotice}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />

              <div className="w-full max-w-xl bg-white border-2 border-black rounded-full px-3 py-2 shadow-[3px_3px_0px_#000] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isExtracting || isSaving}
                  title="Upload image & extract text"
                  className="w-11 h-11 rounded-full border-2 border-black bg-[#EFE6D8] hover:bg-[#E5D7C3] flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <FolderVineIcon />
                </button>

                <input
                  type="text"
                  value={thoughtText}
                  onChange={(e) => setThoughtText(e.target.value)}
                  disabled={isSaving}
                  placeholder={
                    isSaving
                      ? "routing & connecting roots..."
                      : isListening
                      ? "listening to your voice..."
                      : "plant a thought & press Enter..."
                  }
                  className="flex-1 bg-transparent text-sm sm:text-base text-[#1F1A17] placeholder-[#8A817C] focus:outline-none px-1"
                />

                <button
                  type="button"
                  onClick={handleVoiceInput}
                  disabled={isSaving}
                  title="Speak a thought"
                  className={`w-11 h-11 rounded-full border-2 border-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                    isListening ? "bg-[#FFB6C1] animate-pulse" : "bg-[#FFF7F9] hover:bg-[#FFE8EF]"
                  }`}
                >
                  <LotusMicIcon />
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {editingThought && (
        <div
          onClick={() => setEditingThought(null)}
          className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FFFDF7] border-2 border-black rounded-2xl shadow-[6px_6px_0px_#000] overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b-2 border-black bg-[#F7F3E8] shrink-0">
              <span className="font-mono text-xs font-bold text-[#5C534E]">
                {formatTimestamp(editingThought.created_at)}
              </span>
              <button
                type="button"
                onClick={() => setEditingThought(null)}
                className="font-mono text-sm font-bold text-[#1F1A17] hover:text-red-600 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 flex flex-col gap-4 overflow-y-auto">
              {editingThought.image_url && (
                <div className="w-full max-h-52 rounded-xl border-2 border-black overflow-hidden bg-[#F7F3E8] flex items-center justify-center">
                  <img src={editingThought.image_url} alt="Original image" className="max-h-52 w-auto object-contain" />
                </div>
              )}

              <div>
                <label className="block font-mono text-xs font-bold text-[#5C534E] mb-1.5">category:</label>
                <input
                  type="text"
                  value={editCollection}
                  onChange={(e) => setEditCollection(e.target.value)}
                  className="w-full bg-white border-2 border-black rounded-xl px-3 py-1.5 font-mono text-xs font-bold text-[#1F1A17] focus:outline-none"
                />
              </div>

              <div>
                {editingThought.image_url && (
                  <label className="block font-mono text-xs font-bold text-[#5C534E] mb-1.5">
                    extracted words (editable):
                  </label>
                )}
                <textarea
                  rows={5}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full bg-white border-2 border-black rounded-xl p-3 text-sm text-[#1F1A17] focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleCheckModalConnections}
                  disabled={isCheckingModalLinks}
                  className="self-start px-3 py-1 rounded-full border-2 border-black bg-[#EBF5E6] text-[#1F1A17] font-mono text-xs font-bold hover:bg-[#d8ecd0] cursor-pointer disabled:opacity-50"
                >
                  {isCheckingModalLinks ? "tracing roots..." : "🌱 find root connections"}
                </button>

                {modalConnections.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {modalConnections.map((mc) => (
                      <div
                        key={mc.thought.id}
                        onClick={() => openEditModal(mc.thought)}
                        className="bg-[#FAF6EC] border border-black rounded-xl p-2.5 cursor-pointer hover:bg-[#F7F3E8]"
                      >
                        <p className="text-xs text-[#1F1A17] line-clamp-2">“{mc.thought.content}”</p>
                        <p className="font-mono text-[10px] font-bold text-[#4E6E49] mt-1">
                          🌱 {mc.linkReason} ({normalizeTag(mc.thought.collection || "general")})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {editingThought.image_url ? (
                  <button
                    type="button"
                    onClick={handleSaveAsSeparateTextNote}
                    className="px-3 py-1.5 rounded-full border-2 border-black bg-[#E5E0FA] text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#D3D8F8] cursor-pointer"
                  >
                    + save text as separate note
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingThought(null)}
                    className="px-4 py-1.5 rounded-full border-2 border-black bg-white text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#F7F3E8] cursor-pointer"
                  >
                    cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateThought}
                    className="px-4 py-1.5 rounded-full border-2 border-black bg-[#F6C344] text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#f0b929] cursor-pointer"
                  >
                    save changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={`relative w-full h-14 ${grassColorClass} transition-colors duration-1000 border-t-2 border-black z-20`}>
        <Sunflower className="-top-24 left-6 sm:left-14 scale-100" />
        <Sunflower className="-top-20 left-22 sm:left-32 scale-75 [animation-delay:1.2s]" />
        <Sunflower className="-top-22 left-44 sm:left-56 scale-90 hidden sm:flex [animation-delay:2.4s]" />
        <Sunflower className="-top-20 right-44 sm:right-60 scale-75 hidden sm:flex [animation-delay:0.8s]" />
        <Sunflower className="-top-22 right-22 sm:right-36 scale-85 [animation-delay:1.8s]" />
        <Sunflower className="-top-24 right-6 sm:right-14 scale-100 [animation-delay:2.8s]" />
      </div>
    </main>
  );
}