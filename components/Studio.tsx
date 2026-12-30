import { ThoughtPicker } from "./ThoughtPicker";
import type { Thought } from "../types/garden";
export function Studio({
  tab,
  pool,
  evolve,
  open,
}: {
  tab: string;
  pool: Thought[];
  evolve: (t: Thought) => void;
  open: (t: Thought) => void;
}) {
  const modes = [
    [
      "studio.",
      "AI Crossover",
      "Combine different thoughts to discover something unexpected. Open the daily idea or pick 2–5 thoughts.",
    ],
    [
      "evolution.",
      "Idea Evolution",
      "Pick one idea to develop. Add optional supporting thoughts, then edit and save a linked version.",
    ],
    [
      "roots.",
      "Root Connections",
      "Pick a thought to see its links. Choose Find root connections in the editor to look for more.",
    ],
    [
      "explore.",
      "Explore Workbench",
      "Ask a question, select relevant thoughts, then synthesize the results.",
    ],
  ];
  const mode = modes.find(([id]) => id === tab);
  if (!mode) return null;
  return (
    <div className="mb-4 text-sm">
      <h1 className="font-bold text-lg">AI Studio</h1>
      <div className="flex flex-wrap gap-2 my-3">
        {modes.map(([id, label]) => (
          <a
            key={id}
            href={"#" + id.slice(0, -1)}
            aria-current={id === tab ? "page" : undefined}
            className="garden-action"
          >
            {label}
          </a>
        ))}
      </div>
      <p className="mb-3">{mode[2]}</p>
      {(!pool.length || (tab === "studio." && pool.length < 2)) && (
        <p>
          Plant {tab === "studio." ? "two thoughts" : "your first thought"} on
          Home to get started.
        </p>
      )}
      {pool.length > 0 && (tab === "evolution." || tab === "roots.") && (
        <ThoughtPicker
          key={tab}
          pool={pool}
          limit={1}
          selected={[]}
          busy={false}
          select={([id]) => {
            const note = pool.find((t) => t.id === id);
            if (note) (tab === "roots." ? open : evolve)(note);
          }}
        />
      )}
    </div>
  );
}
