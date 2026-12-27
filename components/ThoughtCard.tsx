"use client";
import { PrivateImage } from "./PrivateImage";

import React from "react";
import { Thought } from "../types/garden";

export interface ThoughtCardProps {
  titles: string[];
  move: (t: Thought, title: string) => void;
  thought: Thought;
  formatTimestamp: (isoString: string) => string;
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
  onOpen,
  togglePin,
  onToggleFavourite,
  onDelete,
}: ThoughtCardProps) {
  const collections = thought.collections || [];

  return (
    <div
      onClick={() => onOpen(thought)}
      className="min-w-0 [overflow-wrap:anywhere] bg-white border-2 border-black rounded-xl p-4 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-3"
    >
      {thought.image_url && (
        <div className="w-full h-32 rounded-lg border-2 border-black overflow-hidden bg-[#F7F3E8]">
          <PrivateImage
            path={thought.image_path!}
            alt="Uploaded image"
            className="w-full h-full object-cover"
          />
        </div>
      )}
      <p
        className={`text-sm text-[#1F1A17] whitespace-pre-wrap leading-relaxed ${thought.image_url ? "line-clamp-4" : ""}`}
      >
        {thought.content}
      </p>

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

      <div className="flex items-center justify-between pt-2 border-t border-black/15 text-xs font-mono text-[#5C534E]">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px]">
            {formatTimestamp(thought.created_at).split(" • ")[0]}
          </span>
        </div>
        <div className="flex items-center min-w-0 gap-2">
          {!thought.image_url && (
            <details
              onClick={(e) => e.stopPropagation()}
              className="text-right min-w-0"
            >
              <summary
                aria-label={"Actions for " + thought.content.slice(0, 50)}
                className="cursor-pointer list-none font-bold"
              >
                •••
              </summary>
              <div className="flex flex-col items-end gap-2 py-2">
                <button
                  className="underline"
                  onClick={() => navigator.clipboard.writeText(thought.content)}
                >
                  copy text
                </button>
                <button
                  className="underline"
                  onClick={() => togglePin(thought)}
                >
                  {thought.is_pinned ? "unpin" : "pin note"}
                </button>
                <select
                  className="max-w-full"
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
          )}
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
