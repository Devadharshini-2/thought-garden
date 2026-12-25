"use client";

import React, { useState } from "react";
import { GardenCollection, normalizeTag, RootConnection, Thought } from "../types/garden";

interface ThoughtEditorProps {
  saving: boolean;
  editingThought: Thought | null;
  editContent: string;
  onChangeEditContent: (value: string) => void;
  editCategory: string;
  onChangeEditCategory: (value: string) => void;
  allCollections: GardenCollection[];
  selectedCollectionIds: string[];
  onToggleCollection: (collectionId: string) => void;
  onCreateCollection: (name: string) => Promise<void>;
  modalConnections: RootConnection[];
  isCheckingModalLinks: boolean;
  formatTimestamp: (isoString: string) => string;
  onClose: () => void;
  onCheckModalConnections: () => void;
  onOpenConnectedThought: (thought: Thought) => void;
  onSaveAsSeparateTextNote: () => void;
  onUpdateThought: () => void;
}

export function ThoughtEditor({
  saving,
  editingThought,
  editContent,
  onChangeEditContent,
  editCategory,
  onChangeEditCategory,
  allCollections,
  selectedCollectionIds,
  onToggleCollection,
  onCreateCollection,
  modalConnections,
  isCheckingModalLinks,
  formatTimestamp,
  onClose,
  onCheckModalConnections,
  onOpenConnectedThought,
  onSaveAsSeparateTextNote,
  onUpdateThought,
}: ThoughtEditorProps) {
  const [newCollectionName, setNewCollectionName] = useState("");
  const [isCreatingCollection, setIsCreatingCollection] = useState(false);

  if (!editingThought) return null;

  const handleAddCollection = async () => {
    const trimmed = newCollectionName.trim();
    if (!trimmed || isCreatingCollection) return;
    setIsCreatingCollection(true);
    try {
      await onCreateCollection(trimmed);
      setNewCollectionName("");
    } finally {
      setIsCreatingCollection(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        inert={saving}
        className="w-full max-w-lg bg-[#FFFDF7] border-2 border-black rounded-2xl shadow-[6px_6px_0px_#000] overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b-2 border-black bg-[#F7F3E8] shrink-0">
          <span className="font-mono text-xs font-bold text-[#5C534E]">
            {formatTimestamp(editingThought.created_at)}
          </span>
          <button
            type="button"
            onClick={onClose}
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
            <label className="block font-mono text-xs font-bold text-[#5C534E] mb-1.5">
              category (topic):
            </label>
            <input
              type="text"
              value={editCategory}
              onChange={(e) => onChangeEditCategory(e.target.value)}
              className="w-full bg-white border-2 border-black rounded-xl px-3 py-1.5 font-mono text-xs font-bold text-[#1F1A17] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-mono text-xs font-bold text-[#5C534E] mb-1.5">
              collections (curated boxes — pick any):
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {allCollections.length === 0 ? (
                <span className="font-mono text-[11px] text-[#625852]">
                  no collections yet — create one below (e.g. short-film-ideas)
                </span>
              ) : (
                allCollections.map((col) => {
                  const isChecked = selectedCollectionIds.includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onToggleCollection(col.id)}
                      className={`px-2.5 py-1 rounded-full border-2 border-black font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                        isChecked
                          ? "bg-[#E5E0FA] text-[#1F1A17]"
                          : "bg-white text-[#5C534E] hover:bg-[#FAF6EC]"
                      }`}
                    >
                      {isChecked ? "✓ " : "+ "}
                      {col.name}
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCollection();
                  }
                }}
                placeholder="new collection name..."
                className="min-w-0 flex-1 bg-white border border-black rounded-full px-3 py-1 font-mono text-xs text-[#1F1A17] placeholder-[#625852] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCollection}
                disabled={!newCollectionName.trim() || isCreatingCollection}
                className="px-3 py-1 rounded-full border-2 border-black bg-[#FAF6EC] font-mono text-xs font-bold text-[#1F1A17] hover:bg-[#F6C344] cursor-pointer disabled:opacity-50"
              >
                {isCreatingCollection ? "adding..." : "+ add"}
              </button>
            </div>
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
              onChange={(e) => onChangeEditContent(e.target.value)}
              className="w-full bg-white border-2 border-black rounded-xl p-3 text-sm text-[#1F1A17] focus:outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onCheckModalConnections}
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
                    onClick={() => onOpenConnectedThought(mc.thought)}
                    className="bg-[#FAF6EC] border border-black rounded-xl p-2.5 cursor-pointer hover:bg-[#F7F3E8]"
                  >
                    <p className="text-xs text-[#1F1A17] line-clamp-2">“{mc.thought.content}”</p>
                    <p className="font-mono text-[10px] font-bold text-[#4E6E49] mt-1">
                      🌱 {mc.linkReason} (
                      {normalizeTag(mc.thought.category?.name || mc.thought.collection || "general")})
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
                onClick={onSaveAsSeparateTextNote}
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
                onClick={onClose}
                className="px-4 py-1.5 rounded-full border-2 border-black bg-white text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#F7F3E8] cursor-pointer"
              >
                cancel
              </button>
              <button
                type="button"
                onClick={onUpdateThought}
                className="px-4 py-1.5 rounded-full border-2 border-black bg-[#F6C344] text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#f0b929] cursor-pointer"
              >
                {saving ? "saving..." : "save changes"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}