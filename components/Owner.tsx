"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

type Mode =
  "sign in" | "create account" | "send reset link" | "set new password";

export function Account({ user }: { user: User }) {
  return (
    <details className="relative font-mono text-xs text-[#1F1A17]">
      <summary className="list-none cursor-pointer bg-[#FFFDF7] font-bold border-2 border-black rounded-full px-3 py-2 shadow-[2px_2px_0px_#000]">
        account ▾
      </summary>
      <div className="absolute right-0 mt-2 w-60 max-w-[85vw] bg-[#FFFDF7] rounded-xl border-2 border-black p-4 shadow-[3px_3px_0px_#000]">
        <p className="[overflow-wrap:anywhere]">{user.email}</p>
        <Link
          prefetch={false}
          href="/"
          className="block mt-3 underline font-bold"
        >
          Quick Capture
        </Link>
        <a href="/garden#guide" className="block mt-3 underline">
          Guide &amp; settings help
        </a>
        <button
          className="mt-3 underline font-bold cursor-pointer"
          onClick={async () => {
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) alert("Could not sign out. Please retry.");
          }}
        >
          sign out
        </button>
      </div>
    </details>
  );
}

export function Owner({
  children,
}: {
  children: (user: User) => React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>();
  const [mode, setMode] = useState<Mode>("sign in");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {});
    try {
      for (const k of Object.keys(localStorage))
        if (k.startsWith("garden-daily:")) localStorage.removeItem(k);
    } catch {
      /* Storage unavailable */
    }
    let activeId: string | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // End the old document, including pending OCR and classification, at an account boundary.
      if (activeId && activeId !== session?.user.id) {
        setUser(null);
        location.replace(
          location.pathname === "/capture"
            ? location.href
            : location.origin + "/",
        );
        return;
      }
      activeId = session?.user.id;
      if (event === "PASSWORD_RECOVERY") setMode("set new password");
      if (event === "SIGNED_OUT") {
        setMode("sign in");
        setMessage("");
        setVisible(false);
      }
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (user && mode !== "set new password")
    return <div key={user.id}>{children(user)}</div>;
  const reset = mode === "set new password",
    forgot = mode === "send reset link",
    login = mode === "sign in";
  function change(next: Mode) {
    setVisible(false);
    setMode(next);
    setMessage("");
  }
  return (
    <main className="min-h-dvh grid place-items-center bg-[#EBF5E6] text-[#1F1A17] p-4">
      {user === undefined ? (
        <p>opening garden…</p>
      ) : (
        <form
          key={mode}
          className="grid min-w-0 w-full max-w-sm gap-4 bg-[#FFFDF7] border-2 rounded-2xl p-5 sm:p-7 shadow-[5px_5px_0px_#000] font-mono text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending) return;
            const form = new FormData(e.currentTarget);
            const email = String(form.get("email")).trim(),
              password = String(form.get("password"));
            const redirectTo =
              location.origin +
              (location.pathname === "/garden" ? "/garden" : "/");
            setPending(true);
            setMessage("");
            try {
              const { error } = forgot
                ? await supabase.auth.resetPasswordForEmail(email, {
                    redirectTo,
                  })
                : reset
                  ? await supabase.auth.updateUser({ password })
                  : login
                    ? await supabase.auth.signInWithPassword({
                        email,
                        password,
                      })
                    : await supabase.auth.signUp({
                        email,
                        password,
                        options: { emailRedirectTo: redirectTo },
                      });
              if (error) {
                setMessage(
                  error.status === 429
                    ? "Too many attempts. Wait a few minutes before retrying."
                    : error.code === "invalid_credentials"
                      ? "Email or password not recognized."
                      : error.code === "email_not_confirmed"
                        ? "Confirm your email before signing in."
                        : error.message,
                );
              } else if (reset) change("sign in");
              else if (forgot)
                setMessage(
                  "If this address is registered, check your inbox for a reset link.",
                );
              else if (!login)
                setMessage(
                  "Check your inbox to confirm your email, then sign in.",
                );
            } catch {
              setMessage("Could not connect. Please try again.");
            } finally {
              setPending(false);
            }
          }}
        >
          <h1 className="font-bold text-lg">🌱 thought garden</h1>
          {message && (
            <p role="status" className="text-xs [overflow-wrap:anywhere]">
              {message}
            </p>
          )}
          {!reset && (
            <input
              required
              type="email"
              autoComplete="email"
              name="email"
              placeholder="email"
              aria-label="email"
              className="min-w-0 rounded-lg border bg-white p-2 text-base"
            />
          )}
          {!forgot && (
            <>
              <input
                required
                type={visible ? "text" : "password"}
                minLength={login ? 1 : 8}
                autoComplete={login ? "current-password" : "new-password"}
                name="password"
                aria-label="password"
                placeholder={login ? "password" : "password (8+ characters)"}
                className="min-w-0 rounded-lg border bg-white p-2 text-base"
              />
              <label className="flex gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) => setVisible(e.target.checked)}
                />
                show password
              </label>
            </>
          )}
          <button
            disabled={pending}
            className="rounded-full border-2 bg-[#F6C344] py-2 font-bold cursor-pointer"
          >
            {pending ? "please wait…" : mode}
          </button>
          {!reset && (
            <div className="flex flex-wrap justify-between gap-3 text-xs">
              <button
                type="button"
                disabled={pending}
                className="underline cursor-pointer"
                onClick={() => change(login ? "create account" : "sign in")}
              >
                {login ? "create account" : "back to sign in"}
              </button>
              {login && (
                <button
                  type="button"
                  disabled={pending}
                  className="underline cursor-pointer"
                  onClick={() => change("send reset link")}
                >
                  forgot password?
                </button>
              )}
            </div>
          )}
        </form>
      )}
    </main>
  );
}
