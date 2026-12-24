import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/server/supabase";
import { currentUser } from "@/lib/server/session";

/**
 * One data endpoint for notes, tasks and alerts. Every query is forced to the
 * signed-in user's rows; only whitelisted fields can be filtered, sorted or
 * written. Uses the Supabase service-role key, so Postgres RLS is bypassed —
 * this route is the only thing allowed to read or write these tables.
 */

const TABLES = {
  notes: {
    filterable: ["id", "title"],
    sortable: ["updated_at", "created_at", "title"],
    writable: ["title", "preview", "content", "updated_at"],
  },
  tasks: {
    filterable: ["id", "completed", "priority", "due_date"],
    sortable: ["created_at", "due_date", "title"],
    writable: ["title", "description", "priority", "due_date", "due_time", "completed"],
  },
  alerts: {
    filterable: ["id", "read", "type"],
    sortable: ["created_at", "timestamp"],
    writable: ["read"],
  },
} as const;
type TableName = keyof typeof TABLES;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Filter = { col: string; op: "eq" | "in"; value: unknown };
type Query = {
  op: "select" | "insert" | "update" | "delete";
  filters?: Filter[];
  order?: { col: string; asc: boolean } | null;
  limit?: number | null;
  single?: boolean;
  head?: boolean;
  count?: boolean;
  payload?: Record<string, unknown>;
};

const fail = (error: string, status: number) => NextResponse.json({ data: null, error: { message: error }, count: null }, { status });

function pick(src: Record<string, unknown> | undefined, allowed: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of allowed) if (src && k in src) out[k] = src[k];
  return out;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ table: string }> }) {
  const user = await currentUser();
  if (!user) return fail("Not signed in", 401);

  const { table } = await ctx.params;
  if (!(table in TABLES)) return fail("Unknown table", 404);
  const spec = TABLES[table as TableName];

  const q = (await req.json().catch(() => null)) as Query | null;
  if (!q || !["select", "insert", "update", "delete"].includes(q.op)) return fail("Bad request", 400);

  // every filter must be whitelisted; ownership comes from the session, not the client
  const filters: { col: string; op: "eq" | "in"; value: unknown }[] = [];
  for (const f of q.filters ?? []) {
    if (f.col === "user_id") continue;
    if (!(spec.filterable as readonly string[]).includes(f.col)) return fail(`Can't filter on ${f.col}`, 400);
    if (f.col === "id") {
      const ids = (f.op === "in" ? (f.value as unknown[]) : [f.value]).map(String);
      if (!ids.every((v) => UUID.test(v))) return fail("Invalid id", 400);
    }
    filters.push(f);
  }

  const db = supabaseAdmin();

  try {
    if (q.op === "select") {
      let query = db.from(table).select("*", { count: q.count ? "exact" : undefined, head: q.head }).eq("user_id", user.id);
      for (const f of filters) query = f.op === "in" ? query.in(f.col, f.value as unknown[]) : query.eq(f.col, f.value);
      if (q.order) {
        if (!(spec.sortable as readonly string[]).includes(q.order.col)) return fail(`Can't sort on ${q.order.col}`, 400);
        query = query.order(q.order.col, { ascending: q.order.asc });
      }
      if (q.head) {
        const { count, error } = await query;
        if (error) throw error;
        return NextResponse.json({ data: null, error: null, count });
      }
      const lim = q.single ? 1 : Math.min(Math.max(1, Number(q.limit) || 500), 500);
      const { data, error, count } = await query.limit(lim);
      if (error) throw error;
      if (q.single) return data?.[0] ? NextResponse.json({ data: data[0], error: null, count }) : fail("Not found", 404);
      return NextResponse.json({ data, error: null, count });
    }

    if (q.op === "insert") {
      const row = { ...pick(q.payload, spec.writable), user_id: user.id };
      const { data, error } = await db.from(table).insert(row).select();
      if (error) throw error;
      return NextResponse.json({ data: q.single ? data?.[0] ?? null : data, error: null, count: null }, { status: 201 });
    }

    if (q.op === "update") {
      const set = pick(q.payload, spec.writable);
      if (!Object.keys(set).length) return fail("Nothing to update", 400);
      let query = db.from(table).update(set).eq("user_id", user.id);
      for (const f of filters) query = f.op === "in" ? query.in(f.col, f.value as unknown[]) : query.eq(f.col, f.value);
      const { data, error } = await query.select();
      if (error) throw error;
      return NextResponse.json({ data: q.single ? data?.[0] ?? null : data, error: null, count: null });
    }

    // delete
    let query = db.from(table).delete().eq("user_id", user.id);
    for (const f of filters) query = f.op === "in" ? query.in(f.col, f.value as unknown[]) : query.eq(f.col, f.value);
    const { error } = await query;
    if (error) throw error;
    return NextResponse.json({ data: null, error: null, count: null });
  } catch (err) {
    const e = err as { message?: string };
    console.error(`[data/${table}]`, err);
    return fail(e.message ?? "Database error", 500);
  }
}
