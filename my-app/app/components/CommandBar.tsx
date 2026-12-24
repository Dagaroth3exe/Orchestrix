"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, BookOpen, CheckSquare, Sparkles, Timer } from "lucide-react";
import { Btn, Equalizer } from "@/app/components/kit";
import { askAgent, type AgentMode, type AgentResult } from "@/lib/agent";
import { db } from "@/lib/db";
import { formatClock, useFocusTimer } from "@/lib/focusTimer";
import { formatDue, formatTime } from "@/lib/format";
import { cached, remember } from "@/lib/listCache";

const EXAMPLES = [
  { icon: CheckSquare, label: "Tasks", text: "Remind me to " },
  { icon: BookOpen, label: "Note", text: "Save this note: " },
  { icon: Timer, label: "Focus 25m", text: "Start a 25 minute focus timer", run: true },
];

const TIMER_SAID = { start: "Focus timer started", break: "Break started", pause: "Timer paused", resume: "Timer resumed", stop: "Timer stopped" };

export default function CommandBar({ onCreated, onUndone }: { onCreated: (r: AgentResult) => void; onUndone: (r: AgentResult) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AgentResult | null>(null);
  const [undone, setUndone] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const timer = useFocusTimer();

  // grow with the text (iOS Safari doesn't size textareas to their content)
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const run = async (value: string, mode: AgentMode = "auto") => {
    if (!value.trim() || busy) return;
    setBusy(true);
    setResult(null);
    setUndone(false);
    const r = await askAgent(value, mode);
    setBusy(false);
    setResult(r);
    if (r.tasks.length || r.notes.length) onCreated(r);
    if (!r.error && !r.unclear) setText("");
  };

  const undo = async () => {
    if (!result) return;
    const taskIds = result.tasks.map((t) => t.id);
    const noteIds = result.notes.map((n) => n.id);
    const replies = await Promise.all([
      taskIds.length ? db.from("tasks").delete().in("id", taskIds) : null,
      noteIds.length ? db.from("notes").delete().in("id", noteIds) : null,
    ]);
    if (replies.some((r) => r?.error)) {
      setResult({ ...result, error: "Couldn't undo that. Please delete it from its page." });
      return;
    }
    const tasks = cached("tasks");
    if (tasks) remember("tasks", tasks.filter((t) => !taskIds.includes(t.id)));
    const notes = cached("notes");
    if (notes) remember("notes", notes.filter((n) => !noteIds.includes(n.id)));
    onUndone(result);
    setUndone(true);
  };

  const saved = result ? result.tasks.length + result.notes.length : 0;

  return (
    <section aria-label="Ask Opusday" className="rounded-2xl border-2 border-accent bg-surface p-4 md:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="size-5 text-accent" />
        <h2 className="text-[15px] font-semibold text-fg">Ask Opusday</h2>
        {timer.running && (
          <Link href="/Focus" className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent tabular-nums">
            <Timer className="size-3.5" />
            {timer.isBreak ? "Break" : "Focus"} {formatClock(timer.timeLeft)}
          </Link>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); run(text); }} className="flex items-end gap-2 rounded-xl bg-surface-2 p-2 pl-4">
        <textarea
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // on a phone, Enter makes a new line; the button sends
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); run(text); }
          }}
          rows={1}
          disabled={busy}
          aria-label="Add tasks, save a note or start a timer"
          placeholder="A task, note or timer…"
          className="max-h-52 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 text-fg placeholder:text-subtle focus:outline-none disabled:opacity-60"
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-ink disabled:opacity-40">
          <ArrowUp className="size-5" />
        </button>
      </form>

      <div className="mt-3 text-sm" aria-live="polite">
        {busy ? (
          <p className="flex items-center gap-2.5 text-muted"><Equalizer /> Working on it…</p>
        ) : result ? (
          <div className="space-y-2">
            {result.error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-danger">{result.error}</p>}
            {undone ? (
              <p className="text-muted">Undone.</p>
            ) : (
              <>
                {result.tasks.map((t) => (
                  <Link key={t.id} href={`/Tasks?open=${t.id}`} className="flex items-center gap-2 text-fg">
                    <CheckSquare className="size-4 shrink-0 text-success" />
                    <span className="truncate">{t.title}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{t.dueDate ? `${formatDue(t.dueDate)}${t.dueTime ? `, ${formatTime(t.dueTime)}` : ""}` : "Task added"}</span>
                  </Link>
                ))}
                {result.notes.map((n) => (
                  <Link key={n.id} href={`/Notes?open=${n.id}`} className="flex items-center gap-2 text-fg">
                    <BookOpen className="size-4 shrink-0 text-success" />
                    <span className="truncate">{n.title}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">Note saved</span>
                  </Link>
                ))}
                {result.timer && (
                  <Link href="/Focus" className="flex items-center gap-2 text-fg">
                    <Timer className="size-4 shrink-0 text-success" /> {TIMER_SAID[result.timer.action]}
                  </Link>
                )}
                {saved > 0 && <Btn size="sm" onClick={undo}>Undo</Btn>}
              </>
            )}
            {result.unclear && !result.error && (
              <div>
                <p className="mb-2 text-muted">What should I do with this?</p>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" onClick={() => run(text, "note")}><BookOpen /> Save as a note</Btn>
                  <Btn size="sm" onClick={() => run(text, "tasks")}><CheckSquare /> Make tasks</Btn>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map(({ icon: Icon, label, text: example, run: now }) => (
              <Btn
                key={label}
                size="sm"
                onClick={() => {
                  if (now) { run(example); return; }
                  setText(example);
                  input.current?.focus();
                }}
              >
                <Icon /> {label}
              </Btn>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
