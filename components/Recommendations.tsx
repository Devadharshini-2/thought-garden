import { supabase } from "../lib/supabase";
import { useState, useEffect, useEffectEvent, useRef } from "react";
import { generate } from "../services/aiService";
import {
  due,
  nextSeed,
  crossoverSources,
  type History,
} from "../services/discovery";
import type { Thought } from "../types/garden";

type Daily = {
  at?: number;
  date?: string;
  ids: string[];
  text: string;
  history?: string[][];
  lease?: number;
  version?: string;
};
const settings = () => supabase.from("garden_settings");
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
  const [history, setHistory] = useState<History>([]);
  const [selected, select] = useState<string[]>([]);
  const [manual, setManual] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, search] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const running = useRef(false);
  const chosen = selected.flatMap((id) =>
    pool.filter((t) => String(t.id) === String(id)),
  );
  async function run(mode: "auto" | "another" | "refresh" | "manual") {
    if (
      running.current ||
      !pool.length ||
      (mode === "manual" && chosen.length < 2)
    )
      return;
    running.current = true;
    setBusy(true);
    report("");
    try {
      if (mode === "manual") {
        const text = await generate("crossover", "", chosen);
        if (text) setManual(text);
        else report("Crossover unavailable. Try again later.");
        return;
      }
      const { data } = await settings()
        .select("daily,recent")
        .eq("user_id", userId)
        .maybeSingle()
        .throwOnError();
      const last: Daily = data?.daily ?? { ids: [], text: "" };
      setDaily(last);
      const recent: History = Array.isArray(data?.recent)
        ? data.recent.filter((h: History[number]) => h?.at)
        : [];
      setHistory(recent);
      if (
        mode === "another" ||
        due(recent[0]?.at) ||
        !pool.some((t) => t.id === recent[0]?.id)
      ) {
        let visits = {};
        try {
          visits = JSON.parse(
            localStorage.getItem("garden-visits:" + userId) || "{}",
          );
        } catch {}
        const next = nextSeed(pool, recent, visits);
        setHistory(next);
        await settings()
          .upsert({ user_id: userId, recent: next })
          .throwOnError();
      }
      if (
        mode === "another" ||
        pool.length < 2 ||
        Number(last.lease) > Date.now()
      )
        return;
      if (
        mode !== "refresh" &&
        last.text &&
        !due(last.at || Date.parse(last.date || "") || 0)
      )
        return;
      const previous = [last.ids, ...(last.history ?? [])]
        .filter((ids) => ids.length)
        .slice(0, 12);
      const notes = crossoverSources(pool, previous);
      if (notes.length < 2) return;
      // Compare-and-swap the JSON version so two devices cannot both spend a call.
      const version = crypto.randomUUID();
      const lock = settings()
        .update({ daily: { ...last, version, lease: Date.now() + 30000 } })
        .eq("user_id", userId);
      const { data: claimed } = await (
        last.version
          ? lock.eq("daily->>version", last.version)
          : lock.is("daily->>version", null)
      )
        .select("user_id")
        .maybeSingle()
        .throwOnError();
      if (!claimed) return;
      const text = await generate("crossover", "", notes);
      const next = text
        ? {
            text,
            version,
            at: Date.now(),
            ids: notes.map((t) => t.id),
            history: previous,
          }
        : { ...last, version, lease: Date.now() + 60000 };
      await settings()
        .update({ daily: next })
        .eq("user_id", userId)
        .eq("daily->>version", version)
        .select("user_id")
        .single()
        .throwOnError();
      setDaily(next);
      if (!text) report("Crossover unavailable. Try again in a minute.");
    } catch {
      report("Could not sync recommendations. Try again later.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const check = useEffectEvent(() => void run("auto"));
  const available = Math.min(2, pool.length);
  useEffect(() => {
    if (!available) return;
    const resume = () => {
      if (!document.hidden) check();
    };
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, [userId, available]);
  const seed = pool.find((t) => t.id === history[0]?.id);
  const seedMissing = !!history.length && !seed;
  useEffect(() => {
    if (seedMissing && !busy && !error) queueMicrotask(check);
  }, [seedMissing, busy, error]);
  const sources =
    daily?.ids.flatMap((id) =>
      pool.filter((t) => String(t.id) === String(id)),
    ) ?? [];
  function idea(text: string, notes: Thought[], custom = false) {
    return (
      <div className="mt-3 flex flex-col items-start gap-2 [overflow-wrap:anywhere]">
        <p className="leading-relaxed mb-1">{text}</p>
        {notes.map((t, i) => (
          <button
            key={t.id}
            className="max-w-full py-2 text-left underline cursor-pointer"
            onClick={() => open(t)}
          >
            {i + 1}. {t.content}
          </button>
        ))}
        <div className="flex flex-wrap gap-4 font-bold">
          <button className="py-2" onClick={() => save(text)}>
            + plant idea
          </button>
          <button
            disabled={busy}
            onClick={() => run(custom ? "manual" : "refresh")}
          >
            regenerate
          </button>
          {custom && (
            <button
              disabled={busy}
              onClick={() => {
                setManual("");
                select([]);
                search("");
              }}
            >
              dismiss
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="font-mono text-sm leading-5 text-[#1F1A17]">
      {seed && (
        <div className="flex gap-2 items-baseline">
          <button
            className="mb-3 text-left block truncate w-full bg-[#EBF5E6] text-[#1F1A17] border border-[#4E6E49] rounded-xl p-2 cursor-pointer"
            onClick={() => open(seed)}
          >
            <strong>🌱 forgotten seed</strong> · {seed.content}
          </button>
          {pool.length > 1 && (
            <button
              disabled={busy}
              className="shrink-0 py-3 underline"
              onClick={() => run("another")}
            >
              another
            </button>
          )}
        </div>
      )}
      {daily?.text && sources.length === daily.ids.length && (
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

          {idea(daily.text, sources)}
        </details>
      )}
      {pool.length >= 2 && (
        <details
          onToggle={(event) => setPickerOpen(event.currentTarget.open)}
          className="mb-3 rounded-xl border border-[#806120] bg-[#FFF8E1] px-3"
        >
          <summary className="cursor-pointer py-3 font-bold">
            Choose thoughts for a crossover
          </summary>
          {!pickerOpen ? null : manual ? (
            idea(manual, chosen, true)
          ) : (
            <>
              <input
                className="w-full border rounded-lg p-2 text-base"
                aria-label="Search thoughts or categories"
                placeholder="Search thoughts or categories"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="max-h-[36dvh] overflow-auto">
                {pool
                  .filter((t) =>
                    (t.group_title + " " + t.content)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((t) => {
                    const checked = selected.includes(t.id);
                    return (
                      <label
                        className="flex gap-3 items-center py-3 border-b [overflow-wrap:anywhere]"
                        key={t.id}
                      >
                        <input
                          type="checkbox"
                          className="size-5 shrink-0"
                          disabled={busy || (!checked && selected.length >= 5)}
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
              <button
                className="py-3 font-bold disabled:opacity-60"
                disabled={busy || chosen.length < 2}
                onClick={() => run("manual")}
              >
                Generate Crossover ({chosen.length}/5)
              </button>
            </>
          )}
        </details>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}
