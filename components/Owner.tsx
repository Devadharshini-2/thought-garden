"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export function Owner({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("opening garden…");
  useEffect(() => {
    let version = 0;
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const current = ++version;
      if (!session) {
        setReady(false);
        setMessage("private garden");
        return;
      }
      setTimeout(async () => {
        const result = await supabase.rpc("garden_owner");
        if (current !== version) return;
        setReady(result.data === true);
        if (!result.data)
          setMessage("Owner access unavailable. Check account and migration.");
      }, 0);
    });
    return () => {
      version++;
      data.subscription.unsubscribe();
    };
  }, []);
  if (ready)
    return (
      <>
        {children}
        <button
          className="fixed z-20 right-3 top-2 text-xs font-mono bg-[#FFFDF7] px-2 rounded-full border"
          onClick={() =>
            supabase.auth.signOut({ scope: "local" }).then(({ error }) => {
              if (error) alert("Could not sign out.");
              else
                localStorage.removeItem(
                  "garden-daily:" + process.env.NEXT_PUBLIC_SUPABASE_URL,
                );
            })
          }
        >
          sign out
        </button>
      </>
    );
  return (
    <main className="min-h-screen grid place-items-center bg-[#EBF5E6]">
      <form
        className="grid gap-3 bg-[#FFFDF7] border-2 rounded-2xl p-6 shadow-[5px_5px_0px_#000] font-mono text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const { error } = await supabase.auth.signInWithPassword({
            email: String(fields.get("email")),
            password: String(fields.get("password")),
          });
          if (error) setMessage("Could not sign in. Check your details.");
        }}
      >
        <b>🌱 thought garden</b>
        <span role="status">{message}</span>
        <input
          required
          type="email"
          name="email"
          placeholder="email"
          aria-label="email"
        />
        <input
          required
          type="password"
          name="password"
          placeholder="password"
          aria-label="password"
        />
        <button className="rounded-full border-2 bg-[#F6C344]">sign in</button>
      </form>
    </main>
  );
}
