import { useState } from "react";
import type { Thought } from "../types/garden";
export function ThoughtPicker({
  pool,
  selected,
  select,
  busy,
  limit = 5,
}: {
  pool: Thought[];
  selected: string[];
  select: (ids: string[]) => void;
  busy: boolean;
  limit?: number;
}) {
  const [query, search] = useState("");
  const matches = pool.filter((t) =>
    ((t.group_title || "") + " " + t.content)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      {" "}
      <input
        className="w-full border rounded-lg p-2 text-base"
        aria-label="Search thoughts or categories"
        placeholder="Search thoughts or categories"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="max-h-[36dvh] overflow-auto">
        {!matches.length && (
          <p className="py-4 text-sm">
            No matching thoughts. Try another phrase.
          </p>
        )}
        {matches.map((t) => {
          if (limit === 1)
            return (
              <button
                key={t.id}
                disabled={busy}
                className="w-full py-3 border-b text-left flex gap-2 items-center justify-between"
                onClick={() => select([t.id])}
              >
                <span className="line-clamp-3 [overflow-wrap:anywhere]">
                  {t.group_title && <b>{t.group_title} · </b>}
                  {t.content}
                </span>
                <span aria-hidden>→</span>
              </button>
            );
          const checked = selected.includes(t.id);
          return (
            <label
              className="flex gap-3 items-center py-3 border-b [overflow-wrap:anywhere]"
              key={t.id}
            >
              <input
                type="checkbox"
                className="size-5 shrink-0"
                disabled={busy || (!checked && selected.length >= limit)}
                checked={checked}
                onChange={() =>
                  select(
                    checked
                      ? selected.filter((id) => id !== t.id)
                      : [...selected, t.id],
                  )
                }
              />
              <span className="line-clamp-3">
                {t.group_title && <b>{t.group_title} &middot; </b>}
                {t.content}
              </span>
            </label>
          );
        })}
      </div>
    </>
  );
}
