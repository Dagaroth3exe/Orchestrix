import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/session";
import { supabaseAdmin } from "@/lib/server/supabase";

/**
 * The "AI agent": turns a free-form paragraph of tasks into structured rows
 * in the tasks table. Uses Groq (fast Llama inference) with JSON mode.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const PRIORITIES = new Set(["high", "medium", "low"]);

type ParsedTask = { title: string; description: string; priority: "high" | "medium" | "low"; due_date: string | null; due_time: string | null };

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: "AI task parsing isn't configured (GROQ_API_KEY is missing)." }, { status: 503 });

  const { text } = await req.json().catch(() => ({ text: "" }));
  if (!text || !String(text).trim()) return NextResponse.json({ error: "Nothing to parse." }, { status: 400 });

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const weekday = now.toLocaleDateString("en-US", { weekday: "long" });

  const systemPrompt = `You split a person's free-form note into a to-do list and return ONLY raw JSON, no markdown, no code fences.

Today is ${weekday}, ${today}. Resolve relative dates against it: "today"/"EOD"/"end of day" -> ${today}; "tomorrow" -> the next day; a weekday name -> the next occurrence of that weekday; "this week"/no date mentioned -> null. If a specific time is given but no date, assume due_date is ${today} (today) — never return a due_time with a null due_date.
Resolve times to 24-hour "HH:MM" (e.g. "3pm" -> "15:00", "9:30am" -> "09:30"); if no time is mentioned, null.
Infer priority ("high" | "medium" | "low") from urgency words (ASAP, urgent, critical -> high; "whenever", "low priority" -> low; otherwise medium).
Split the note into separate tasks — one per distinct action item, not one giant task.

Return exactly this shape:
{"tasks": [{"title": string, "description": string, "priority": "high"|"medium"|"low", "due_date": "YYYY-MM-DD" | null, "due_time": "HH:MM" | null}]}

"title" is a short action phrase. "description" is any extra detail from the note, or "" if none. Keep titles concise; put specifics in description.`;

  let content: string;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: String(text) },
        ],
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      const message = data?.error?.message ?? `Groq error ${res.status}`;
      return NextResponse.json({ error: message }, { status: 500 });
    }
    content = data.choices?.[0]?.message?.content ?? "";
  } catch (err) {
    console.error("[tasks/parse] fetch error:", err);
    const message = err instanceof Error ? err.message : "Network error";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  let rawTasks: unknown[];
  try {
    const parsed = JSON.parse(content);
    rawTasks = Array.isArray(parsed?.tasks) ? parsed.tasks : [];
  } catch {
    return NextResponse.json({ error: "The AI's response wasn't valid JSON — try rephrasing." }, { status: 502 });
  }

  const tasks: ParsedTask[] = rawTasks
    .map((t) => {
      const o = t as Record<string, unknown>;
      const title = String(o.title ?? "").trim().slice(0, 300);
      if (!title) return null;
      const priority = PRIORITIES.has(String(o.priority)) ? (o.priority as ParsedTask["priority"]) : "medium";
      const due_time = typeof o.due_time === "string" && TIME_RE.test(o.due_time) ? o.due_time : null;
      // a time with no date is incoherent in the UI — fall back to today rather than trust the model to remember
      const due_date = typeof o.due_date === "string" && DATE_RE.test(o.due_date) ? o.due_date : due_time ? today : null;
      return { title, description: String(o.description ?? "").slice(0, 20_000), priority, due_date, due_time };
    })
    .filter((t): t is ParsedTask => t !== null);

  if (!tasks.length) return NextResponse.json({ error: "Couldn't find any tasks in that — try being more specific." }, { status: 422 });

  const rows = tasks.map((t) => ({ ...t, user_id: user.id, completed: false }));
  const { data, error } = await supabaseAdmin().from("tasks").insert(rows).select();
  if (error) {
    console.error("[tasks/parse] insert error:", error);
    return NextResponse.json({ error: "Parsed the tasks, but couldn't save them." }, { status: 500 });
  }

  return NextResponse.json({ tasks: data }, { status: 201 });
}
