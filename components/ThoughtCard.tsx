"use client";

import React from "react";
import { normalizeTag, Thought } from "../types/garden";

interface ThoughtCardProps {
  thought: Thought;
  formatTimestamp: (isoString: string) => string;
  onOpen: (thought: Thought) => void;
  onToggleFavourite: (e: React.MouseEvent, thought: Thought) => void;
  onDelete: (e: React.MouseEvent, id: string) => void;
}

export function ThoughtCard({
  thought,
  formatTimestamp,
  onOpen,
  onToggleFavourite,
  onDelete,
}: ThoughtCardProps) {
  const categoryName =
    normalizeTag(thought.category?.name || thought.collection || "general") || "general";
  const collections = thought.collections || [];

  return (
    <div
      onClick={() => onOpen(thought)}
      className="h-full bg-white border-2 border-black rounded-xl p-4 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-3"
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
          <span className="px-2 py-0.5 rounded-full bg-[#F7F3E8] border border-black/25 text-[10px] font-bold text-[#1F1A17]">
            {categoryName}
          </span>
          <span className="text-[11px]">
            {formatTimestamp(thought.created_at).split(" • ")[0]}
          </span>
        </div>
        <div className="flex items-center gap-2">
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