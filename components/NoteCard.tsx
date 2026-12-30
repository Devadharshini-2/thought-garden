import { useState } from "react";
import type { Thought } from "../types/garden";
import { ThoughtCard, type ThoughtCardProps } from "./ThoughtCard";

export function groupNotes(pool: Thought[]) {
  const groups = new Map<string, Thought[]>();
  for (const t of pool) {
    const key = t.image_url
      ? "image:" + t.id
      : "group:" + (t.group_title || "").toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  return [...groups.values()];
}

type Props = Omit<ThoughtCardProps, "thought"> & {
  titles: string[];
  entries: Thought[];
  pool: Thought[];
  retry: (batch: Thought[]) => void;
  searching: boolean;
  move: (t: Thought, title: string) => void;
};

export function NoteCard({
  titles,
  entries,
  pool,
  retry,
  searching,
  move,
  ...actions
}: Props) {
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const title = entries[0].group_title || "Needs organization";
  function entry(t: Thought) {
    return (
      <ThoughtCard
        key={t.id}
        thought={t}
        {...actions}
        titles={titles}
        move={move}
      />
    );
  }
  if (entries[0].image_url) return entry(entries[0]);
  const members = searching
    ? pool.filter(
        (t) =>
          (t.group_title || "Needs organization").toLowerCase() ===
          title.toLowerCase(),
      )
    : entries;
  const ordered = searching
    ? [...entries, ...members.filter((t) => !entries.includes(t))]
    : members;
  const pending = ordered.filter((t) => !t.group_title && !t.group_manual);
  return (
    <article className="min-w-0 self-start bg-white border-2 border-black rounded-xl p-4 shadow-[3px_3px_0px_#000] text-sm [overflow-wrap:anywhere]">
      {!!pending.length && (
        <button
          className="font-mono underline text-xs py-3"
          onClick={() => {
            const start = offset % pending.length;
            retry(
              [...pending.slice(start), ...pending.slice(0, start)].slice(0, 5),
            );
            setOffset(start + 5);
          }}
        >
          retry organizing ({Math.min(5, pending.length)})
        </button>
      )}
      <button
        className="flex items-center gap-2 w-full text-left cursor-pointer"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span aria-hidden>{expanded ? "▼" : "▶"}</span>
        <strong className="flex-1">
          {entries.some((t) => t.is_pinned) ? "📌 " : ""}
          {title}
        </strong>
        <span className="font-mono text-xs">{members.length}</span>
      </button>
      {!entries[0].group_title && (
        <p className="mt-2 text-xs font-mono text-[#5C534E]">
          Choose a category from each entry’s ••• menu.
        </p>
      )}
      {!expanded && !searching && (
        <p className="line-clamp-3 mt-2 leading-relaxed">
          {entries
            .slice(0, 4)
            .map((t) => t.content)
            .join(" · ")}
        </p>
      )}
      {(expanded || searching) && (
        <div className="grid gap-4 mt-3">
          {(expanded ? ordered : entries).map((t) => (
            <div key={t.id}>
              {entry(t)}
              {pending.length > 1 && !t.group_manual && !t.group_title && (
                <button
                  className="font-mono underline text-xs py-3"
                  onClick={() => retry([t])}
                >
                  retry this thought
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
