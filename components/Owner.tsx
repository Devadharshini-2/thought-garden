"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export function Owner({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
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
        if (result.error)
          setMessage("Signed in, but the owner check failed. Check the Supabase connection and migration.");
        else if (!result.data)
          setMessage("Signed in, but this account’s UID does not match the garden owner.");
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
    <main className="min-h-screen grid place-items-center bg-[#EBF5E6] text-[#1F1A17] p-4">
      <form
        className="grid w-full max-w-sm gap-3 bg-[#FFFDF7] border-2 rounded-2xl p-6 shadow-[5px_5px_0px_#000] font-mono text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          if (pending) return;
          setPending(true);
          setMessage("Signing in…");
          try {
            const { error } = await supabase.auth.signInWithPassword({
              email: String(fields.get("email")).trim(),
              password: String(fields.get("password")),
            });
            if (!error) return;
            if (error.code === "invalid_credentials")
              setMessage("Email or password not recognized. Check the user in this project’s Supabase Authentication → Users.");
            else if (error.code === "email_not_confirmed")
              setMessage("Confirm your email before signing in. Check your inbox and spam folder.");
            else if (error.status === 429)
              setMessage("Too many attempts. Wait a few minutes before retrying.");
            else setMessage(error.message);
          } catch {
            setMessage("Could not reach Supabase. Check your connection.");
          } finally {
            setPending(false);
          }
        }}
      >
        <b>🌱 thought garden</b>
        <span role="status">{message}</span>
        <input
          required
          type="email"
          autoComplete="email"
          className="rounded-lg border bg-white p-2 placeholder:text-[#5C534E]"
          name="email"
          placeholder="email"
          aria-label="email"
        />
        <input
          required
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          className="rounded-lg border bg-white p-2 placeholder:text-[#5C534E]"
          name="password"
          placeholder="password"
          aria-label="password"
        />
        <label className="flex gap-2 text-xs">
          <input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} />
          show password
        </label>
        <button disabled={pending} className="rounded-full border-2 bg-[#F6C344] py-1 font-bold">
          {pending ? "signing in…" : "sign in"}
        </button>
      </form>
    </main>
  );
}
