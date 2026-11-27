import { NextResponse } from "next/server";

interface ArchiveThought {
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
  "about", "just", "like", "your", "you", "they", "them",
]);

function fallbackConnections(
  seedText: string,
  archive: ArchiveThought[]
): Array<{ id: string; linkReason: string }> {
  const words = Array.from(
    new Set(
      seedText
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    )
  );

  if (words.length === 0) return [];

  const scored = archive
    .map((item) => {
      const textLower = (item.content || "").toLowerCase();
      const catLower = (item.collection || "").toLowerCase();
      const matched = words.filter((w) => textLower.includes(w) || catLower.includes(w));
      return {
        id: String(item.id).trim(),
        score: matched.length,
        word: matched[0],
      };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  return scored.map((s) => ({
    id: s.id,
    linkReason: s.word ? `Shares theme around "${s.word}"` : "Echoes a related idea",
  }));
}

async function callGroq(apiKey: string, prompt: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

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
        temperature: 0.2,
        max_tokens: 450,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) return { ok: false as const };
    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true as const, text };
  } catch {
    return { ok: false as const };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  try {
    const { seedText = "", archive = [] } = (await req.json()) as {
      seedText?: string;
      archive?: ArchiveThought[];
    };

    if (!seedText.trim() || archive.length === 0) {
      return NextResponse.json({ connections: [] });
    }

    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) {
      return NextResponse.json({
        connections: fallbackConnections(seedText, archive),
        source: "fallback-no-groq-key",
      });
    }

    // Send full note content across the archive so semantic links aren't missed
    const archivePayload = archive.map((t) => ({
      id: String(t.id).trim(),
      category: t.collection || "general",
      content: t.content,
    }));

    const prompt = [
      "You find up to 2 meaningful 'root connections' between a newly planted thought and existing notes in a personal Thought Garden.",
      "Read every note's full content and pick ONLY up to 2 genuinely related notes based on shared meaning, tension, emotion, metaphor, or theme—even without identical words.",
      "Do NOT force weak matches if nothing genuinely connects.",
      'Return ONLY valid JSON: {"connections":[{"id":"exact-id","linkReason":"concise 5-9 word connection"}]}',
      `New Seed: """${seedText.slice(0, 600)}"""`,
      `Existing Notes (${archivePayload.length}): ${JSON.stringify(archivePayload)}`,
    ].join("\n");

    const groqRes = await callGroq(groqKey, prompt);
    const validIds = new Set(archive.map((t) => String(t.id).trim()));

    if (groqRes.ok) {
      const jsonMatch = groqRes.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.connections)) {
            const clean = parsed.connections
              .map((c: { id?: string; linkReason?: string }) => {
                const id = String(c.id || "").trim();
                if (!id || !validIds.has(id)) return null;
                return {
                  id,
                  linkReason:
                    typeof c.linkReason === "string" && c.linkReason.trim()
                      ? c.linkReason.trim()
                      : "Connected by underlying theme",
                };
              })
              .filter(Boolean)
              .slice(0, 2);

            return NextResponse.json({
              connections: clean,
              source: "groq:gpt-oss-20b",
            });
          }
        } catch {
          // fall through
        }
      }
    }

    return NextResponse.json({
      connections: fallbackConnections(seedText, archive),
      source: "fallback",
    });
  } catch {
    return NextResponse.json({ connections: [] }, { status: 500 });
  }
}