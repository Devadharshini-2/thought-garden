"use client";

import { CaptureTools } from "../../components/ThoughtCapture";
import { Navigation } from "../../components/Navigation";
import { Tour } from "../../components/Guide";
import { LinkPreview } from "../../components/LinkPreview";
import {
  CaptureImage,
  validBatch,
  validateImage,
} from "../../components/CaptureImages";
import { useEffect, useState, useRef } from "react";
import type { User } from "@supabase/supabase-js";
import { Owner } from "../../components/Owner";
import { GardenBackground } from "../../components/GardenBackground";
import { useThoughts } from "../../hooks/useThoughts";
import { useCategories } from "../../hooks/useCategories";
import { sharedDraft } from "../../services/shares";
import type { Thought } from "../../types/garden";
export default function CapturePage() {
  return <Owner>{(user) => <Capture user={user} />}</Owner>;
}
function Capture({ user }: { user: User }) {
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const categories = useCategories(thoughts);
  const {
    thoughtText,
    setThoughtText,
    isLoading,
    isSaving,
    isExtracting,
    saveImage,
    saveCapture,
    handleVoiceInput,
    isListening,
  } = useThoughts({
    ...categories,
    thoughts,
    setThoughts,
    quick: true,
    setActiveTab: () => {},
  });
  const scene = GardenBackground({
    user,
    isExtracting,
    thoughtsCount: thoughts.length,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [voice, supportVoice] = useState(false);
  const [message, setMessage] = useState("");
  const [planting, setPlanting] = useState(false);
  const [ready, setReady] = useState(false);
  const token = useRef("");
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    async function load() {
      supportVoice(
        "SpeechRecognition" in window || "webkitSpeechRecognition" in window,
      );
      const id = location.pathname === "/capture" ? location.hash.slice(1) : "";
      if (id && !/^[a-f0-9-]{36}$/i.test(id)) {
        setReady(true);
        setMessage(
          "Unable to open share. Paste text or choose up to five images.",
        );
        token.current = crypto.randomUUID();
        return;
      }
      token.current = crypto.randomUUID();
      try {
        if (!id) return;

        const draft = await sharedDraft(id, user.id);
        if (!active) return;
        if (!draft) {
          setMessage("Share expired, saved or unavailable for this account.");
          return;
        }
        token.current = id;
        setThoughtText(draft.text);
        setFiles(draft.files ?? (draft.file ? [draft.file] : []));
      } catch {
        if (active)
          setMessage(
            "Unable to open share. Paste text or choose up to five images.",
          );
      } finally {
        if (active) setReady(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user.id, setThoughtText]);
  const link = thoughtText
    .match(/https?:\/\/[^\s<>"\x60]+/i)?.[0]
    .replace(/[.,;!?]+$/, "");
  function addFiles(batch: File[]) {
    const next = [...files, ...batch];
    if (!validBatch(next))
      return setMessage(
        "Choose up to five JPEG, PNG, WebP or BMP files, 10 MiB each and 25 MiB total.",
      );
    setFiles(next);
    setMessage("");
  }
  useEffect(() => {
    if (!message.startsWith("Planted.")) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const busy = !ready || isSaving || planting;
  async function clear() {
    if (location.hash)
      await sharedDraft(token.current, user.id, true).catch(() =>
        setMessage("Could not remove the local draft. It expires in 24 hours."),
      );
    history.replaceState(history.state, "", location.pathname);
    token.current = crypto.randomUUID();
    setThoughtText("");
    setFiles([]);
    setMessage("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current || isLoading) return;
    saving.current = true;
    setPlanting(true);
    setMessage("Planting…");
    try {
      if (!validBatch(files)) throw Error();
      for (const file of files) await validateImage(file);
      const seen = new Set<string>();
      for (const [index, file] of files.entries()) {
        const fingerprint = await crypto.subtle.digest(
          "SHA-256",
          await file.arrayBuffer(),
        );
        const key = Array.from(new Uint8Array(fingerprint), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        if (seen.has(key)) continue;
        seen.add(key);
        setMessage(
          "Saving image " +
            (index + 1) +
            " of " +
            files.length +
            " and reading text…",
        );
        if (!(await saveImage(file, key))) {
          setMessage(
            "Could not finish saving images. Retry the remaining files.",
          );
          return;
        }
        setFiles((prev) => prev.filter((f) => f !== file));
      }
      if (
        thoughtText.trim() &&
        !(await saveCapture(thoughtText.trim(), token.current))
      ) {
        setMessage("Could not save text. Try again.");
        return;
      }
      await clear();
      setMessage("Planted. Open Garden to review your thoughts.");
    } catch {
      setMessage(
        "Check the image format and size (10 MB maximum), then retry.",
      );
    } finally {
      saving.current = false;
      setPlanting(false);
    }
  }
  return (
    <main
      className={
        "relative min-h-dvh bg-gradient-to-b flex flex-col overflow-x-clip text-[#1F1A17] " +
        scene.skyGradientClass
      }
    >
      {scene.overlay}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-6xl flex flex-col md:flex-row items-center md:items-start justify-center gap-4 md:gap-10 px-3 sm:px-8 pt-3 pb-24">
        <Navigation />
        <section className="min-w-0 w-full max-w-3xl">
          <Tour user={user} />
          <form
            onSubmit={submit}
            className="relative z-10 w-full min-w-0 max-w-3xl rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 shadow-[5px_5px_0px_#000]"
          >
            <header className="flex flex-wrap gap-3 items-center justify-between">
              <h1 className="font-bold text-xl">🌱 Quick Capture</h1>
              <a href="/garden" className="garden-action bg-[#EBF5E6]">
                Enter My Garden →
              </a>
            </header>
            <p className="mt-2 text-sm text-[#5C534E]">
              Plant a thought, paste a link or add a photo. We’ll organize it
              for you.
            </p>
            {files.length > 0 || (ready && !!location.hash) ? (
              <p className="mt-2 text-xs break-all">
                Review before saving to {user.email}
              </p>
            ) : null}
            <fieldset disabled={busy} className="min-w-0">
              <textarea
                aria-label="Capture text"
                placeholder="What's on your mind?"
                maxLength={20000}
                className="my-4 w-full rounded-xl border-2 border-black bg-white p-3 text-base min-h-[32dvh]"
                value={thoughtText}
                onChange={(e) => {
                  setMessage("");
                  setThoughtText(e.target.value);
                }}
                onPaste={(e) => {
                  const image = e.clipboardData.files[0];
                  if (image) {
                    e.preventDefault();
                    addFiles(Array.from(e.clipboardData.files));
                  }
                }}
              />
              {link && (
                <LinkPreview
                  key={link}
                  url={link}
                  append={(text) => {
                    if ((thoughtText + "\n\n" + text).length > 20000) {
                      setMessage(
                        "Not enough space. Shorten your thought before adding this.",
                      );
                      return;
                    }
                    setThoughtText((prev) =>
                      prev.includes(text) ? prev : prev + "\n\n" + text,
                    );
                  }}
                />
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {files.map((file, i) => (
                  <CaptureImage
                    key={i}
                    file={file}
                    remove={() =>
                      setFiles((old) => old.filter((_, j) => j !== i))
                    }
                  />
                ))}
              </div>
              <div className="flex items-center flex-wrap gap-2 sm:gap-3 font-mono text-sm">
                <input
                  ref={fileInputRef}
                  hidden
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/bmp"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
                <CaptureTools
                  fileInputRef={fileInputRef}
                  isSaving={isSaving}
                  isExtracting={isExtracting}
                  isListening={isListening}
                  onVoiceInput={voice ? handleVoiceInput : undefined}
                />
                <button type="button" onClick={clear}>
                  discard
                </button>
                <button
                  disabled={
                    isLoading ||
                    isListening ||
                    (!files.length && !thoughtText.trim())
                  }
                  className="ml-auto py-2 px-4 border-2 border-black rounded-full bg-[#F6C344] font-bold disabled:opacity-50"
                >
                  Plant
                </button>
              </div>
            </fieldset>
            <p role="status" className="text-sm mt-2">
              {message}
            </p>
          </form>
        </section>
      </div>
      {scene.meadow}
    </main>
  );
}
