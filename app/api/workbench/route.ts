import { NextResponse } from "next/server";

interface ThoughtItem {
  id: string;
  content: string;
  collection?: string | null;
  created_at?: string;
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "are", "was",
  "were", "been", "have", "has", "had", "not", "but", "what", "when",
  "where", "who", "why", "how", "all", "any", "both", "each", "few",
  "more", "most", "other", "some", "such", "into", "over", "after",
  "about", "notes", "note", "thoughts", "thought", "find", "show",
]);

function getDirectMatches(
  topic: string,
  thoughts: ThoughtItem[]
): Array<{ id: string; relevance: string }> {
  const words = topic
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

  if (words.length === 0) return [];

  const scored: Array<{ id: string; relevance: string; score: number }> = [];

  for (const t of thoughts) {
    const contentLower = (t.content || "").toLowerCase();
    const catLower = (t.collection || "").toLowerCase();

    const matchedCats = words.filter((w) => catLower.includes(w));
    const matchedWords = words.filter((w) => contentLower.includes(w));
    const score = matchedCats.length * 3 + matchedWords.length * 2;

    if (score > 0) {
      scored.push({
        id: String(t.id).trim(),
        relevance:
          matchedCats.length > 0
            ? `Filed under #${t.collection}`
            : `Mentions "${matchedWords[0]}"`,
        score,
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 15)
    .map(({ id, relevance }) => ({ id, relevance }));
}

async function callGroq(apiKey: string, prompt: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        temperature: 0.15,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      return { ok: false as const, error: `HTTP ${res.status}` };
    }

    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true as const, text };
  } catch (err: any) {
    return {
      ok: false as const,
      error: err?.name === "AbortError" ? "Timeout" : "Network error",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  try {
    const { topic, thoughts = [] } = (await req.json()) as {
      topic: string;
      thoughts?: ThoughtItem[];
    };

    if (!topic?.trim() || thoughts.length === 0) {
      return NextResponse.json({ matches: [] });
    }

    const directMatches = getDirectMatches(topic, thoughts);
    const groqKey = process.env.GROQ_API_KEY?.trim();

    if (!groqKey) {
      return NextResponse.json({
        matches: directMatches,
        source: "fallback-no-groq-key",
      });
    }

    const fullArchive = thoughts.map((t) => ({
      id: String(t.id).trim(),
      category: t.collection || "general",
      content: t.content,
    }));

    const prompt = [
      "You are the semantic search engine for a personal Thought Garden.",
      "Read EVERY note in the archive carefully and return ONLY the notes that genuinely relate by meaning, theme, emotion, or category to the user's query—even if exact query words are not used.",
      "Rank results from strongest match to weakest match. Do NOT force unrelated notes just to fill space.",
      'Return ONLY valid JSON: {"matches":[{"id":"exact-id-from-archive","relevance":"concise 6-12 word reason why this note matches"}]}',
      `Query: "${topic.trim()}"`,
      `All Notes (${fullArchive.length}): ${JSON.stringify(fullArchive)}`,
    ].join("\n");

    const groqRes = await callGroq(groqKey, prompt);
    const validIds = new Set(thoughts.map((t) => String(t.id).trim()));
    const mergedMap = new Map<string, { id: string; relevance: string }>();

    if (groqRes.ok) {
      const jsonMatch = groqRes.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.matches)) {
            for (const m of parsed.matches) {
              const cleanId = String(m.id || "").trim();
              if (cleanId && validIds.has(cleanId)) {
                mergedMap.set(cleanId, {
                  id: cleanId,
                  relevance: m.relevance || "Connected by meaning.",
                });
              }
            }
          }
        } catch {
          // fall through to directMatches
        }
      }
    }

    for (const dm of directMatches) {
      if (!mergedMap.has(dm.id)) {
        mergedMap.set(dm.id, dm);
      }
    }

    return NextResponse.json({
      matches: Array.from(mergedMap.values()).slice(0, 15),
      source: groqRes.ok ? "groq:gpt-oss-20b" : "fallback",
    });
  } catch {
    return NextResponse.json(
      { error: "Seed gathering failed" },
      { status: 500 }
    );
  }
}