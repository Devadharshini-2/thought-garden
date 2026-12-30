import { useState } from "react";

interface Props {
  titles: string[];
  selected: string;
  select: (title: string) => void;
  manage: (
    operation: string,
    original: string[],
    destination: string,
  ) => Promise<boolean>;
  busy: boolean;
  capture: boolean;
}

export function CategoryMenu({
  titles,
  selected,
  select,
  manage,
  busy,
  capture,
}: Props) {
  const [extra, setExtra] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const clean = name.trim().replace(/\s+/g, " ");
  const valid =
    clean &&
    clean.toLowerCase() !== "needs organization" &&
    !titles.some((t) => t.toLowerCase() === clean.toLowerCase());
  async function apply(operation: string) {
    const destination =
      operation === "delete"
        ? target
        : operation === "merge"
          ? target || clean
          : clean;
    const sources = operation === "merge" ? [source, ...extra] : [source];
    if (
      operation === "delete" &&
      !confirm(
        "Delete " +
          source +
          "? Keep all thoughts in " +
          (target || "Needs organization") +
          ".",
      )
    )
      return;
    if (
      operation === "merge" &&
      !confirm("Merge " + sources.join(", ") + " into " + destination + "?")
    )
      return;
    const ok = await manage(operation, sources, destination);
    if (ok === false) return;
    if (operation === "create" && capture) select(destination);
    else if (source && sources.includes(selected) && operation !== "create")
      select(destination);
    setExtra([]);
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
        className="min-w-0 [&_button]:min-h-10 [&_select]:min-h-10 mt-2 flex flex-wrap items-center gap-2 [&_select]:max-w-full [&_select]:min-w-0 [&_select]:border [&_select]:rounded-lg [&_select]:p-1 [&_button]:underline [&_button]:cursor-pointer [&_button:disabled]:hidden"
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
        {!capture && (
          <>
            {" "}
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
          </>
        )}
        {!capture && !!titles.length && (
          <div className="w-full flex flex-wrap items-center gap-2">
            <select
              aria-label="Manage category"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setExtra([]);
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
                <select
                  aria-label="Merge destination"
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    setExtra(extra.filter((t) => t !== e.target.value));
                  }}
                >
                  <option value="">move to Needs organization</option>
                  {titles
                    .filter((t) => t !== source)
                    .map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                </select>
                {!extra.length && (
                  <button onClick={() => apply("delete")}>
                    delete category
                  </button>
                )}
                {titles.length > 1 && (
                  <details className="w-full">
                    <summary className="cursor-pointer py-2">
                      merge categories
                    </summary>
                    <div className="max-h-40 overflow-auto">
                      {titles
                        .filter((t) => t !== source && t !== target)
                        .map((t) => (
                          <label key={t} className="flex gap-2 py-2">
                            <input
                              type="checkbox"
                              checked={extra.includes(t)}
                              onChange={() =>
                                setExtra(
                                  extra.includes(t)
                                    ? extra.filter((x) => x !== t)
                                    : [...extra, t],
                                )
                              }
                            />
                            {t}
                          </label>
                        ))}
                    </div>
                    <button
                      disabled={!target && !(valid && extra.length)}
                      onClick={() => apply("merge")}
                    >
                      merge into {target || clean}
                    </button>
                    {!target && (
                      <p>
                        Choose a destination above or enter a new name and
                        select another category.
                      </p>
                    )}
                  </details>
                )}
              </>
            )}
          </div>
        )}
      </fieldset>
    </details>
  );
}
