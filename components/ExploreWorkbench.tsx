"use client";

import React, { useState } from "react";
import { normalizeTag, Thought } from "../types/garden";
import { useSearch } from "../hooks/useSearch";
import { generate } from "../services/aiService";

export function ExploreWorkbench({
  pool,
  save,
  formatTimestamp,
  onOpenThought,
}: {
  pool: Thought[];
  save: (text: string) => void;
  formatTimestamp: (s: string) => string;
  onOpenThought: (t: Thought) => void;
}) {
  const [wbTopic, onChangeWbTopic] = useState("");
  const [topic, setTopic] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [summary, setSummary] = useState("");
  const [summaryPool, setSummaryPool] = useState<Thought[]>();
  const [working, setWorking] = useState(false);
  const { matches, answer, busy: isGathering } = useSearch(pool, topic, true);
  const wbHasSearched = !!topic;
  const wbGathered = topic
    ? matches
        .map((thought, i) => ({
          thought,
          relevance: "source [" + (i + 1) + "]",
        }))
        .sort((a, b) =>
          (a.thought.collection || "").localeCompare(
            b.thought.collection || "",
          ),
        )
    : [];
  const selected = matches.filter((t) => !excluded.includes(t.id));
  function onGatherSeeds(e: React.FormEvent) {
    e.preventDefault();
    setTopic(wbTopic.trim());
    setExcluded([]);
    setSummary("");
  }
  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={onGatherSeeds}
        className="bg-[#FAF6EC] border-2 border-black rounded-2xl p-3.5 flex flex-col gap-2"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={wbTopic}
            onChange={(e) => onChangeWbTopic(e.target.value)}
            aria-label="Search all thoughts and images"
            placeholder="Ask a question or search by topic..."
            className="min-w-0 flex-1 bg-white border border-black rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-[#1F1A17] placeholder-[#625852] focus:outline-none"
          />
          <button
            type="submit"
            disabled={working || isGathering || !wbTopic.trim()}
            className="px-4 py-1.5 rounded-full border-2 border-black bg-[#F6C344] text-[#1F1A17] shadow-[2px_2px_0px_#000] font-mono text-xs font-bold hover:bg-[#f0b929] cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isGathering ? "gathering..." : "gather seeds ✨"}
          </button>
        </div>
        <span className="text-[11px] font-mono text-[#5C534E] px-1">
          searches {pool.length} notes by <b>meaning & context</b> — click any
          card to open
        </span>
      </form>

      {answer && <p className="text-sm">AI answer · {answer}</p>}
      {!!wbGathered.length && !isGathering && (
        <div className="text-xs font-mono bg-[#EBF5E6] p-3 rounded-xl">
          <button
            className="underline"
            disabled={!selected.length || working}
            onClick={async () => {
              setWorking(true);
              setSummaryPool(pool);
              setSummary(
                (await generate("synthesis", topic, selected)) ||
                  "AI unavailable.",
              );
              setWorking(false);
            }}
          >
            {working
              ? "thinking…"
              : "synthesize selected (" + selected.length + ")"}
          </button>
          {summary && summaryPool === pool && (
            <p>
              AI synthesis · {summary}{" "}
              {summary !== "AI unavailable." && (
                <button className="underline" onClick={() => save(summary)}>
                  + plant
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {wbHasSearched && !isGathering && wbGathered.length === 0 ? (
        <div className="py-8 text-center font-mono text-xs text-[#5C534E]">
          no matching seeds found in your archive yet—try a broader theme!
        </div>
      ) : (
        wbGathered.length > 0 && (
          <div className="flex flex-col gap-3">
            <span className="font-mono text-xs font-bold text-[#1F1A17]">
              found {wbGathered.length} matching{" "}
              {wbGathered.length === 1 ? "seed" : "seeds"}:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {wbGathered.map((item, i) => (
                <React.Fragment key={item.thought.id}>
                  {wbGathered[i - 1]?.thought.collection !==
                    item.thought.collection && (
                    <b className="col-span-full text-xs font-mono">
                      {item.thought.collection}
                    </b>
                  )}
                  <div
                    key={item.thought.id}
                    onClick={() => onOpenThought(item.thought)}
                    className="bg-white border-2 border-black rounded-xl p-3.5 shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between gap-2.5"
                  >
                    <input
                      type="checkbox"
                      aria-label={"select " + item.relevance}
                      disabled={working}
                      checked={!excluded.includes(item.thought.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        setSummary("");
                        setExcluded(
                          e.target.checked
                            ? excluded.filter((id) => id !== item.thought.id)
                            : [...excluded, item.thought.id],
                        );
                      }}
                    />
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
                        <span>
                          {
                            formatTimestamp(item.thought.created_at).split(
                              " • ",
                            )[0]
                          }
                        </span>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  );
}
