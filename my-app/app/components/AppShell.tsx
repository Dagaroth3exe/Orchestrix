"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  CheckSquare,
  ChevronDown,
  Home,
  LogOut,
  Moon,
  Music2,
  Send,
  VolumeX,
  Search,
  Sun,
  Timer,
  type LucideIcon,
} from "lucide-react";
import ShortBlackLogo from "@/app/Assets/Short black logo.png";
import { NoteMark } from "@/app/components/kit";
import { useDarkMode } from "@/app/context/DarkMode";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { disablePush, enablePush, getPushSubscription, isPushSupported, sendTestSummaryNow } from "@/lib/push-client";
import { isSoundOn, setSoundOn, sfx, subscribeSound, unlockAudio } from "@/lib/sound";

const NAV: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Home", href: "/dashboard", icon: Home },
  { label: "Notes", href: "/Notes", icon: BookOpen },
  { label: "Tasks", href: "/Tasks", icon: CheckSquare },
  { label: "Focus", href: "/Focus", icon: Timer },
  { label: "Alerts", href: "/Alerts", icon: Bell },
  // Records (the vinyl/turntable room) is pulled from the nav for now — the
  // page and components are left in place so it's easy to bring back.
];

type Profile = { name: string; email: string };
type Hit = { id: string; title: string; kind: "note" | "task" };

function useProfileAndAlerts(pathname: string) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await db.auth.getSession();
      if (!session || cancelled) return;
      const meta = session.user.user_metadata ?? {};
      setProfile({ name: meta.full_name ?? meta.name ?? "", email: session.user.email ?? "" });
      const { count } = await db
        .from("alerts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.user.id)
        .eq("read", false);
      if (!cancelled) setUnread(count ?? 0);
    })();
    return () => { cancelled = true; };
  }, [pathname]);

  return { profile, unread };
}

function initials(p: Profile | null) {
  const src = p?.name || p?.email || "?";
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Logo mark + optional wordmark. The coral note-head is the conductor's signature. */
export function Wordmark({ size = "md", showName = true }: { size?: "md" | "lg"; showName?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="relative">
        <Image
          src={ShortBlackLogo}
          alt=""
          height={size === "lg" ? 34 : 28}
          width={Math.round(((size === "lg" ? 34 : 28) * ShortBlackLogo.width) / ShortBlackLogo.height)}
          className="dark:invert"
        />
        <NoteMark className="absolute -top-1 -right-2.5 h-3.5 text-accent" />
      </span>
      {showName && (
        <span className={cn("ml-2 font-display font-semibold uppercase tracking-[0.28em] text-fg", size === "lg" ? "text-xl" : "text-[17px]")}>
          Orchestrix
        </span>
      )}
    </span>
  );
}

/**
 * "inline": a real input with results below it — used in the full (lg+) sidebar.
 * "icon": just a trigger that opens a centred search sheet — used on the
 * compact iPad sidebar and the iPhone top bar, where there's no room for an input.
 */
function GlobalSearch({ variant }: { variant: "inline" | "icon" }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Hit[] | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setOpen(true);
    if (items) return;
    const { data: { session } } = await db.auth.getSession();
    if (!session) return;
    const [n, t] = await Promise.all([
      db.from("notes").select("id, title").eq("user_id", session.user.id),
      db.from("tasks").select("id, title").eq("user_id", session.user.id),
    ]);
    setItems([
      ...(n.data ?? []).map((r) => ({ id: r.id, title: r.title, kind: "note" as const })),
      ...(t.data ?? []).map((r) => ({ id: r.id, title: r.title, kind: "task" as const })),
    ]);
  };

  // ⌘K / Ctrl+K / "/" to open — focuses the inline input if one is mounted, else opens the sheet
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        if (inputRef.current) inputRef.current.focus();
        else load();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (variant === "inline" && !boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    if (variant === "inline") document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (variant === "inline") document.removeEventListener("mousedown", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term || !items) return [];
    return items.filter((i) => i.title.toLowerCase().includes(term)).slice(0, 7);
  }, [q, items]);

  const go = (h: Hit) => {
    setOpen(false);
    setQ("");
    router.push(`${h.kind === "note" ? "/Notes" : "/Tasks"}?open=${h.id}`);
  };

  const resultsList = (
    <ul className="space-y-0.5">
      {hits.length === 0 ? (
        <li className="px-3 py-2.5 text-sm text-muted">{!q.trim() ? "Start typing to search" : items ? "No matches" : "Loading…"}</li>
      ) : (
        hits.map((h, i) => (
          <li key={`${h.kind}-${h.id}`}>
            <button
              onMouseEnter={() => setActive(i)}
              onClick={() => go(h)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm",
                i === active ? "bg-surface-2 text-fg" : "text-muted"
              )}
            >
              {h.kind === "note" ? <BookOpen className="size-4 shrink-0" /> : <CheckSquare className="size-4 shrink-0" />}
              <span className="truncate">{h.title}</span>
              <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-subtle">{h.kind}</span>
            </button>
          </li>
        ))
      )}
    </ul>
  );

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === "Enter" && hits[active]) go(hits[active]);
    if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
  };

  if (variant === "icon") {
    return (
      <>
        <button
          onClick={load}
          aria-label="Search notes & tasks"
          title="Search"
          className="grid size-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-fg lg:size-9"
        >
          <Search className="size-[18px]" />
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[max(4rem,env(safe-area-inset-top))] backdrop-blur-sm"
              onClick={() => setOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-lift"
              >
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
                  <input
                    ref={inputRef}
                    autoFocus
                    value={q}
                    onChange={(e) => { setQ(e.target.value); setActive(0); }}
                    onKeyDown={onInputKeyDown}
                    placeholder="Search notes & tasks"
                    className="h-11 w-full rounded-xl border border-transparent bg-surface-2/70 pr-4 pl-10 text-sm text-fg placeholder:text-subtle focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="mt-1.5 max-h-72 overflow-y-auto p-0.5">{resultsList}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <div ref={boxRef} className="relative w-full">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
      <input
        ref={inputRef}
        value={q}
        onFocus={load}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
        onKeyDown={onInputKeyDown}
        placeholder="Search"
        className="h-9 w-full rounded-lg border border-line bg-surface-2/70 pr-10 pl-9 text-sm text-fg placeholder:text-subtle focus:border-accent focus:outline-none"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-line px-1.5 font-mono text-[10px] text-subtle">
        ⌘K
      </kbd>
      <AnimatePresence>
        {open && q.trim() && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
          >
            {resultsList}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggle } = useDarkMode();
  const { profile, unread } = useProfileAndAlerts(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const signOut = async () => {
    await db.auth.signOut();
    router.push("/Login");
  };

  const [pushSupported, setPushSupported] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState("");

  useEffect(() => {
    if (!isPushSupported()) return;
    getPushSubscription().then((sub) => {
      setPushSupported(true);
      setPushOn(!!sub);
    });
  }, []);

  const togglePush = async () => {
    setPushBusy(true);
    setPushMsg("");
    const { error } = pushOn ? await disablePush() : await enablePush();
    if (error) setPushMsg(error);
    else setPushOn((v) => !v);
    setPushBusy(false);
  };

  const handleSendTest = async () => {
    setTestBusy(true);
    setPushMsg("");
    const { error } = await sendTestSummaryNow();
    setPushMsg(error ?? "Sent — check your notifications.");
    setTestBusy(false);
  };

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const soundOn = useSyncExternalStore(subscribeSound, isSoundOn, () => true);

  // browsers only allow audio after a user gesture — unlock on the first one
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  /** Shared account popover content — anchored differently in the sidebar footer vs the mobile top bar. */
  const accountMenu = (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.16 }}
      className="absolute z-50 w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
    >
      <div className="p-4">
        <p className="truncate font-semibold text-fg">{profile?.name || "Your account"}</p>
        <p className="truncate text-xs text-muted">{profile?.email}</p>
      </div>
      {pushSupported && (
        <div className="border-t border-line p-4">
          <button
            onClick={togglePush}
            disabled={pushBusy}
            className="flex w-full items-center gap-3 text-sm font-medium text-fg disabled:opacity-60"
          >
            {pushOn ? <BellOff className="size-4" /> : <BellRing className="size-4" />}
            {pushBusy ? "One moment…" : pushOn ? "Turn off task reminders" : "Turn on task reminders"}
          </button>
          {pushOn && (
            <button
              onClick={handleSendTest}
              disabled={testBusy}
              className="mt-2.5 flex w-full items-center gap-3 text-sm text-muted transition-colors hover:text-fg disabled:opacity-60"
            >
              <Send className="size-4" />
              {testBusy ? "Sending…" : "Send test summary now"}
            </button>
          )}
          {pushMsg && <p className="mt-2.5 text-xs text-muted">{pushMsg}</p>}
        </div>
      )}
      <button
        onClick={signOut}
        className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-sm font-medium text-danger transition-colors hover:bg-danger-soft"
      >
        <LogOut className="size-4" />
        Sign out
      </button>
    </motion.div>
  );

  return (
    <div className="flex h-dvh">
      {/* ── Sidebar: iPad & Mac (md+). Compact icon rail at md, full labelled sidebar at lg+ —
          the same "regular width" layout Apple's own apps (Notes, Reminders, Mail) use,
          just denser on a narrower iPad than on a Mac window. ── */}
      <aside className="hidden w-[76px] shrink-0 flex-col border-r border-line bg-surface/70 pt-[env(safe-area-inset-top)] md:flex lg:w-[260px]">
        <Link href="/" aria-label="Orchestrix home" className="flex h-16 shrink-0 items-center justify-center px-2 lg:justify-start lg:px-5">
          <span className="lg:hidden">
            <Wordmark showName={false} />
          </span>
          <span className="hidden lg:block">
            <Wordmark />
          </span>
        </Link>

        <div className="px-2 pb-2 lg:px-4">
          <div className="hidden lg:block">
            <GlobalSearch variant="inline" />
          </div>
          <div className="flex justify-center lg:hidden">
            <GlobalSearch variant="icon" />
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2 lg:px-3">
          {NAV.map(({ label, href, icon: Icon }, i) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                onMouseEnter={() => sfx.navHover(i)}
                onClick={() => !isActive(href) && sfx.nav(i)}
                className={cn(
                  "relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                  "justify-center lg:justify-start",
                  active ? "text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-pill"
                    className="absolute inset-0 rounded-xl bg-accent"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-5 shrink-0 lg:size-[18px]" />
                <span className="relative hidden truncate lg:inline">{label}</span>
                {href === "/Alerts" && unread > 0 && (
                  <span
                    className={cn(
                      "relative grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-semibold",
                      "absolute top-1 right-1 lg:static lg:ml-auto",
                      active ? "bg-accent-ink/15" : "bg-accent text-accent-ink"
                    )}
                  >
                    <span className="hidden lg:inline">{unread}</span>
                    <span className="lg:hidden" />
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* utilities + account — pinned to the bottom, like Mail.app's sidebar footer */}
        <div className="shrink-0 border-t border-line p-2 lg:p-3">
          <div className="mb-1 flex items-center justify-center gap-1 lg:justify-start">
            <button
              onClick={() => setSoundOn(!soundOn)}
              aria-label={soundOn ? "Mute navbar sounds" : "Turn navbar sounds on"}
              title={soundOn ? "Sounds on" : "Sounds off"}
              className={cn(
                "grid size-9 place-items-center rounded-xl transition-colors hover:bg-surface-2",
                soundOn ? "text-accent" : "text-muted hover:text-fg"
              )}
            >
              {soundOn ? <Music2 className="size-[18px]" /> : <VolumeX className="size-[18px]" />}
            </button>
            <button
              onClick={(e) => toggle(e)}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={dark ? "sun" : "moon"}
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
                </motion.span>
              </AnimatePresence>
            </button>
          </div>

          <div ref={menuRef} className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label="Account"
              className="flex h-12 w-full items-center gap-2 rounded-xl px-1 transition-colors hover:bg-surface-2 lg:px-2"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-coral text-xs font-bold text-coral-fg">
                {initials(profile)}
              </span>
              <span className="hidden min-w-0 flex-1 text-left lg:block">
                <span className="block truncate text-sm font-medium text-fg">{profile?.name || "Your account"}</span>
                <span className="block truncate text-xs text-subtle">{profile?.email}</span>
              </span>
              <ChevronDown className={cn("hidden size-4 shrink-0 text-muted transition-transform lg:block", menuOpen && "rotate-180")} />
            </button>
            <AnimatePresence>
              {menuOpen && <div className="absolute bottom-full left-0 mb-2">{accountMenu}</div>}
            </AnimatePresence>
          </div>
        </div>
      </aside>

      {/* ── iPhone column: compact top bar + content + bottom tab bar ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-line bg-surface/[0.92] px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
          <Link href="/" aria-label="Orchestrix home" className="flex items-center gap-2 pl-1">
            <Wordmark size="md" />
          </Link>
          <div className="ml-auto flex items-center gap-0.5">
            <GlobalSearch variant="icon" />
            <button
              onClick={(e) => toggle(e)}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="grid size-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={dark ? "sun-m" : "moon-m"}
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
                </motion.span>
              </AnimatePresence>
            </button>
            <div ref={menuRef} className="relative">
              <button onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-label="Account" className="grid size-10 place-items-center">
                <span className="grid size-8 place-items-center rounded-lg bg-coral text-xs font-bold text-coral-fg">
                  {initials(profile)}
                </span>
              </button>
              <AnimatePresence>
                {menuOpen && <div className="absolute top-full right-0 mt-2">{accountMenu}</div>}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="relative min-h-0 flex-1 overflow-hidden bg-surface/[0.9]">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="h-full"
          >
            {children}
          </motion.div>
        </main>

        {/* ── Mobile tab bar (iPhone only) ── */}
        <nav className="flex items-center justify-around border-t border-line bg-surface/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden">
          {NAV.map(({ label, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-medium transition-colors",
                  active ? "text-accent-ink" : "text-muted"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute inset-0 rounded-2xl bg-accent"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-5" />
                <span className="relative">{label}</span>
                {href === "/Alerts" && unread > 0 && !active && (
                  <span className="absolute top-1.5 right-[calc(50%-14px)] size-2 rounded-full bg-accent" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
