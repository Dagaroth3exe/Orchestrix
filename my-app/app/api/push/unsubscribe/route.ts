import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/session";
import { supabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const endpoint = body?.endpoint;
  if (!endpoint) return NextResponse.json({ error: "Missing endpoint" }, { status: 400 });

  const { error } = await supabaseAdmin().from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
  if (error) {
    console.error("[push/unsubscribe]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
