import { useState } from "react";
import { ask } from "../services/aiService";

export function LinkPreview({
  url,
  append,
}: {
  url: string;
  append: (text: string) => void;
}) {
  const [info, setInfo] = useState<{
    title: string;
    description: string;
    text: string;
  }>();
  const [summary, setSummary] = useState("");
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  async function preview() {
    setBusy(true);
    report("Reading public page…");
    const result = await ask("preview", url);
    if (result && (result.title || result.description || result.text)) {
      setInfo(result);
      report(result.text ? "" : "Only public metadata was available.");
    } else
      report(
        "No public preview available. Keep the URL and add your own description.",
      );
    setBusy(false);
  }
  const content = info
    ? [info.title, info.description, info.text].filter(Boolean).join("\n\n")
    : "";
  return (
    <div className="mb-3 p-3 border rounded-xl bg-[#EBF5E6] text-sm [overflow-wrap:anywhere]">
      <b>Source · </b>
      {url}
      {!info ? (
        <button
          type="button"
          disabled={busy}
          className="block underline py-2"
          onClick={preview}
        >
          Preview link
        </button>
      ) : (
        <>
          <div className="my-2 whitespace-pre-wrap overflow-auto max-h-40">
            {content}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="underline"
              onClick={() => append(content)}
            >
              Add to thought
            </button>
            {info.text && !summary && (
              <button
                type="button"
                className="underline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  report("Summarizing…");
                  const result = await ask("summary", content.slice(0, 8000));
                  const next =
                    typeof result?.text === "string" ? result.text.trim() : "";
                  setSummary(next);
                  report(
                    next
                      ? ""
                      : "Summary unavailable. You can still save the link.",
                  );
                  setBusy(false);
                }}
              >
                Summarize with AI
              </button>
            )}
          </div>
          {summary && (
            <p>
              AI summary · {summary}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => append(summary)}
              >
                Add summary
              </button>
            </p>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
