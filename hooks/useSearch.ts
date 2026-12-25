import { useEffect, useState } from "react";
import { search } from "../services/aiService";
import { localMatches } from "../services/discovery";
import type { Thought } from "../types/garden";

export function useSearch(pool: Thought[], query: string, explicit = false) {
  const term = query.trim();
  const [result, setResult] = useState<{
    term: string;
    pool: Thought[];
    matches: Thought[];
    answer: string;
  }>();
  const semantic =
    !!term &&
    (explicit ||
      /[?\s]/.test(term) ||
      (term.length >= 3 && !localMatches(term, pool).length));
  useEffect(() => {
    if (!semantic) return;
    let current = true;
    const timer = setTimeout(
      async () => {
        const data = await search(term, pool).catch(() => ({
          matches: localMatches(term, pool),
          answer: "",
        }));
        if (current) setResult({ term, pool, ...data });
      },
      explicit ? 0 : 600,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, pool, semantic, explicit]);
  const found = result?.term === term && result.pool === pool ? result : null;
  const matches = found?.matches ?? (term ? localMatches(term, pool) : pool);
  return {
    matches: explicit ? matches.slice(0, 8) : matches,
    answer: found?.answer,
    busy: semantic && !found,
  };
}
