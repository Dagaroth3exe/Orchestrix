import type { Alert, Note, Task } from "@/lib/types";

export type HomeData = {
  uid: string;
  name: string;
  tasks: Task[];
  notes: { id: string; title: string; preview: string; updatedAt: string }[];
  noteCount: number;
  unread: number;
};
type Lists = { notes: Note[]; tasks: Task[]; alerts: Alert[]; home: HomeData };

// Browser memory only: write from effects, never during render, or one user's data would sit on the server.
let lists: Partial<Lists> = {};
let version = 0;

export const cached = <K extends keyof Lists>(key: K): Lists[K] | undefined => lists[key];
export const remember = <K extends keyof Lists>(key: K, value: Lists[K]) => { lists[key] = value; };

/** Changes on every write or sign-in/out; a fetch that started under an older version is out of date. */
export const dataVersion = () => version;
export const markWrite = () => { version++; };
export const clearLists = () => { lists = {}; version++; };
