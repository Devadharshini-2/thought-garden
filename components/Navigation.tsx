import { useState } from "react";

export const sections = {
  "garden.": "My Garden",
  "favourites.": "Favourites",
  "studio.": "AI Studio",
  "rediscover.": "Rediscover",
  "images.": "Gallery",
  "guide.": "Guide",
  "explore.": "Explore Workbench",
  "evolution.": "Idea Evolution",
  "roots.": "Root Connections",
};
const destinations = [
  ["/", "🌻", "Home"],
  ["/garden", "🌱", "My Garden"],
  ["/garden#studio", "✨", "AI Studio"],
  ["/garden#rediscover", "🍂", "Rediscover"],
  ["/garden#images", "🖼", "Gallery"],
  ["/garden#guide", "📖", "Guide"],
];
export function Navigation({ activeTab = "home." }: { activeTab?: string }) {
  const [more, setMore] = useState(false);
  return (
    <nav
      aria-label="Main"
      className="sticky top-2 z-20 flex w-full max-w-3xl items-center justify-center gap-1 md:flex-col md:w-40 md:gap-3 font-mono text-xs text-[#1F1A17]"
    >
      {destinations.map(([href, icon, label], i) => {
        const current =
          label === sections[activeTab as keyof typeof sections] ||
          (i === 0 && activeTab === "home.") ||
          (i === 1 && activeTab === "favourites.") ||
          (i === 2 && ["roots.", "explore.", "evolution."].includes(activeTab));
        return (
          <a
            key={href}
            href={i === 1 && activeTab !== "home." ? "#garden" : href}
            onClick={() => setMore(false)}
            aria-current={current ? "page" : undefined}
            className={`min-h-11 items-center justify-center md:justify-start flex-col md:flex-row md:w-full md:gap-2 flex-1 px-1 md:px-3 rounded-xl border-2 border-black shadow-[2px_2px_0_#000] font-bold hover:bg-[#FFF5D6] ${i > 2 ? "hidden md:flex" : "flex"} ${current ? "bg-[#F6C344]" : "bg-[#FFFDF7]"}`}
          >
            <span aria-hidden>{icon}</span>
            {label}
          </a>
        );
      })}
      <button
        className="md:hidden min-h-11 rounded-xl bg-[#FFFDF7] border-2 border-black px-2 font-bold"
        aria-expanded={more}
        onClick={() => setMore(!more)}
      >
        More ▾
      </button>
      {more && (
        <div className="md:hidden absolute right-0 top-full mt-2 bg-[#FFFDF7] rounded-xl border-2 p-2 shadow-lg">
          {destinations.slice(3).map(([href, icon, label]) => (
            <a
              key={href}
              className="block p-3"
              href={href}
              onClick={() => setMore(false)}
            >
              {icon} {label}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}
