"use client";

import { db } from "@/lib/db";
import { formatRelative } from "@/lib/format";
import { cached, dataVersion, remember } from "@/lib/listCache";
import type { Alert, Note, Task } from "@/lib/types";

type Row = Record<string, unknown>;

export const rowToNote = (r: Row): Note => ({
  id: r.id as string,
  title: r.title as string,
  preview: r.preview as string,
  content: r.content as string,
  updatedAt: formatRelative(r.updated_at as string),
});

export const rowToTask = (r: Row): Task => ({
  id: r.id as string,
  title: r.title as string,
  description: r.description as string,
  priority: r.priority as Task["priority"],
  dueDate: r.due_date as string,
  dueTime: (r.due_time as string | null) ?? undefined,
  completed: r.completed as boolean,
});

/** `stale` means something was saved while this was loading, so the result must not replace what's on screen. */
async function load<T>(table: "notes" | "tasks" | "alerts", order: string, map: (r: Row) => T) {
  const started = dataVersion();
  const { data, error } = await db.from(table).select("*").order(order, { ascending: false });
  return { data: data ? data.map(map) : null, error, stale: started !== dataVersion() };
}

export const loadNotes = () => load("notes", "updated_at", rowToNote);
export const loadTasks = () => load("tasks", "created_at", rowToTask);
export const loadAlerts = () => load("alerts", "created_at", (r) => r as unknown as Alert);

/** Fetch the other tabs' data ahead of the first tap. */
export async function warmLists() {
  const [n, t, a] = await Promise.all([
    cached("notes") ? null : loadNotes(),
    cached("tasks") ? null : loadTasks(),
    cached("alerts") ? null : loadAlerts(),
  ]);
  if (n?.data && !n.stale && !cached("notes")) remember("notes", n.data);
  if (t?.data && !t.stale && !cached("tasks")) remember("tasks", t.data);
  if (a?.data && !a.stale && !cached("alerts")) remember("alerts", a.data);
}
