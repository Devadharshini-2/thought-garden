import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

const steps = [
  [
    "🌻 Capture",
    "Type a thought, paste a quote or link, speak, or add images. Review it, then choose Plant.",
  ],
  [
    "🌱 Organize",
    "AI suggests categories automatically. You can always move a thought or retry later.",
  ],
  [
    "🔎 My Garden",
    "Enter My Garden to browse categories or ask a question like “What projects did I want to build?”",
  ],
  [
    "✨ AI Studio",
    "Combine several thoughts with Crossover, or develop one with Idea Evolution.",
  ],
  [
    "🍂 Rediscover",
    "Return to forgotten thoughts and reflect on last week’s ideas.",
  ],
  [
    "📲 Share",
    "On supported devices, install the app and choose Share → Thought Garden. You decide what to save.",
  ],
];
export function Tour({
  user,
  replay = false,
}: {
  user: User;
  replay?: boolean;
}) {
  const [show, toggle] = useState(false);
  const key = "garden-tour:" + user.id;
  useEffect(() => {
    if (
      replay ||
      user.user_metadata?.garden_tour ||
      location.hash ||
      location.search
    )
      return;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    if (Date.now() - Date.parse(user.created_at) < 7 * 86400000)
      queueMicrotask(() => toggle(true));
  }, [key, replay, user.created_at, user.user_metadata?.garden_tour]);
  function done() {
    toggle(false);
    if (replay) return;
    try {
      localStorage.setItem(key, "1");
    } catch {}
    void supabase.auth.updateUser({ data: { garden_tour: true } });
  }
  if (!show)
    return replay ? (
      <button className="garden-action" onClick={() => toggle(true)}>
        Replay welcome tour
      </button>
    ) : null;
  return (
    <aside className="rounded-xl bg-[#EBF5E6] border p-3 mb-3 text-sm">
      <div className="flex justify-between items-center">
        <b>Welcome to Thought Garden</b>
        <button className="underline p-2" onClick={done}>
          Skip
        </button>
      </div>
      {steps.map(([title, body]) => (
        <p className="my-2" key={title}>
          <b>{title}</b> · {body}
        </p>
      ))}
      <button className="garden-action" onClick={done}>
        Start capturing
      </button>
    </aside>
  );
}
export function Guide({ user }: { user: User }) {
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <h1 className="font-bold text-xl">How Thought Garden works</h1>
      <Tour user={user} replay />
      {steps.map(([title, body], i) => (
        <div key={title}>
          <h2 className="font-bold">{title}</h2>
          <p>{body}</p>
          <p>
            {
              [
                "Enter makes a new line. For public links, choose Preview link, then add the title, article or optional AI summary. Private pages and videos may only provide a URL. With AI enabled, text excerpts go to Groq and Gemini, not image files.",
                "Open a category and use Actions to move, pin or copy a thought. Manage categories creates, renames, combines or removes categories without deleting thoughts. Open a thought to edit it or assign collections. Restore grouped duplicates under Merged originals.",
                "Star notes for Favourites. Search this garden by phrase or meaning. For all categories and OCR notes use Explore Workbench. AI answers are interpretations; check the source cards.",
                "Automatic Crossover rotates daily when you visit. Or pick 2–5 notes yourself. Evolution keeps the original and links a new version. Root Connections explains related notes. Workbench gathers a topic: tick sources, synthesize and save.",
                "Choose Another for a different seed. Weekly Reflection needs two thoughts from the last completed Monday–Sunday. Use the week selector to read earlier reflections.",
                "On HTTPS, use Chrome’s Install app menu or Safari → Share → Add to Home Screen. Open the installed app online first. If the share target is missing, copy and paste, upload directly or use the Quick Capture shortcut. Close all tabs and reopen online for updates. Shares expire in 24 hours; sign in on the same device and check the account before planting.",
              ][i]
            }
          </p>
        </div>
      ))}
      <p>
        <b>🖼 Gallery</b> · Upload up to five JPEG, PNG, WebP or BMP files (10
        MiB each, 25 MiB total). Originals stay private. Correct the separate
        OCR note in My Garden or retry OCR in Gallery if missing. Deleting one
        keeps the other.
      </p>
      <p>
        <b>Account & settings</b> · Check your email address or sign out under
        Account. Use the sky button beside it to change weather. Forgot password
        is on the sign-in screen.
      </p>
    </div>
  );
}
