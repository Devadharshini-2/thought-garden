"use client";

import React, { useState, useRef, useEffect } from "react";
import { createWorker, PSM } from "tesseract.js";
import { supabase } from "../lib/supabase";

interface Thought {
  id: string;
  content: string;
  created_at: string;
  is_favourite: boolean;
  image_url?: string | null;
  extracted_text?: string | null;
}

// 1. Crisp Vector/CSS Vine-Wrapped Terracotta Folder
function FolderVineIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <path
        d="M5 12 C5 9.5 7 8 9.5 8 L16 8 L19 11 L32.5 11 C34.5 11 36 12.5 36 14.5 L36 30 C36 32 34.5 33.5 32.5 33.5 L8.5 33.5 C6.5 33.5 5 32 5 30 Z"
        fill="#9A3829"
        stroke="#000"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="13.5"
        width="31"
        height="20"
        rx="4"
        fill="#C86D51"
        stroke="#000"
        strokeWidth="2.2"
      />
      <path
        d="M21 9 C27 11, 24 18, 28 21 C33 25, 31 32, 25 35"
        fill="none"
        stroke="#4E6E49"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M4 21 C9 20, 11 25, 15 24"
        fill="none"
        stroke="#4E6E49"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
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

// 2. Crisp Vector/CSS Lotus Microphone
function LotusMicIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <ellipse
        cx="12"
        cy="30"
        rx="6"
        ry="3"
        transform="rotate(-15 12 30)"
        fill="#76A85E"
        stroke="#000"
        strokeWidth="1.8"
      />
      <ellipse
        cx="28"
        cy="30"
        rx="6"
        ry="3"
        transform="rotate(15 28 30)"
        fill="#76A85E"
        stroke="#000"
        strokeWidth="1.8"
      />
      <path
        d="M20 29 C11 29, 5 24, 6 19 C11 19, 16 23, 20 29 Z"
        fill="#F2799B"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 29 C29 29, 35 24, 34 19 C29 19, 24 23, 20 29 Z"
        fill="#F2799B"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 29 C12 27, 9 19, 12 13 C16 15, 19 21, 20 29 Z"
        fill="#F89CB6"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 29 C28 27, 31 19, 28 13 C24 15, 21 21, 20 29 Z"
        fill="#F89CB6"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect
        x="15.5"
        y="7"
        width="9"
        height="15"
        rx="4.5"
        fill="#C98E55"
        stroke="#000"
        strokeWidth="1.9"
      />
      <line x1="16.5" y1="12" x2="23.5" y2="12" stroke="#5C3A21" strokeWidth="1.2" />
      <line x1="16.5" y1="15.5" x2="23.5" y2="15.5" stroke="#5C3A21" strokeWidth="1.2" />
      <path
        d="M20 31 C16 28, 16 22, 20 19 C24 22, 24 28, 20 31 Z"
        fill="#F484A4"
        stroke="#000"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line x1="20" y1="31" x2="20" y2="36" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

// Reusable CSS-drawn White Cloud
function Cloud({ className = "" }: { className?: string }) {
  return (
    <div className={`absolute w-28 h-10 pointer-events-none animate-cloud-slow ${className}`}>
      <div className="absolute bottom-0 left-3 w-22 h-7 bg-white border-2 border-black rounded-full" />
      <div className="absolute bottom-3 left-5 w-10 h-10 bg-white border-2 border-black rounded-full" />
      <div className="absolute bottom-2 left-12 w-9 h-9 bg-white border-2 border-black rounded-full" />
      <div className="absolute bottom-[2px] left-4 w-20 h-6 bg-white rounded-full" />
      <div className="absolute bottom-3 left-6 w-8 h-8 bg-white rounded-full" />
      <div className="absolute bottom-2 left-13 w-7 h-7 bg-white rounded-full" />
    </div>
  );
}

// Reusable CSS-drawn Yellow & Brown Sunflower
function Sunflower({ className = "" }: { className?: string }) {
  const petals = [0, 30, 60, 90, 120, 150];
  return (
    <div
      className={`absolute flex flex-col items-center pointer-events-none animate-sunflower-sway ${className}`}
    >
      <div className="relative w-14 h-14 flex items-center justify-center">
        {petals.map((deg) => (
          <div
            key={deg}
            style={{ transform: `rotate(${deg}deg)` }}
            className="absolute w-4 h-14 bg-[#F6C344] border-2 border-black rounded-full"
          />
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

export default function HomePage() {
  const [thoughtText, setThoughtText] = useState("");
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExtracting, setIsExtracting] = useState(false);
  const [activeTab, setActiveTab] = useState("home.");
  const [isListening, setIsListening] = useState(false);

  // Detail & Edit Modal State
  const [editingThought, setEditingThought] = useState<Thought | null>(null);
  const [editContent, setEditContent] = useState("");

  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const navItems = [
    { id: "home.", label: "home", icon: "🌻" },
    { id: "my garden.", label: "my garden", icon: "🌱" },
    { id: "image notes.", label: "image notes", icon: "🖼️" },
    { id: "collections.", label: "collections", icon: "🧺" },
    { id: "favourites.", label: "favourites", icon: "⭐" },
  ];

  // Fetch saved thoughts from Supabase on page load
  useEffect(() => {
    const fetchThoughts = async () => {
      const { data, error } = await supabase
        .from("thoughts")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setThoughts(data);
      }
      setIsLoading(false);
    };

    fetchThoughts();
  }, []);

  // Save a text thought to Supabase
  const handleSaveThought = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thoughtText.trim()) return;

    const textToSave = thoughtText;

    const { data, error } = await supabase
      .from("thoughts")
      .insert([{ content: textToSave, is_favourite: false }])
      .select()
      .single();

    if (error) {
      alert("Supabase Error: " + error.message);
      return;
    }

    if (data) {
      setThoughts([data, ...thoughts]);
      setThoughtText("");
    }
  };

  // Helper: Clean & convert aesthetic/dark quote images into high-contrast black-on-white for sharp OCR
  const preprocessImageForOCR = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = 2; // 2x upscale makes small serif fonts much clearer
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        // Calculate average brightness to detect dark-background quote images
        let totalBrightness = 0;
        for (let i = 0; i < data.length; i += 4) {
          totalBrightness += (data[i] + data[i + 1] + data[i + 2]) / 3;
        }
        const avgBrightness = totalBrightness / (data.length / 4);
        const isDarkTheme = avgBrightness < 128;

        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          let val: number;

          if (isDarkTheme) {
            // Keep bright white quote text, suppress dim tilted book pages, and invert to black-on-white
            val = gray > 145 ? 0 : 255;
          } else {
            // For light screenshots, sharpen dark text onto pure white
            val = gray < 140 ? 0 : 255;
          }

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

  // Upload Screenshot -> Clean Image -> Extract Words via OCR -> Save to 'image notes.'
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsExtracting(true);

    try {
      // 1. Upload original aesthetic image to Supabase Storage
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("thought-images")
        .upload(fileName, file);

      if (uploadError) {
        alert("Image Upload Error: " + uploadError.message);
        setIsExtracting(false);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from("thought-images")
        .getPublicUrl(fileName);

      const publicUrl = publicUrlData.publicUrl;

      // 2. Preprocess image & extract clean words with Sparse Text mode
      const processedDataUrl = await preprocessImageForOCR(file);
      const worker = await createWorker("eng");
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      });
      const ret = await worker.recognize(processedDataUrl);
      await worker.terminate();

      // Remove random 1-2 character background noise lines
      const cleanLines = ret.data.text
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.replace(/[^a-zA-Z0-9]/g, "").length >= 3);

      const cleanedExtracted =
        cleanLines.join("\n") || "(No readable text detected in this image)";

      // 3. Save both original image URL and extracted text to Supabase
      const { data, error } = await supabase
        .from("thoughts")
        .insert([
          {
            content: cleanedExtracted,
            extracted_text: cleanedExtracted,
            image_url: publicUrl,
            is_favourite: false,
          },
        ])
        .select()
        .single();

      if (error) {
        alert("Database Error: " + error.message);
      } else if (data) {
        setThoughts([data, ...thoughts]);
        setActiveTab("image notes.");
      }
    } catch (err) {
      alert("Could not extract text from this image.");
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Save extracted text from an image note as its own standalone text card
  const handleSaveAsSeparateTextNote = async () => {
    if (!editContent.trim()) return;

    const { data, error } = await supabase
      .from("thoughts")
      .insert([{ content: editContent, is_favourite: false }])
      .select()
      .single();

    if (!error && data) {
      setThoughts([data, ...thoughts]);
      setEditingThought(null);
      setActiveTab("my garden.");
    }
  };

  // Toggle Star / Favourite
  const toggleFavourite = async (e: React.MouseEvent, thought: Thought) => {
    e.stopPropagation();
    const updatedValue = !thought.is_favourite;

    setThoughts(
      thoughts.map((t) =>
        t.id === thought.id ? { ...t, is_favourite: updatedValue } : t
      )
    );

    await supabase
      .from("thoughts")
      .update({ is_favourite: updatedValue })
      .eq("id", thought.id);
  };

  // Delete a thought
  const deleteThought = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setThoughts(thoughts.filter((t) => t.id !== id));

    await supabase.from("thoughts").delete().eq("id", id);
  };

  // Open Detail / Edit Modal
  const openEditModal = (thought: Thought) => {
    setEditingThought(thought);
    setEditContent(thought.content);
  };

  // Save Edited Thought
  const handleUpdateThought = async () => {
    if (!editingThought || !editContent.trim()) return;

    const updatedText = editContent;
    const idToUpdate = editingThought.id;

    setThoughts(
      thoughts.map((t) =>
        t.id === idToUpdate ? { ...t, content: updatedText } : t
      )
    );
    setEditingThought(null);

    await supabase
      .from("thoughts")
      .update({ content: updatedText })
      .eq("id", idToUpdate);
  };

  // Lotus Voice-to-Text with Smart Auto-Punctuation
  const handleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any })
        .webkitSpeechRecognition;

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
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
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
      date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
      }) +
      " • " +
      date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  };

  // Filter thoughts per desktop tab
  const visibleThoughts = thoughts.filter((t) => {
    if (activeTab === "favourites.") return t.is_favourite;
    if (activeTab === "image notes.") return Boolean(t.image_url);
    return true;
  });

  return (
    <main className="relative min-h-screen w-full bg-gradient-to-b from-[#B9D0F6] via-[#D3D8F8] to-[#E5E0FA] flex flex-col justify-between overflow-hidden">
      {/* Floating White Clouds */}
      <Cloud className="top-8 left-12 scale-95 opacity-95" />
      <Cloud className="top-32 left-4 scale-75 opacity-85 animate-cloud-slower" />
      <Cloud className="top-10 right-14 scale-110 opacity-95" />
      <Cloud className="top-36 right-6 scale-80 opacity-90 animate-cloud-slower" />
      <Cloud className="top-64 right-24 scale-75 opacity-80" />

      {/* Main Desktop Area */}
      <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 pt-8 pb-24 flex flex-col md:flex-row items-center md:items-start justify-center gap-8 md:gap-12">
        {/* Left Side: Retro Desktop Navigation Icons */}
        <nav className="flex md:flex-col flex-wrap justify-center gap-4 md:gap-5 md:pt-6">
          {navItems.map((item) => {
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="group flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none"
              >
                <div
                  className={`w-13 h-13 rounded-2xl border-2 border-black flex items-center justify-center text-2xl transition-transform group-hover:-translate-y-1 ${
                    isSelected
                      ? "bg-[#F6C344] shadow-[3px_3px_0px_#000]"
                      : "bg-[#FFFDF7] shadow-[3px_3px_0px_#000] hover:bg-[#FFF5D6]"
                  }`}
                >
                  {item.icon}
                </div>
                <span className="font-mono text-xs font-bold tracking-tight text-[#1F1A17] bg-white/80 px-2.5 py-0.5 rounded-full border border-black/30">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Center: Retro Desktop Window */}
        <section className="w-full max-w-3xl bg-[#FFFDF7] border-2 border-black rounded-2xl shadow-[6px_6px_0px_#000] flex flex-col h-[480px] justify-between overflow-hidden">
          {/* Top Window Title Bar */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b-2 border-black bg-[#F7F3E8] shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-[#E88D72] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#F6C344] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#8BBF78] border-2 border-black" />
            </div>
            <span className="font-mono text-sm font-bold text-[#1F1A17]">
              {activeTab}
            </span>
          </div>

          {/* Window Body Content */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            {isExtracting ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2">
                <span className="text-3xl animate-bounce">🔍</span>
                <p className="font-mono text-sm font-bold text-[#1F1A17]">
                  reading words from your screenshot...
                </p>
                <p className="text-xs text-[#5C534E]">
                  saving image & extracting text into image notes
                </p>
              </div>
            ) : isLoading ? (
              <div className="h-full flex items-center justify-center font-mono text-sm text-[#5C534E]">
                watering your garden...
              </div>
            ) : visibleThoughts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1F1A17] mb-2">
                  {activeTab === "favourites."
                    ? "no starred thoughts yet"
                    : activeTab === "image notes."
                    ? "no image notes yet"
                    : "welcome to thought garden"}
                </h1>
                <p className="text-sm sm:text-base text-[#5C534E] max-w-md">
                  {activeTab === "favourites."
                    ? "click the star on any thought card to keep your favourite blooms here."
                    : activeTab === "image notes."
                    ? "tap the vine folder icon below to upload a screenshot—we'll keep the image and extract its words automatically."
                    : "type a thought below, upload a screenshot, or tap the lotus mic."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {visibleThoughts.map((thought) => (
                  <div
                    key={thought.id}
                    onClick={() => openEditModal(thought)}
                    className="bg-white border-2 border-black rounded-xl p-4 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-3"
                  >
                    {thought.image_url && (
                      <div className="w-full h-32 rounded-lg border-2 border-black overflow-hidden bg-[#F7F3E8]">
                        <img
                          src={thought.image_url}
                          alt="Uploaded screenshot"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <p className="text-sm text-[#1F1A17] whitespace-pre-wrap line-clamp-4 leading-relaxed">
                      {thought.content}
                    </p>
                    <div className="flex items-center justify-between pt-2 border-t border-black/15 text-xs font-mono text-[#5C534E]">
                      <span>{formatTimestamp(thought.created_at)}</span>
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
                ))}
              </div>
            )}
          </div>

          {/* Center-Bottom Capture Bar */}
          <form
            onSubmit={handleSaveThought}
            className="px-4 sm:px-8 pb-5 pt-2 flex justify-center shrink-0"
          >
            {/* Hidden File Input for Screenshot Upload */}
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
                disabled={isExtracting}
                title="Upload screenshot & extract text"
                className="w-11 h-11 rounded-full border-2 border-black bg-[#EFE6D8] hover:bg-[#E5D7C3] flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <FolderVineIcon />
              </button>

              <input
                type="text"
                value={thoughtText}
                onChange={(e) => setThoughtText(e.target.value)}
                placeholder={
                  isListening
                    ? "listening to your voice..."
                    : "plant a thought here & press Enter..."
                }
                className="flex-1 bg-transparent text-sm sm:text-base text-[#1F1A17] placeholder-[#8A817C] focus:outline-none px-1"
              />

              <button
                type="button"
                onClick={handleVoiceInput}
                title="Speak a thought"
                className={`w-11 h-11 rounded-full border-2 border-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                  isListening
                    ? "bg-[#FFB6C1] animate-pulse"
                    : "bg-[#FFF7F9] hover:bg-[#FFE8EF]"
                }`}
              >
                <LotusMicIcon />
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Retro Detail & Edit Popup Modal */}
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
                  <img
                    src={editingThought.image_url}
                    alt="Original screenshot"
                    className="max-h-52 w-auto object-contain"
                  />
                </div>
              )}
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

      {/* Bottom Meadow Grass Strip & Waving Yellow/Brown Sunflower Field */}
      <div className="relative w-full h-14 bg-[#A8CC8C] border-t-2 border-black z-20">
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