import { NextRequest, NextResponse } from "next/server";
import { currentUser, startSession } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}

/** Client calls this right after Firebase sign-in/sign-up (and on token refresh) with a fresh ID token. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const idToken = String(body?.idToken ?? "");
  if (!idToken) return NextResponse.json({ error: "Missing idToken" }, { status: 400 });

  try {
    const user = await startSession(idToken);
    return NextResponse.json({ user });
  } catch (err) {
    console.error("[auth/session]", err);
    return NextResponse.json({ error: "Couldn't start session" }, { status: 401 });
  }
}
