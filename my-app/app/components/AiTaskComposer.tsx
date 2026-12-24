"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import { Btn } from "@/app/components/kit";
import { cn } from "@/lib/utils";

interface AiTaskComposerProps {
  open: boolean;
  onClose: () => void;
  /** Raw rows as the server returned them (snake_case) — caller maps with its own dbRowToTask. */
  onCreated: (rows: Record<string, unknown>[]) => void;
}

const PLACEHOLDER = `e.g. "Finish the slides and email them to Sam by 5pm, review the PR before EOD, and call the printer tomorrow morning about the flyers — that one's not urgent."`;

export default function AiTaskComposer({ open, onClose, onCreated }: AiTaskComposerProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (busy) return;
    setText("");
    setError("");
    onClose();
  };

  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/tasks/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ text }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Couldn't parse that — please try again.");
        return;
      }
      onCreated(json.tasks ?? []);
      setText("");
      onClose();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-end bg-black/40 p-4 backdrop-blur-sm sm:place-items-center"
          onClick={close}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-line bg-surface p-5 shadow-lift md:p-6"
          >
            <div className="mb-3 flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Sparkles className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-fg">Add tasks with AI</h2>
                <p className="text-xs text-muted">Describe what needs doing — it&apos;ll split them up, set priority and due times.</p>
              </div>
              <button onClick={close} aria-label="Close" className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg">
                <X className="size-4.5" />
              </button>
            </div>

            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={PLACEHOLDER}
              rows={6}
              disabled={busy}
              className={cn(
                "w-full resize-none rounded-2xl border border-line bg-surface-2/60 px-4 py-3 text-sm leading-6 text-fg",
                "placeholder:text-subtle focus:border-accent focus:outline-none disabled:opacity-60"
              )}
            />

            {error && <p className="mt-3 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{error}</p>}

            <div className="mt-4 flex items-center justify-end gap-2">
              <Btn variant="ghost" size="sm" onClick={close} disabled={busy}>
                Cancel
              </Btn>
              <Btn variant="primary" size="sm" onClick={submit} disabled={busy || !text.trim()}>
                <Sparkles /> {busy ? "Thinking…" : "Create tasks"}
              </Btn>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
