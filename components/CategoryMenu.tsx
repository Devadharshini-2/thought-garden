import { useState } from "react";

interface Props {
  titles: string[];
  selected: string;
  select: (title: string) => void;
  manage: (
    operation: string,
    original: string,
    destination: string,
  ) => Promise<boolean>;
  busy: boolean;
  occupied: Set<string>;
  capture: boolean;
}

export function CategoryMenu({
  titles,
  selected,
  select,
  manage,
  busy,
  occupied,
  capture,
}: Props) {
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const clean = name.trim().replace(/\s+/g, " ");
  const valid =
    clean &&
    clean.toLowerCase() !== "needs organization" &&
    !titles.some((t) => t.toLowerCase() === clean.toLowerCase());
  async function apply(operation: string) {
    const destination = operation === "merge" ? target : clean;
    const ok = await manage(operation, source, destination);
    if (ok === false) return;
    if (operation === "create" && capture) select(destination);
    else if (source && selected === source && operation !== "create")
      select(operation === "delete" ? "" : destination);
    setName("");
    setSource("");
    setTarget("");
  }
  return (
    <details className="mb-3 font-mono text-xs text-[#5C534E] [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-bold">
        {capture
          ? "category: " + (selected || "Auto-categorize")
          : "manage categories"}
      </summary>
      <fieldset
        disabled={busy}
        className="mt-2 flex flex-wrap items-center gap-2 [&_select]:max-w-full [&_select]:min-w-0 [&_select]:border [&_select]:rounded-lg [&_select]:p-1 [&_button]:underline [&_button]:cursor-pointer [&_button:disabled]:hidden"
      >
        {capture && (
          <label className="w-full">
            save thought or OCR text in{" "}
            <select
              aria-label="Capture category"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Auto-categorize</option>
              {titles.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <input
          aria-label="Category name"
          placeholder="new category name"
          maxLength={80}
          className="border rounded-lg bg-white p-1 min-w-0 max-w-full"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button disabled={!valid} onClick={() => apply("create")}>
          create category
        </button>
        {!!titles.length && (
          <div className="w-full flex flex-wrap items-center gap-2">
            <select
              aria-label="Manage category"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setTarget("");
              }}
            >
              <option value="">manage…</option>
              {titles.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {source && (
              <>
                <button disabled={!valid} onClick={() => apply("rename")}>
                  rename to {clean}
                </button>
                {!occupied.has(source) && (
                  <button onClick={() => apply("delete")}>
                    delete empty category
                  </button>
                )}
                {titles.length > 1 && (
                  <select
                    aria-label="Merge destination"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">merge into…</option>
                    {titles
                      .filter((t) => t !== source)
                      .map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                  </select>
                )}
                {target && (
                  <button
                    onClick={() => {
                      if (confirm("Merge " + source + " into " + target + "?"))
                        void apply("merge");
                    }}
                  >
                    merge categories
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </fieldset>
    </details>
  );
}
