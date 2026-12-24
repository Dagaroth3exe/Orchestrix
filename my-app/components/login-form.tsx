"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { inputClass } from "@/app/components/kit";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";

type Mode = "login" | "register";

export function LoginForm({ className }: { className?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<"google" | "apple" | null>(null);
  const [resumingRedirect, setResumingRedirect] = useState(true);

  // picks back up a Google/Apple sign-in that had to fall back to a full-page redirect
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await db.auth.completeRedirectSignIn();
      if (cancelled) return;
      if (error) setError(error.message);
      if (data.session) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }
      setResumingRedirect(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
    setInfo("");
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);

    try {
      if (mode === "login") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) { setError(error.message); return; }
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } },
      });
      if (error) { setError(error.message); return; }
      if (!data.session) { setError("Account created, but signing in failed — please sign in."); setMode("login"); return; }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg.toLowerCase().includes("fetch") ? "Couldn't reach the server. Check your connection and try again." : msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleOAuth(providerName: "google" | "apple") {
    setError("");
    setInfo("");
    setOauthBusy(providerName);
    try {
      const { data, error } = await (providerName === "google" ? db.auth.signInWithGoogle() : db.auth.signInWithApple());
      if (error) { setError(error.message); return; }
      if (!data.session) return; // user closed the popup — no error to show
      router.replace("/dashboard");
      router.refresh();
    } finally {
      setOauthBusy(null);
    }
  }

  const field = cn(inputClass, "h-12");

  if (resumingRedirect) {
    return (
      <div className={cn("grid h-64 place-items-center rounded-3xl border border-line bg-surface shadow-lift", className)}>
        <p className="text-sm text-muted">One moment…</p>
      </div>
    );
  }

  return (
    <div className={cn("rounded-3xl border border-line bg-surface p-6 shadow-lift md:p-8", className)}>
      {/* Mode switch */}
      <div className="relative mb-6 grid grid-cols-2 rounded-xl bg-surface-2 p-1">
        {(["login", "register"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => switchMode(m)}
            className={cn(
              "relative rounded-lg py-2 text-sm font-medium transition-colors",
              mode === m ? "text-ink-fg" : "text-muted hover:text-fg"
            )}
          >
            {mode === m && (
              <motion.span
                layoutId="auth-pill"
                className="absolute inset-0 rounded-lg bg-ink"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{m === "login" ? "Sign in" : "Create account"}</span>
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => handleOAuth("google")}
          disabled={oauthBusy !== null || busy}
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="size-4.5 shrink-0" aria-hidden="true">
            <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.87c2.27-2.09 3.58-5.17 3.58-8.81Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.92l-3.87-3c-1.08.72-2.46 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.27 14.27a7.2 7.2 0 0 1-.38-2.27c0-.79.14-1.56.38-2.27v-3.1H1.27a12 12 0 0 0 0 10.74l4-3.1Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.6 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.3 2.69 1.27 6.63l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z" />
          </svg>
          {oauthBusy === "google" ? "One moment…" : "Continue with Google"}
        </button>

        <button
          type="button"
          onClick={() => handleOAuth("apple")}
          disabled={oauthBusy !== null || busy}
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface text-sm font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-fg" aria-hidden="true">
            <path d="M16.365 1.43c0 1.14-.468 2.1-1.4 2.87-.932.75-1.84 1.09-2.73 1.02-.11-1.1.37-2.11 1.3-2.94.47-.42 1.06-.77 1.78-1.05.72-.28 1.4-.43 2.05-.44.03.18.01.36 0 .54ZM20.1 17.17c-.33.77-.73 1.5-1.2 2.18-.63.92-1.14 1.55-1.54 1.9-.6.57-1.25.86-1.95.88-.5.02-1.1-.13-1.8-.44-.7-.32-1.34-.47-1.93-.47-.62 0-1.28.15-1.98.47-.7.31-1.27.47-1.71.48-.67.03-1.33-.27-1.98-.9-.43-.38-.97-1.03-1.62-1.97-.7-1-1.27-2.17-1.72-3.5-.48-1.43-.72-2.82-.72-4.16 0-1.53.33-2.85.99-3.96a5.83 5.83 0 0 1 2.06-2.1 5.58 5.58 0 0 1 2.79-.79c.53 0 1.23.17 2.1.49.87.33 1.43.5 1.68.5.19 0 .82-.19 1.89-.57 1-.35 1.85-.5 2.55-.44 1.88.15 3.3.9 4.24 2.24-1.68 1.02-2.52 2.44-2.5 4.26.02 1.42.54 2.6 1.55 3.54.46.44 1 .78 1.6 1.03-.13.37-.26.72-.4 1.05Z" />
          </svg>
          {oauthBusy === "apple" ? "One moment…" : "Continue with Apple"}
        </button>
      </div>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs text-subtle">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <label className="block pb-0.5">
                <span className="sr-only">Name</span>
                <input
                  className={field}
                  placeholder="Your name"
                  autoComplete="name"
                  required={mode === "register"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            </motion.div>
          )}
        </AnimatePresence>

        <label className="block">
          <span className="sr-only">Email</span>
          <input
            className={field}
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="sr-only">Password</span>
          <input
            className={field}
            type="password"
            placeholder="Password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "register" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}
        {info && <p className="rounded-xl bg-success-soft px-4 py-2.5 text-sm text-success">{info}</p>}

        <button
          type="submit"
          disabled={busy}
          className="group mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-ink transition-all hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "One moment…" : mode === "login" ? "Enter your day" : "Create my account"}
          {!busy && <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-subtle">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <button
          type="button"
          onClick={() => switchMode(mode === "login" ? "register" : "login")}
          className="font-medium text-fg underline-offset-4 hover:underline"
        >
          {mode === "login" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </div>
  );
}
