import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { supabaseAdmin } from "@/lib/server/supabase";

/** n8n webhook: requires the x-api-key header to match N8N_API_KEY. */
export async function POST(req: NextRequest) {
  const key = process.env.N8N_API_KEY;
  if (!key || req.headers.get("x-api-key") !== key) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const { user_id, title, description, priority, due_date } = body;
  if (!user_id || !title) {
    return NextResponse.json({ error: "Missing required fields: user_id, title" }, { status: 400 });
  }

  try {
    await adminAuth().getUser(String(user_id));
  } catch {
    return NextResponse.json({ error: "Unknown user_id" }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin()
    .from("tasks")
    .insert({ user_id, title, description: description ?? "", priority: priority ?? "medium", due_date: due_date ?? null, completed: false })
    .select()
    .single();

  if (error) {
    console.error("[api/tasks]", error);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ task: data }, { status: 201 });
}
