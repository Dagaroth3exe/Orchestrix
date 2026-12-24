"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * One timer for the whole app. It stores when the current phase ends rather
 * than counting ticks, so it stays right across tabs, reloads and a locked phone.
 */
export type TimerState = {
  sessionMin: number;
  breakMin: number;
  isBreak: boolean;
  endsAt: number | null; // running until this time; null = paused
  left: number; // seconds left while paused
  completed: number;
  focusedMin: number;
  day: string; // the counts above belong to this day
};

const KEY = "opusday-timer";
const dayOf = (t: number) => new Date(t).toDateString();
const INITIAL: TimerState = { sessionMin: 25, breakMin: 5, isBreak: false, endsAt: null, left: 25 * 60, completed: 0, focusedMin: 0, day: "" };

let state: TimerState | null = null;
const listeners = new Set<() => void>();

function read(): TimerState {
  if (!state) {
    try {
      state = { ...INITIAL, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    } catch {
      state = INITIAL;
    }
  }
  return state!;
}

function write(patch: Partial<TimerState>) {
  state = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

const clamp = (n: number, max: number) => Math.min(max, Math.max(1, Math.round(n)));

/** Move on to the next phase once time is up. Away longer than that whole phase: stop instead of counting imaginary sessions. */
function settle(now = Date.now()) {
  const s = read();
  if (s.day !== dayOf(now)) write({ day: dayOf(now), completed: 0, focusedMin: 0 });
  if (!s.endsAt || now < s.endsAt) return;
  if (!s.isBreak) write({ completed: read().completed + 1, focusedMin: read().focusedMin + s.sessionMin });
  const nextIsBreak = !s.isBreak;
  const length = (nextIsBreak ? s.breakMin : s.sessionMin) * 60;
  const endsAt = s.endsAt + length * 1000;
  if (now < endsAt) write({ isBreak: nextIsBreak, endsAt });
  else write({ isBreak: false, endsAt: null, left: s.sessionMin * 60 });
}

export const secondsLeft = (s: TimerState, now = Date.now()) => (s.endsAt ? Math.max(0, Math.ceil((s.endsAt - now) / 1000)) : s.left);

export const focusTimer = {
  /** With lengths: start a fresh phase. Without: carry on from where it was paused. */
  start({ minutes, breakMinutes, rest }: { minutes?: number; breakMinutes?: number; rest?: boolean } = {}) {
    settle();
    const s = read();
    if (minutes === undefined && breakMinutes === undefined && rest === undefined) {
      if (!s.endsAt) write({ endsAt: Date.now() + s.left * 1000 });
      return;
    }
    const isBreak = !!rest;
    const sessionMin = !isBreak && minutes ? clamp(minutes, 180) : s.sessionMin;
    const breakMin = clamp((isBreak ? minutes : breakMinutes) ?? s.breakMin, 60);
    write({ sessionMin, breakMin, isBreak, endsAt: Date.now() + (isBreak ? breakMin : sessionMin) * 60_000 });
  },
  pause() {
    settle();
    const s = read();
    if (s.endsAt) write({ endsAt: null, left: secondsLeft(s) });
  },
  reset() {
    write({ isBreak: false, endsAt: null, left: read().sessionMin * 60 });
  },
  setSession(m: number) {
    const s = read();
    write({ sessionMin: m, ...(!s.endsAt && !s.isBreak && { left: m * 60 }) });
  },
  setBreak(m: number) {
    const s = read();
    write({ breakMin: m, ...(!s.endsAt && s.isBreak && { left: m * 60 }) });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useFocusTimer() {
  const s = useSyncExternalStore(subscribe, read, () => INITIAL);
  const [now, setNow] = useState(() => Date.now());
  const running = s.endsAt !== null;

  useEffect(() => {
    const tick = () => { settle(); setNow(Date.now()); };
    const first = setTimeout(tick, 0);
    const id = running ? setInterval(tick, 500) : undefined;
    document.addEventListener("visibilitychange", tick);
    return () => { clearTimeout(first); clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [running]);

  const total = (s.isBreak ? s.breakMin : s.sessionMin) * 60;
  return { ...s, running, timeLeft: Math.min(total, secondsLeft(s, now)), total };
}

export const formatClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
