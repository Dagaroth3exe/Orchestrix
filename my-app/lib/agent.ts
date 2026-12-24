"use client";

import { focusTimer } from "@/lib/focusTimer";
import { cached, markWrite, remember } from "@/lib/listCache";
import { rowToNote, rowToTask } from "@/lib/lists";
import type { Note, Task } from "@/lib/types";

type Timer = { action: "start" | "break" | "pause" | "resume" | "stop"; minutes?: number; breakMinutes?: number };
export type AgentMode = "auto" | "tasks" | "note";
export type AgentResult = { tasks: Task[]; notes: Note[]; timer: Timer | null; unclear: boolean; error: string | null };

const NOUN = "(?:timer|clock|pomodoro|pomodoros|pomodora|focus(?: (?:timer|session))?|session)";
const LENGTH = "(\\d{1,3})[ -]?(?:m|min|mins|minute|minutes)";

/** Plain timer commands need no AI: instant, and they don't use up its request limit. Anything else returns null. */
export function quickTimer(text: string): Timer | null {
  const t = text.toLowerCase().replace(/[.!?]+$/, "").replace(/\b(?:please|pls|now)\b/g, "").replace(/\s+/g, " ").trim();
  const match = (pattern: string) => t.match(new RegExp(`^${pattern}$`));
  const go = "(?:start|begin|set|run)(?: (?:a|an|the|my))?";
  const m = match(`(?:${go} )?(?:${LENGTH} )?${NOUN}`) ?? match(`${go} ${NOUN} (?:for|of) ${LENGTH}`) ?? match(`(?:let'?s )?focus for ${LENGTH}`);
  if (m) return { action: "start", minutes: m[1] ? Number(m[1]) : undefined };
  const rest = match(`(?:take|start)(?: a)? (?:${LENGTH} )?break`);
  if (rest) return { action: "break", minutes: rest[1] ? Number(rest[1]) : undefined };
  const c = match(`(pause|resume|continue|stop|cancel|reset|end)(?: (?:the|my))? ${NOUN}`);
  if (c) return { action: c[1] === "pause" ? "pause" : /resume|continue/.test(c[1]) ? "resume" : "stop" };
  return null;
}

const two = (n: number) => String(n).padStart(2, "0");

export async function askAgent(text: string, mode: AgentMode = "auto"): Promise<AgentResult> {
  const empty = { tasks: [], notes: [], timer: null, unclear: false };
  const quick = mode === "auto" ? quickTimer(text) : null;
  if (quick) {
    runTimer(quick);
    return { ...empty, timer: quick, error: null };
  }
  const d = new Date();
  markWrite();
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, mode, date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ...empty, error: json.error ?? "Something went wrong. Please try again." };

    const tasks: Task[] = json.tasks.map(rowToTask);
    const notes: Note[] = json.notes.map(rowToNote);
    const [knownTasks, knownNotes] = [cached("tasks"), cached("notes")];
    if (knownTasks && tasks.length) remember("tasks", [...tasks, ...knownTasks]);
    if (knownNotes && notes.length) remember("notes", [...notes, ...knownNotes]);
    if (json.timer) runTimer(json.timer);
    return { tasks, notes, timer: json.timer, unclear: json.unclear, error: json.error };
  } catch {
    return { ...empty, error: "Couldn't reach the server. Check your connection and try again." };
  } finally {
    markWrite();
  }
}

function runTimer({ action, minutes, breakMinutes }: Timer) {
  if (action === "start") focusTimer.start({ minutes, breakMinutes, rest: false });
  else if (action === "break") focusTimer.start({ minutes, rest: true });
  else if (action === "pause") focusTimer.pause();
  else if (action === "resume") focusTimer.start();
  else focusTimer.reset();
}
