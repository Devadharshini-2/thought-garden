"use client";

import React, { useMemo, useState } from "react";
import { ExploreWorkbench } from "../components/ExploreWorkbench";
import { GardenBackground } from "../components/GardenBackground";
import { Navigation } from "../components/Navigation";
import { ThoughtCapture } from "../components/ThoughtCapture";
import { CategoryMenu } from "../components/CategoryMenu";
import { ImageGallery } from "../components/ImageGallery";
import { NoteCard, groupNotes } from "../components/NoteCard";
import { ThoughtEditor } from "../components/ThoughtEditor";
import { useCategories } from "../hooks/useCategories";
import { useThoughts } from "../hooks/useThoughts";
import { Thought } from "../types/garden";

import { Recommendations } from "../components/Recommendations";
import { useSearch } from "../hooks/useSearch";
import type { User } from "@supabase/supabase-js";
import { Owner } from "../components/Owner";
export default function HomePage() {
  return <Owner>{(user) => <Garden user={user} />}</Owner>;
}
function Garden({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState("home.");
  const [searchQuery, setSearchQuery] = useState("");
  const [archive, setThoughts] = useState<Thought[]>([]);
  const thoughts = useMemo(
    () => archive.filter((t) => !t.merged_into),
    [archive],
  );
  const textPool = useMemo(
    () => thoughts.filter((t) => !t.image_url),
    [thoughts],
  );
  const merged = archive.filter((t) => t.merged_into);

  const {
    savedCollections,
    setSavedCategories,
    setSavedCollections,
    manualCategory,
    setManualCategory,
    activeCollectionFilter,
    setActiveCollectionFilter,
    allCategories,
    gardenCollections,
    createCollection,
  } = useCategories(thoughts);

  const {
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
    retryGrouping,
    registry,
    manage,
    undoMerge,
    moveEntry,
    saveGenerated,
    editingThought,
    setEditingThought,
    editContent,
    setEditContent,

    editCollectionIds,
    toggleEditCollection,
    handleCreateAndAssignCollection,
    fileInputRef,
    handleSaveThought,
    handleImageUpload,

    retryImage,
    togglePin,
    toggleFavourite,
    deleteThought,
    openEditModal: editThought,
    handleCheckModalConnections,
    handleUpdateThought,
    handleVoiceInput,
  } = useThoughts({
    thoughts: archive,
    setThoughts,
    manualCategory,
    allCategories,
    savedCollections,
    setSavedCategories,
    setSavedCollections,
    createCollection,
    setActiveTab,
  });

  const gardenScene = GardenBackground({
    user,
    isExtracting,
    thoughtsCount: thoughts.length,
  });

  const formatTimestamp = (isoString: string) => {
    const date = new Date(isoString);
    return (
      date.toLocaleDateString([], { month: "short", day: "numeric" }) +
      " • " +
      date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  };

  const scope = useMemo(
    () =>
      thoughts.filter((t) => {
        if (activeTab === "images.") return Boolean(t.image_url);
        if (t.image_url) return false;
        if (activeTab === "favourites.") return t.is_favourite;
        if (activeTab === "garden.") {
          if (
            activeCollectionFilter !== "all" &&
            !(t.collections || []).some((c) => c.id === activeCollectionFilter)
          ) {
            return false;
          }
        }
        return true;
      }),
    [thoughts, activeTab, activeCollectionFilter],
  );
  const {
    matches: filteredThoughts,
    answer,
    busy,
  } = useSearch(scope, searchQuery);

  const occupied = new Set(
    archive.flatMap((t) =>
      !t.image_url && t.group_title ? [t.group_title] : [],
    ),
  );
  const titles = [
    ...new Set([...registry.map((g) => g.title), ...occupied]),
  ].sort((a, b) => a.localeCompare(b));
  function openEditModal(t: Thought) {
    try {
      const key = "garden-visits:" + user.id;
      const visits = JSON.parse(localStorage.getItem(key) || "{}");
      visits[t.id] = Date.now();
      localStorage.setItem(
        key,
        JSON.stringify(
          Object.fromEntries(
            Object.entries(visits).filter(
              ([, at]) => Number(at) > Date.now() - 30 * 86400000,
            ),
          ),
        ),
      );
    } catch {
      /* Device storage may be disabled. */
    }
    editThought(t);
  }
  const categoryMenu = (
    <CategoryMenu
      key={activeTab}
      titles={titles}
      selected={manualCategory}
      select={setManualCategory}
      manage={manage}
      busy={isSaving || isLoading}
      capture={activeTab === "home."}
    />
  );
  const notes = useMemo(
    () =>
      groupNotes(
        searchQuery.trim()
          ? filteredThoughts
          : [...filteredThoughts].sort(
              (a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned),
            ),
      ),
    [filteredThoughts, searchQuery],
  );
  const visibleThoughts =
    activeTab === "home." && !searchQuery.trim() ? notes.slice(0, 4) : notes;

  return (
    <main
      className={`relative min-h-screen w-full bg-gradient-to-b ${gardenScene.skyGradientClass} transition-colors duration-1000 flex flex-col justify-between overflow-hidden`}
    >
      {gardenScene.overlay}

      <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 pt-3 pb-24 flex flex-col md:flex-row items-center md:items-start justify-center gap-4 md:gap-10">
        <Navigation
          activeTab={activeTab}
          onSelectTab={(tabId) => {
            setActiveTab(tabId);
            setActiveCollectionFilter("all");
            setSearchQuery("");
          }}
        />

        <section className="text-[#1F1A17] min-w-0 w-full max-w-3xl bg-[#FFFDF7] border-2 border-black rounded-2xl shadow-[6px_6px_0px_#000] flex flex-col h-[clamp(540px,calc(100dvh-12rem),800px)] md:h-[clamp(580px,calc(100dvh-9rem),840px)] justify-between overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-2 sm:px-4 py-2.5 border-b-2 border-black bg-[#F7F3E8] shrink-0">
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-[#E88D72] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#F6C344] border-2 border-black" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#8BBF78] border-2 border-black" />
            </div>

            {activeTab === "images." ? (
              <span />
            ) : activeTab === "explore." ? (
              <span className="font-mono text-xs text-[#5C534E]">
                semantic search
              </span>
            ) : activeTab !== "home." ? (
              <div className="flex-1 min-w-0 max-w-xs relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`search ${activeTab.replace(".", "")}...`}
                  className="w-full bg-white border border-black rounded-full px-3 py-0.5 text-xs font-mono text-[#1F1A17] placeholder-[#625852] focus:outline-none"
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
              <div className="flex items-center gap-3 font-mono text-xs text-[#5C534E]">
                <span className="hidden sm:inline">
                  {thoughts.length} {thoughts.length === 1 ? "seed" : "seeds"}{" "}
                  planted
                </span>
                <button
                  type="button"
                  className="rounded-full border border-black bg-[#EBF5E6] px-2 py-1 font-bold text-[#1F1A17] hover:bg-[#F6C344] cursor-pointer"
                  onClick={() => setActiveTab("explore.")}
                >
                  semantic search
                </button>
              </div>
            )}

            <span className="font-mono text-sm font-bold text-[#1F1A17] shrink-0">
              {activeTab}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4">
            {isExtracting ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2">
                <span className="text-3xl animate-bounce">🔍</span>
                <p className="font-mono text-sm font-bold text-[#1F1A17]">
                  reading image...
                </p>
              </div>
            ) : isLoading ? (
              <div className="h-full flex items-center justify-center font-mono text-sm text-[#5C534E]">
                watering your garden...
              </div>
            ) : activeTab === "explore." ? (
              <ExploreWorkbench
                pool={textPool}
                save={saveGenerated}
                formatTimestamp={formatTimestamp}
                onOpenGroup={(title) => {
                  setActiveTab("garden.");
                  setActiveCollectionFilter("all");
                  setSearchQuery(title);
                }}
                onOpenThought={openEditModal}
              />
            ) : (
              <>
                {activeTab === "garden." && categoryMenu}
                {activeTab === "home." && (
                  <Recommendations
                    userId={user.id}
                    pool={textPool}
                    open={openEditModal}
                    save={saveGenerated}
                  />
                )}
                {activeTab === "garden." &&
                  !searchQuery.trim() &&
                  merged.length > 0 && (
                    <details className="font-mono text-xs mb-3 text-[#5C534E]">
                      <summary className="cursor-pointer">
                        merged originals ({merged.length}) · undo
                      </summary>
                      {merged.map((t) => (
                        <div key={t.id} className="p-2 border-b">
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {t.content}
                          </p>
                          {formatTimestamp(t.created_at)} ·{" "}
                          <button
                            className="underline"
                            onClick={() => undoMerge(t.id)}
                          >
                            restore separately
                          </button>
                        </div>
                      ))}
                    </details>
                  )}
                {busy && (
                  <p className="font-mono text-xs">searching by meaning…</p>
                )}
                {answer && (
                  <p className="bg-[#EBF5E6] p-3 rounded-xl mb-3 text-sm">
                    AI answer · {answer}
                  </p>
                )}
                {activeTab !== "images." && rootConnections.length > 0 && (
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
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                      {rootConnections.map((rc) => (
                        <div
                          key={rc.thought.id}
                          onClick={() => openEditModal(rc.thought)}
                          className="bg-white border border-black rounded-xl p-2.5 cursor-pointer hover:bg-[#FFFDF7] flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] text-[#5C534E]">
                              {
                                formatTimestamp(rc.thought.created_at).split(
                                  " • ",
                                )[0]
                              }
                            </span>
                          </div>
                          <p className="text-xs text-[#1F1A17] line-clamp-2">
                            “{rc.thought.content}”
                          </p>
                          <p className="font-mono text-[10px] font-bold text-[#1F1A17] bg-[#F6C344]/40 px-2 py-0.5 rounded">
                            ↳ {rc.linkReason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "garden." && gardenCollections.length > 0 && (
                  <div className="mb-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-[#5C534E] mr-0.5">
                        collections:
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveCollectionFilter("all")}
                        className={`px-3 py-1 rounded-full border-2 border-black font-mono text-[11px] font-bold cursor-pointer ${
                          activeCollectionFilter === "all"
                            ? "bg-[#E5E0FA] text-[#1F1A17]"
                            : "bg-[#FAF6EC] text-[#1F1A17] hover:bg-[#F7F3E8]"
                        }`}
                      >
                        all
                      </button>
                      {gardenCollections.map(({ collection, count }) => (
                        <button
                          key={collection.id}
                          type="button"
                          onClick={() =>
                            setActiveCollectionFilter(collection.id)
                          }
                          className={`px-3 py-1 rounded-full border-2 border-black font-mono text-[11px] font-bold cursor-pointer ${
                            activeCollectionFilter === collection.id
                              ? "bg-[#E5E0FA] text-[#1F1A17]"
                              : "bg-[#FAF6EC] text-[#1F1A17] hover:bg-[#F7F3E8]"
                          }`}
                        >
                          📦 {collection.name} ({count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "home." && visibleThoughts.length > 0 && (
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs font-bold text-[#5C534E]">
                      recent notes ({visibleThoughts.length} of {notes.length})
                    </span>
                    {notes.length > 4 && (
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
                        ? "try searching a different word, category, or collection."
                        : activeTab === "home."
                          ? "type a thought below, upload an image, or tap the lotus mic."
                          : "head to home to plant a new thought or upload an image."}
                    </p>
                  </div>
                ) : activeTab === "images." ? (
                  <ImageGallery
                    images={scope}
                    archive={archive}
                    retry={retryImage}
                    remove={deleteThought}
                    favourite={toggleFavourite}
                  />
                ) : (
                  <div className="columns-1 lg:columns-2 gap-4">
                    {visibleThoughts.map((entries) => (
                      <NoteCard
                        key={JSON.stringify([
                          activeTab,
                          searchQuery,
                          entries[0].group_title || "pending",
                        ])}
                        entries={entries}
                        titles={titles}
                        retry={retryGrouping}
                        pool={textPool}
                        searching={!!searchQuery.trim()}
                        move={moveEntry}
                        formatTimestamp={formatTimestamp}
                        onOpen={openEditModal}
                        togglePin={togglePin}
                        onToggleFavourite={toggleFavourite}
                        onDelete={deleteThought}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {activeTab === "home." && (
            <>
              <div className="px-4 sm:px-8 pt-2 max-h-40 overflow-y-auto shrink-0">
                {categoryMenu}
              </div>
              <ThoughtCapture
                thoughtText={thoughtText}
                onChangeThoughtText={setThoughtText}
                routingNotice={routingNotice}
                isSaving={isLoading || isSaving}
                isExtracting={isExtracting}
                isListening={isListening}
                fileInputRef={fileInputRef}
                onSubmit={async (e) => {
                  if (await handleSaveThought(e)) setManualCategory("");
                }}
                onImageUpload={async (e) => {
                  if (await handleImageUpload(e)) setManualCategory("");
                }}
                onVoiceInput={handleVoiceInput}
              />
            </>
          )}
        </section>
      </div>

      <ThoughtEditor
        saving={isSaving}
        editingThought={editingThought}
        editContent={editContent}
        onChangeEditContent={setEditContent}

        allCollections={savedCollections}
        selectedCollectionIds={editCollectionIds}
        onToggleCollection={toggleEditCollection}
        onCreateCollection={handleCreateAndAssignCollection}
        modalConnections={modalConnections}
        isCheckingModalLinks={isCheckingModalLinks}
        formatTimestamp={formatTimestamp}
        onClose={() => {
          if (!isSaving) setEditingThought(null);
        }}
        onCheckModalConnections={handleCheckModalConnections}
        onOpenConnectedThought={openEditModal}
        onUpdateThought={handleUpdateThought}
      />

      {gardenScene.meadow}
    </main>
  );
}
