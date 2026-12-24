import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * Runs on the Edge, so it can only check whether the session cookie is
 * present — verifying it needs firebase-admin (Node-only). The authoritative
 * check happens server-side in app/(main)/layout.tsx via currentUser().
 */
export async function proxy(req: NextRequest) {
  if (!req.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/Login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/Notes/:path*", "/Tasks/:path*", "/Alerts/:path*", "/Focus/:path*", "/Records/:path*"],
};
