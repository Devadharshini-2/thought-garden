import { IdeaEditor } from "./IdeaEditor";
import { useEffect, useRef, useState } from "react";
import { evolutionSources, generate } from "../services/aiService";
import type { Thought } from "../types/garden";
import { ThoughtPicker } from "./ThoughtPicker";

export function EvolveIdea({
  original,
  pool,
  save,
  close,
}: {
  original: Thought;
  pool: Thought[];
  save: (original: Thought, text: string) => Promise<boolean>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Thought[]>([]);
  const [busy, setBusy] = useState(true);
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const [initial] = useState(pool);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    let active = true;
    evolutionSources(original, initial)
      .then((notes) => {
        if (active) {
          setSuggestions(notes);
          select(notes.map((t) => t.id));
        }
      })
      .catch(() => {
        if (active) setError("Suggestions unavailable. Pick sources manually.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      modal.close();
    };
  }, [original, initial]);
  async function develop() {
    if (busy) return;
    setBusy(true);
    setError("");
    const sources = [
      original,
      ...selected.flatMap((id) => pool.filter((t) => t.id === id)),
    ];
    const text = await generate("evolve", "", sources);
    if (text) setDraft(text);
    else setError("AI unavailable. Please try again.");
    setBusy(false);
  }
  const candidates = [
    ...suggestions,
    ...pool.filter(
      (t) => t.id !== original.id && !suggestions.some((s) => s.id === t.id),
    ),
  ];
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Evolve Idea"
      className="m-auto w-[92vw] max-w-lg max-h-[90dvh] overflow-auto bg-[#FFFDF7] rounded-2xl p-4 border-2 border-black text-[#1F1A17] backdrop:bg-black/30 [overflow-wrap:anywhere]"
    >
      <header className="flex items-center justify-between font-mono font-bold">
        <h2>Evolve Idea</h2>
        <button className="p-3" onClick={close} aria-label="Close evolution">
          ✕
        </button>
      </header>
      <p className="rounded-xl bg-[#EBF5E6] p-3 text-sm max-h-32 overflow-auto whitespace-pre-wrap">
        1. {original.content}
      </p>
      {draft !== undefined ? (
        <>
          {selected.map((id, index) => (
            <p key={id} className="truncate text-xs mt-2">
              {index + 2}. {pool.find((t) => t.id === id)?.content}
            </p>
          ))}
          <IdeaEditor
            label="Evolved idea"
            value={draft}
            change={setDraft}
            busy={busy}
          />
        </>
      ) : (
        <>
          <p className="py-3 text-xs font-mono">
            {busy
              ? "Finding related thoughts…"
              : "Related thoughts · " +
                selected.length +
                "/4 selected (optional)"}
          </p>
          {!!candidates.length && (
            <ThoughtPicker
              pool={candidates}
              selected={selected}
              select={select}
              limit={4}
              busy={busy}
            />
          )}
        </>
      )}
      {error && <p role="status">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-sm [&_button]:min-h-11">
        <button disabled={busy} onClick={develop} className="underline">
          {draft !== undefined ? "regenerate" : "develop idea"}
        </button>
        {draft !== undefined && (
          <button
            className="ml-auto rounded-full border-2 border-black bg-[#F6C344] px-4 font-bold disabled:opacity-50"
            disabled={
              busy ||
              !draft.trim() ||
              pool.some((t) => t.content.trim() === draft.trim())
            }
            onClick={async () => {
              setBusy(true);
              if (await save(original, draft.trim())) close();
              else setBusy(false);
            }}
          >
            plant as new thought
          </button>
        )}
      </div>
    </dialog>
  );
}
