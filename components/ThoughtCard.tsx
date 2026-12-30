"use client";

import React from "react";
import { Thought } from "../types/garden";

export interface ThoughtCardProps {
  titles: string[];
  move: (t: Thought, title: string) => void;
  thought: Thought;
  formatTimestamp: (isoString: string) => string;
  evolve: (thought: Thought) => void;
  onOpen: (thought: Thought) => void;
  togglePin: (t: Thought) => void;
  onToggleFavourite: (e: React.MouseEvent, thought: Thought) => void;
  onDelete: (e: React.MouseEvent, id: string) => void;
}

export function ThoughtCard({
  titles,
  move,
  thought,
  formatTimestamp,
  evolve,
  onOpen,
  togglePin,
  onToggleFavourite,
  onDelete,
}: ThoughtCardProps) {
  const collections = thought.collections || [];

  return (
    <div className="min-w-0 [overflow-wrap:anywhere] bg-white border-2 border-black rounded-xl p-3 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform flex flex-col justify-between gap-2">
      <button
        className="text-left text-sm text-[#1F1A17] whitespace-pre-wrap leading-relaxed line-clamp-6"
        onClick={() => onOpen(thought)}
      >
        {thought.content}
      </button>

      {collections.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {collections.map((col) => (
            <span
              key={col.id}
              className="px-2 py-0.5 rounded-full bg-[#E5E0FA] border border-black/30 font-mono text-[10px] font-bold text-[#1F1A17]"
            >
              📦 {col.name}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between pt-1 border-t border-black/15 text-xs font-mono text-[#5C534E]">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px]">
            {formatTimestamp(thought.created_at).split(" • ")[0]}
          </span>
        </div>
        <div className="flex items-start max-w-full min-w-0 [&_button]:min-h-10 [&_button]:min-w-10">
          <details className="text-right min-w-0">
            <summary
              aria-label={"Actions for " + thought.content.slice(0, 50)}
              className="cursor-pointer list-none font-bold p-3"
            >
              Actions ▾
            </summary>
            <div className="flex flex-col items-end gap-1 pb-2 max-w-full">
              <button className="underline" onClick={() => onOpen(thought)}>
                edit
              </button>
              <button
                className="underline"
                onClick={(e) => {
                  e.currentTarget.closest("details")?.removeAttribute("open");
                  evolve(thought);
                }}
              >
                Evolve Idea
              </button>
              <button
                className="underline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(thought.content);
                  } catch {
                    alert(
                      "Copy unavailable. Open the thought to select its text.",
                    );
                  }
                }}
              >
                copy text
              </button>
              <button className="underline" onClick={() => togglePin(thought)}>
                {thought.is_pinned ? "unpin" : "pin note"}
              </button>
              <select
                className="max-w-full min-h-10 rounded-lg border"
                aria-label={"Move " + thought.content.slice(0, 50)}
                value=""
                onChange={(e) => {
                  const value = e.target.value;
                  e.target.closest("details")?.removeAttribute("open");
                  if (value === "new") {
                    const name = prompt("New category name")?.trim();
                    if (
                      name &&
                      name.length <= 80 &&
                      name.toLowerCase() !== "needs organization"
                    )
                      move(thought, name);
                  } else
                    move(thought, value === "pending" ? "" : value.slice(1));
                }}
              >
                <option value="" disabled>
                  choose category…
                </option>
                {titles
                  .filter((name) => name !== thought.group_title)
                  .map((name) => (
                    <option key={name} value={"#" + name}>
                      {name}
                    </option>
                  ))}
                <option value="new">+ new category</option>
                {thought.group_title && (
                  <option value="pending">Needs organization</option>
                )}
              </select>
            </div>
          </details>
          <button
            type="button"
            onClick={(e) => onToggleFavourite(e, thought)}
            title="Favourite"
            className="hover:scale-110 transition-transform cursor-pointer"
          >
            {thought.is_favourite ? "⭐" : "☆"}
          </button>
          <button
            type="button"
            onClick={(e) => onDelete(e, thought.id)}
            title="Delete"
            className="hover:text-red-600 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
