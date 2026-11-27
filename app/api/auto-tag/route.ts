import { NextResponse } from "next/server";

interface ExistingCategory {
  name: string;
  description?: string;
}

interface ExistingThoughtSummary {
  id: string;
  content: string;
}

function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join("-");
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function heuristicDuplicateCheck(
  content: string,
  existingThoughts: ExistingThoughtSummary[]
): { isDuplicate: boolean; matchedId?: string; reason?: string } {
  const targetNorm = content.toLowerCase().replace(/\s+/g, " ").trim();
  if (!targetNorm) return { isDuplicate: false };

  const targetTokens = tokenize(targetNorm);
  if (targetTokens.size === 0) return { isDuplicate: false };

  for (const t of existingThoughts) {
    const candidateNorm = (t.content || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!candidateNorm) continue;

    if (
      candidateNorm === targetNorm ||
      (targetNorm.length > 25 &&
        (candidateNorm.includes(targetNorm) || targetNorm.includes(candidateNorm)))
    ) {
      return {
        isDuplicate: true,
        matchedId: t.id,
        reason: "Matches an existing note almost word for word",
      };
    }

    const candTokens = tokenize(candidateNorm);
    let overlap = 0;
    for (const tok of targetTokens) {
      if (candTokens.has(tok)) overlap++;
    }
    const union = new Set([...targetTokens, ...candTokens]).size || 1;
    const jaccard = overlap / union;
    if (jaccard >= 0.78 && targetTokens.size >= 4) {
      return {
        isDuplicate: true,
        matchedId: t.id,
        reason: "Very similar phrasing to a note already in your garden",
      };
    }
  }

  return { isDuplicate: false };
}

function heuristicCanonicalTag(
  content: string,
  existingCategories: ExistingCategory[]
): { tag: string; isNew: boolean; reason: string } {
  const existingNames = existingCategories
    .map((c) => normalizeTag(c.name))
    .filter(Boolean);

  const lower = content.toLowerCase();
  const keywordMap: Array<[string, string[]]> = [
    ["quotes", ["quote", "quoted", "saying", "words by", "—"]],
    ["ideas", ["idea", "concept", "what if", "build", "project", "app", "feature"]],
    ["books", ["book", "read", "reading", "chapter", "author", "novel", "page"]],
    ["reflection", ["feel", "feeling", "realize", "realized", "today", "lately", "think"]],
    ["stories", ["story", "scene", "character", "plot", "script", "film"]],
  ];

  let chosen = "general";
  for (const [canonical, hints] of keywordMap) {
    if (hints.some((h) => lower.includes(h))) {
      chosen = canonical;
      break;
    }
  }

  // Prefer an existing tag that is singular/plural or closely related
  for (const existing of existingNames) {
    if (existing === chosen) return { tag: existing, isNew: false, reason: "Filed under" };
    if (
      existing === chosen.replace(/s$/, "") ||
      chosen === existing.replace(/s$/, "") ||
      existing.includes(chosen) ||
      chosen.includes(existing)
    ) {
      return { tag: existing, isNew: false, reason: "Matched existing tag" };
    }
  }

  const alreadyExists = existingNames.includes(chosen);
  return {
    tag: chosen,
    isNew: !alreadyExists,
    reason: alreadyExists ? "Filed under" : "Created tag",
  };
}

export async function POST(req: Request) {
  try {
    const {
      content = "",
      existingCategories = [],
      existingThoughts = [],
      consolidateOnly = false,
      currentCategoryMap = {},
    } = (await req.json()) as {
      content?: string;
      existingCategories?: ExistingCategory[];
      existingThoughts?: ExistingThoughtSummary[];
      consolidateOnly?: boolean;
      currentCategoryMap?: Record<string, string>;
    };

    const groqKey = process.env.GROQ_API_KEY?.trim();

    // Mode A: Automatic AI tag deduplication/renaming across existing tags
    if (consolidateOnly) {
      const tags = Array.from(
        new Set(
          existingCategories
            .map((c) => normalizeTag(c.name))
            .filter(Boolean)
        )
      );
      if (tags.length < 2 || !groqKey) {
        return NextResponse.json({ renames: {} });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);

      try {
        const prompt = [
          "You clean up category tags in a personal note app.",
          "Given a list of existing lowercase tags, find ONLY redundant duplicates, singular/plural variants, or near-identical tags (e.g., 'quote' -> 'quotes', 'project-ideas' -> 'ideas', 'book-notes' -> 'books').",
          "Pick the cleaner, broader existing tag as the target. Never merge genuinely distinct topics.",
          'Return ONLY valid JSON: {"renames":{"old-tag":"target-tag"}}',
          `Tags: ${JSON.stringify(tags)}`,
          `Already mapped: ${JSON.stringify(currentCategoryMap)}`,
        ].join("\n");

        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: "openai/gpt-oss-20b",
            temperature: 0.1,
            max_tokens: 300,
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: prompt }],
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const rawText: string = data?.choices?.[0]?.message?.content?.trim() || "";
          const match = rawText.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]);
            const renames: Record<string, string> = {};
            if (parsed.renames && typeof parsed.renames === "object") {
              for (const [fromRaw, toRaw] of Object.entries(parsed.renames)) {
                const from = normalizeTag(String(fromRaw));
                const to = normalizeTag(String(toRaw));
                if (from && to && from !== to) {
                  renames[from] = to;
                }
              }
            }
            return NextResponse.json({ renames });
          }
        }
      } catch {
        // ignore
      } finally {
        clearTimeout(timer);
      }

      return NextResponse.json({ renames: {} });
    }

    if (!content.trim()) {
      return NextResponse.json({ tag: "general", isNew: false, duplicate: { isDuplicate: false } });
    }

    const fallbackDup = heuristicDuplicateCheck(content, existingThoughts);
    const fallbackTag = heuristicCanonicalTag(content, existingCategories);

    if (!groqKey) {
      return NextResponse.json({
        ...fallbackTag,
        duplicate: fallbackDup,
        source: "fallback",
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const catList = Array.from(
        new Set(existingCategories.map((c) => normalizeTag(c.name)).filter(Boolean))
      );
      const compactThoughts = existingThoughts.slice(0, 80).map((t) => ({
        id: String(t.id),
        content: t.content.slice(0, 280),
      }));

      const prompt = [
        "You organize notes in a personal Thought Garden. Do TWO things accurately:",
        "1. Pick ONE clean 1-2 word lowercase tag (letters/hyphens only, no '#'). ALWAYS reuse an existing category if it fits or is a singular/plural/synonym variant (e.g., use 'quotes' instead of 'quote', 'ideas' instead of 'project-ideas'). Only create a new tag when none fit.",
        "2. Check if the new note is nearly identical / a duplicate of an existing note in meaning and substance (not just sharing a common word).",
        'Return ONLY valid JSON: {"tag":"...","isNew":boolean,"reason":"short 3-6 word reason","isDuplicate":boolean,"matchedId":"id-or-empty","duplicateReason":"short reason if duplicate"}',
        `Existing tags: ${JSON.stringify(catList)}`,
        `Existing notes: ${JSON.stringify(compactThoughts)}`,
        `New note: """${content.slice(0, 600)}"""`,
      ].join("\n");

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          temperature: 0.15,
          max_tokens: 350,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const rawText: string = data?.choices?.[0]?.message?.content?.trim() || "";
        const match = rawText.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          const cleanTag = normalizeTag(String(parsed.tag || "")) || fallbackTag.tag;
          const existsInList = catList.includes(cleanTag);
          const isDuplicate = Boolean(parsed.isDuplicate) || fallbackDup.isDuplicate;
          const matchedId = String(parsed.matchedId || fallbackDup.matchedId || "").trim();

          return NextResponse.json({
            tag: cleanTag,
            isNew: !existsInList,
            reason:
              typeof parsed.reason === "string" && parsed.reason.trim()
                ? parsed.reason.trim()
                : fallbackTag.reason,
            duplicate: {
              isDuplicate,
              matchedId: matchedId || undefined,
              reason:
                typeof parsed.duplicateReason === "string" && parsed.duplicateReason.trim()
                  ? parsed.duplicateReason.trim()
                  : fallbackDup.reason || "Similar note already exists",
            },
            source: "groq:gpt-oss-20b",
          });
        }
      }
    } catch {
      // fall through
    } finally {
      clearTimeout(timer);
    }

    return NextResponse.json({
      ...fallbackTag,
      duplicate: fallbackDup,
      source: "fallback",
    });
  } catch {
    return NextResponse.json(
      { tag: "general", isNew: false, duplicate: { isDuplicate: false } },
      { status: 500 }
    );
  }
}