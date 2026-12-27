import { supabase } from "../lib/supabase";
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
const pending = new Map<string, Promise<Daily>>();
async function choose(pool: Thought[], userId: string): Promise<Daily> {
  const { data } = await supabase
    .from("garden_settings")
    .select("daily,recent")
    .eq("user_id", userId)
    .maybeSingle();
  const date = new Date().toDateString();
  const last: Daily | null = data?.daily;
  if (last?.date === date && (last.ids.length > 0 || pool.length < 2))
    return last;
  const recent: string[] = data?.recent ?? [];
  const seed = forgotten(pool, recent);
  const next = seed
    ? [String(seed.id), ...recent].slice(0, 4)
    : recent.slice(0, -1);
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
  if (b && !(last && ids.every((id) => last.ids.includes(id))))
    daily.text = await generate("crossover", "", [a, b]);
  await supabase
    .from("garden_settings")
    .upsert({ user_id: userId, daily, recent: next });
  return daily;
}
export function Recommendations({
  userId,
  pool,
  open,
  save,
}: {
  userId: string;
  pool: Thought[];
  open: (t: Thought) => void;
  save: (text: string) => void;
}) {
  const [daily, setDaily] = useState<Daily>();
  useEffect(() => {
    if (!pool.length) return;
    const job =
      pending.get(userId) ??
      choose(pool, userId).finally(() => pending.delete(userId));
    pending.set(userId, job);
    let current = true;
    job
      .then((value) => {
        if (current) setDaily(value);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [pool, userId]);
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
        <details className="mb-3 bg-[#FFF8E1] text-[#1F1A17] border border-[#806120] rounded-xl p-3 sm:p-4 group [overflow-wrap:anywhere]">
          <summary className="flex items-center gap-2 cursor-pointer rounded focus-visible:outline-offset-4 list-none [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="text-xs group-open:rotate-90">
              ▶
            </span>
            <strong className="shrink-0">AI crossover</strong>
            <span className="min-w-0 truncate group-open:hidden">
              {daily.text}
            </span>
          </summary>
          <div className="mt-3 flex flex-col items-start gap-2">
            <p className="leading-relaxed mb-1">{daily.text}</p>
            {sources.map((t) => (
              <button
                key={t.id}
                className="max-w-full text-left underline text-[#1F1A17] cursor-pointer"
                onClick={() => open(t)}
              >
                {t.content}
              </button>
            ))}
            <button
              className="mt-2 font-bold text-[#1F1A17] cursor-pointer"
              onClick={() => save(daily.text)}
            >
              + plant idea
            </button>
          </div>
        </details>
      )}
    </div>
  );
}
