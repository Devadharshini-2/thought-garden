import { useState, useEffect, useEffectEvent, useRef } from "react";
import type { Thought } from "../types/garden";
import { completedWeek } from "../services/discovery";
import {
  listReflections,
  reflect,
  type Reflection,
} from "../services/reflections";

export function WeeklyReflection({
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
  const [rows, setRows] = useState<Reflection[]>([]);
  const [selected, select] = useState("");
  const [notice, setNotice] = useState("");
  const running = useRef(false);
  const [week, setWeek] = useState(() => completedWeek(pool).key);
  const current = rows.find((r) => r.week_start === (selected || week));
  async function check(manual: boolean) {
    if (running.current) return;
    running.current = true;
    try {
      const { key, notes } = completedWeek(pool);
      setWeek(key);
      setNotice("");
      const history = await listReflections(userId);
      setRows(history);
      if (notes.length < 2) {
        setNotice("At least two thoughts from last week are needed.");
        return;
      }
      const existing = history.find((r) => r.week_start === key);
      if (!manual && existing) {
        if (!existing.body)
          setNotice("No reflection yet. Retry after ten minutes.");
        return;
      }
      setNotice("Reflecting…");
      const next = await reflect(userId, key, notes, manual);
      if (next) setRows([next, ...history.filter((r) => r.week_start !== key)]);
      setNotice(next ? "" : "Please wait ten minutes between requests.");
    } catch {
      setNotice("Reflection unavailable. Try again in ten minutes.");
    } finally {
      running.current = false;
    }
  }
  const resume = useEffectEvent(() => void check(false));
  useEffect(() => {
    const visible = () => {
      if (!document.hidden) resume();
    };
    visible();
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [userId]);
  return (
    <details className="mb-3 rounded-xl border border-[#4E6E49] bg-[#EBF5E6] px-3 font-mono text-sm [overflow-wrap:anywhere]">
      <summary className="py-3 cursor-pointer font-bold">
        Weekly reflection
      </summary>
      <select
        className="max-w-full mb-2 p-2 rounded-lg border"
        aria-label="Reflection week"
        value={selected}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">Last week · {week}</option>
        {rows
          .filter((r) => r.body && r.week_start !== week)
          .map((r) => (
            <option key={r.week_start} value={r.week_start}>
              Week of {r.week_start}
            </option>
          ))}
      </select>
      {current?.body && (
        <>
          <p className="whitespace-pre-wrap leading-relaxed">{current.body}</p>
          {current.source_ids.map((id, i) => {
            const note = pool.find((t) => String(t.id) === id);
            return note ? (
              <button
                key={id}
                className="block truncate w-full text-left py-2 underline"
                onClick={() => open(note)}
              >
                {i + 1}. {note.content}
              </button>
            ) : null;
          })}
          <button
            className="py-3 mr-4 font-bold"
            onClick={() => save(current.body!)}
          >
            + plant insight
          </button>
        </>
      )}
      {!selected && (
        <>
          {notice && <p role="status">{notice}</p>}
          <button
            className="py-3 underline"
            disabled={
              notice === "Reflecting…" || completedWeek(pool).notes.length < 2
            }
            onClick={() => check(true)}
          >
            {current?.body ? "regenerate" : "generate reflection"}
          </button>
        </>
      )}
    </details>
  );
}
