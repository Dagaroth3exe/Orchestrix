import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/session";
import { sendPush } from "@/lib/server/push";
import { supabaseAdmin } from "@/lib/server/supabase";

async function summaryFor(userId: string): Promise<{ title: string; body: string; url: string }> {
  const db = supabaseAdmin();
  const [{ count: done }, { count: pending }] = await Promise.all([
    db.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("completed", true),
    db.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("completed", false),
  ]);

  const body =
    (pending ?? 0) === 0
      ? `All clear — ${done ?? 0} task${done === 1 ? "" : "s"} done today. 🎉`
      : `${done ?? 0} done, ${pending ?? 0} still pending today.`;

  return { title: "Orchestrix — end of day", body, url: "/Tasks" };
}

/** Sends the summary to every subscription for one user, pruning any that are dead. */
async function notifyUser(userId: string) {
  const db = supabaseAdmin();
  const { data: subs, error } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
  if (error) console.error("[daily-summary] couldn't read push_subscriptions", error);
  if (error || !subs?.length) return { sent: 0 };

  const payload = await summaryFor(userId);
  let sent = 0;
  for (const sub of subs) {
    const ok = await sendPush(sub, payload);
    if (ok) sent++;
    else await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  }
  return { sent };
}

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const givenSecret = req.headers.get("x-cron-secret");

  // cron mode: fan out to every subscribed user (for a future scheduled job)
  if (cronSecret && givenSecret === cronSecret) {
    const { data: rows, error } = await supabaseAdmin().from("push_subscriptions").select("user_id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const userIds = [...new Set((rows ?? []).map((r) => r.user_id as string))];
    const results = await Promise.all(userIds.map(notifyUser));
    const sent = results.reduce((n, r) => n + r.sent, 0);
    return NextResponse.json({ ok: true, users: userIds.length, sent });
  }

  // manual mode: the signed-in browser testing its own summary
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { sent } = await notifyUser(user.id);
  return NextResponse.json({ ok: true, sent });
}
