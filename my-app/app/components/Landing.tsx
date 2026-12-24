"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, BookOpen, CheckSquare, Moon, Sun, Timer, type LucideIcon } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { Wordmark } from "@/app/components/AppShell";
import { useDarkMode } from "@/app/context/DarkMode";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";

const FEATURES: { icon: LucideIcon; title: string; text: string; tone: string }[] = [
  { icon: BookOpen, title: "Notes", text: "Capture ideas and get AI summaries.", tone: "bg-mint text-mint-fg" },
  { icon: CheckSquare, title: "Tasks", text: "Plan by day and priority.", tone: "bg-coral text-coral-fg" },
  { icon: Timer, title: "Focus", text: "Timed sessions with breaks.", tone: "bg-sky text-sky-fg" },
];

const ScoreBackground = dynamic(() => import("@/app/components/ScoreBackground"), { ssr: false });

// the canvas reacts to a mouse; phones and tablets never download it
const DESKTOP = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export default function Landing() {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
  const { dark, toggle } = useDarkMode();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await db.auth.getSession();
        setSignedIn(!!data.session);
      } catch {
        // Supabase not configured / unreachable — still show the sign-in form
        setSignedIn(false);
      }
    })();
  }, []);

  return (
    <div className="relative h-app w-full overflow-hidden">
      {desktop && <ScoreBackground />}
      <div className="relative z-10 flex h-full flex-col">
      {/* Top bar — same edge-to-edge bar as the app */}
      <header className="flex h-[calc(4rem+env(safe-area-inset-top))] shrink-0 items-center justify-between border-b border-line bg-surface px-4 pt-[env(safe-area-inset-top)] md:px-6">
        <Wordmark />
        <button
          onClick={toggle}
          aria-label="Toggle theme"
          className="grid size-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </button>
      </header>

      {/* Hero — two balanced columns, vertically centred in the remaining screen */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-6xl content-center justify-center gap-8 px-5 pt-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:px-8 lg:grid-cols-[minmax(0,34rem)_26rem] lg:gap-x-20 lg:gap-y-8">
          {/* Left (top): message */}
          <div className="lg:self-end">
            <p
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted"
            >
              <span className="size-1.5 rounded-full bg-accent" />
              Your day, orchestrated
            </p>

            <h1 className="font-display text-[clamp(3.4rem,7.5vw,6.25rem)] leading-[0.92] font-semibold tracking-[-0.015em] text-fg">
              <span className="block pb-[0.08em]">Conduct</span>
              <span className="block pb-[0.08em]">
                your <span className="font-serif font-normal italic tracking-[-0.02em]">day</span>
                <span className="text-accent">.</span>
              </span>
            </h1>

            <p
              className="mt-5 max-w-md text-base leading-relaxed text-muted md:text-lg"
            >
              Notes, tasks, alerts and focus in one place, kept in time with each other like sections of an orchestra.
            </p>

          </div>

          {/* Right: sign in — sits between message and features on mobile */}
          <div
            className="w-full max-w-md justify-self-center lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none lg:self-center lg:justify-self-stretch"
          >
            {signedIn ? (
              <div className="rounded-3xl border border-line bg-surface p-8 shadow-lift">
                <p className="text-sm text-muted">Welcome back</p>
                <p className="mt-1 font-display text-3xl font-bold tracking-[-0.03em] text-fg">
                  Your day is ready<span className="text-accent">.</span>
                </p>
                <Link
                  href="/dashboard"
                  className="group mt-8 flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-strong"
                >
                  Continue <ArrowRight className="size-4" />
                </Link>
                <button
                  onClick={async () => { await db.auth.signOut(); setSignedIn(false); }}
                  className="mt-3 w-full text-center text-xs text-subtle hover:text-fg"
                >
                  Not you? Sign out
                </button>
              </div>
            ) : (
              <LoginForm />
            )}
          </div>

          {/* Left (bottom): features */}
          <ul className="grid gap-3 self-start sm:grid-cols-3 lg:col-start-1 lg:row-start-2">
              {FEATURES.map(({ icon: Icon, title, text, tone }) => (
                <li
                  key={title}
                  className={cn("rounded-2xl p-4", tone)}
                >
                  <span className="grid size-8 place-items-center rounded-lg bg-black/10">
                    <Icon className="size-4" />
                  </span>
                  <p className="mt-3 font-semibold">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed opacity-75">{text}</p>
                </li>
              ))}
          </ul>

        </div>
      </main>
      </div>
    </div>
  );
}
