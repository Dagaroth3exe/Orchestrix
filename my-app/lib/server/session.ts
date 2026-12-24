import "server-only";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { SESSION_COOKIE, SESSION_DAYS } from "@/lib/session-cookie";

export type SessionUser = { id: string; email: string; name: string };

function toSessionUser(decoded: { uid: string; email?: string; name?: string }): SessionUser {
  return { id: decoded.uid, email: decoded.email ?? "", name: decoded.name ?? "" };
}

/**
 * Exchange a freshly-minted Firebase ID token (from the client SDK) for an
 * httpOnly session cookie. The cookie itself is signed and verified by
 * Firebase — we never handle passwords or sign anything ourselves.
 */
export async function startSession(idToken: string): Promise<SessionUser> {
  const expiresIn = SESSION_DAYS * 24 * 60 * 60 * 1000;
  const [decoded, cookie] = await Promise.all([
    adminAuth().verifyIdToken(idToken),
    adminAuth().createSessionCookie(idToken, { expiresIn }),
  ]);
  (await cookies()).set(SESSION_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: expiresIn / 1000,
  });
  return toSessionUser(decoded);
}

export async function endSession() {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function currentUser(): Promise<SessionUser | null> {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  try {
    const decoded = await adminAuth().verifySessionCookie(cookie, true);
    return toSessionUser(decoded);
  } catch {
    return null;
  }
}
