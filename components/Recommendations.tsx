import { useState, useEffect } from "react";
import { generate } from "../services/aiService";
import { forgotten } from "../services/discovery";
import type { Thought } from "../types/garden";

type Daily = {
  date: string;
  ids: string[];
  revisions: number[];
  text: string;
  seed?: string;
};
const key = "garden-daily:" + process.env.NEXT_PUBLIC_SUPABASE_URL;
let pending: Promise<Daily> | undefined;

async function choose(pool: Thought[]): Promise<Daily> {
  const date = new Date().toDateString();
  const last: Daily | null = JSON.parse(localStorage.getItem(key) || "null");
  if (last?.date === date && (last.ids.length > 0 || pool.length < 2))
    return last;
  const recent: string[] = JSON.parse(
    localStorage.getItem(key + ":recent") || "[]",
  );
  const seed = forgotten(pool, recent);
  if (seed)
    localStorage.setItem(
      key + ":recent",
      JSON.stringify([String(seed.id), ...recent].slice(0, 4)),
    );
  else
    localStorage.setItem(key + ":recent", JSON.stringify(recent.slice(0, -1)));
  const pick = (notes: Thought[]) =>
    notes[Math.floor(Math.random() * notes.length)];
  const fresh = pool.filter((t) => !last?.ids.includes(String(t.id)));
  const a = pick(fresh.length ? fresh : pool);
  const rest = pool.filter((t) => t.id !== a.id && t.content !== a.content);
  const diverse = rest.filter((t) => t.collection !== a.collection);
  const b = pick(diverse.length ? diverse : rest);
  const ids = b ? [String(a.id), String(b.id)] : [];
  const daily = {
    date,
    ids,
    revisions: b ? [a.revision, b.revision] : [],
    text: "",
    seed: seed ? String(seed.id) : undefined,
  };
  localStorage.setItem(key, JSON.stringify(daily));
  if (b && !(last && ids.every((id) => last.ids.includes(id))))
    daily.text = await generate("crossover", "", [a, b]);
  localStorage.setItem(key, JSON.stringify(daily));
  return daily;
}
export function Recommendations({
  pool,
  open,
  save,
}: {
  pool: Thought[];
  open: (t: Thought) => void;
  save: (text: string) => void;
}) {
  const [daily, setDaily] = useState<Daily>();
  useEffect(() => {
    if (!pool.length) return;
    pending ??= choose(pool).finally(() => {
      pending = undefined;
    });
    pending.then(setDaily).catch(() => {});
  }, [pool]);
  if (!daily) return null;
  const seed = pool.find((t) => String(t.id) === daily.seed);
  const sources = pool.filter(
    (t) =>
      daily.ids.includes(String(t.id)) &&
      daily.revisions?.[daily.ids.indexOf(String(t.id))] === t.revision,
  );
  return (
    <div className="font-mono text-sm leading-5 text-[#1F1A17]">
      {seed && (
        <button
          className="mb-3 text-left block truncate w-full bg-[#EBF5E6] text-[#1F1A17] border border-[#4E6E49] rounded-xl p-2 cursor-pointer"
          onClick={() => open(seed)}
        >
          <strong>🌱 forgotten seed</strong> · {seed.content}
        </button>
      )}
      {daily.text && sources.length === 2 && (
        <details className="mb-3 bg-[#FFF8E1] text-[#1F1A17] border border-[#806120] rounded-xl p-2">
          <summary className="cursor-pointer text-[#1F1A17]">
            <strong>AI crossover</strong> · {daily.text.slice(0, 65)}{daily.text.length > 65 && "…"}
          </summary>
          <p className="py-2 text-[#1F1A17]">{daily.text}</p>
          {sources.map((t) => (
            <button
              key={t.id}
              className="text-left line-clamp-2 underline text-[#1F1A17] cursor-pointer"
              onClick={() => open(t)}
            >
              {t.content}
            </button>
          ))}
          <button className="mt-2 font-bold text-[#1F1A17] cursor-pointer" onClick={() => save(daily.text)}>
            + plant idea
          </button>
        </details>
      )}
    </div>
  );
}
