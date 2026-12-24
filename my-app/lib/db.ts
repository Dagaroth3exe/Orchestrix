"use client";

/**
 * Browser-side data & auth client for Orchestrix.
 *
 * Auth runs against Firebase (client SDK); every successful sign-in/sign-up
 * hands the ID token to /api/auth/session, which mints the httpOnly session
 * cookie that the rest of the app (proxy.ts, API routes) actually trusts.
 * Data talks to the app's own API — `db.from("notes").select()…` — which is
 * authorised by that cookie and backed by Supabase on the server.
 */

import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  OAuthProvider,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type AuthProvider,
  type User as FirebaseUser,
} from "firebase/auth";
import { auth as firebaseAuth } from "@/lib/firebase/client";

export type DbUser = { id: string; email: string; user_metadata: { full_name: string; name?: string } };
export type DbSession = { user: DbUser };
type Err = { message: string; code?: string } | null;
// rows are plain JSON objects shaped by the server's models (same loose typing the pages used before)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
/** Lists (`data.map(...)`) and single rows (`data.id`) share one loose type, as with the previous client. */
type Result = { data: (Row[] & Row) | null; error: Err; count: number | null };

let sessionCache: { at: number; value: DbSession | null } | null = null;
const SESSION_TTL = 15_000;

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

/** Maps Firebase's error codes to the same friendly copy the old bcrypt backend used. */
function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/weak-password":
      return "Password must be at least 8 characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Couldn't reach the server. Check your connection and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using a different sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized for sign-in yet.";
    default:
      return err instanceof Error ? err.message : "Something went wrong. Please try again.";
  }
}

function toDbSession(user: FirebaseUser): DbSession {
  return { user: { id: user.uid, email: user.email ?? "", user_metadata: { full_name: user.displayName ?? "" } } };
}

/** Hands the ID token to the server, which mints the httpOnly session cookie proxy.ts/API routes trust. */
async function syncSessionCookie(user: FirebaseUser, forceRefresh = false) {
  const idToken = await user.getIdToken(forceRefresh);
  const { res, json } = await post("/api/auth/session", { idToken });
  if (!res.ok) throw new Error(json.error ?? "Couldn't start session");
}

function waitForFirebaseUser(): Promise<FirebaseUser | null> {
  return new Promise((resolve) => {
    const unsubscribe = onIdTokenChanged(firebaseAuth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

/**
 * Popup sign-in is blocked by browsers more often than it should be (strict
 * popup blockers, and especially installed/standalone PWAs — Safari on iOS
 * barely supports popups once the app is added to the Home Screen). Fall
 * back to a full-page redirect, which always works; completeRedirectSignIn()
 * picks the result back up after Firebase sends the user back here.
 */
async function signInWithOAuth(provider: AuthProvider) {
  try {
    const { user } = await signInWithPopup(firebaseAuth, provider);
    await syncSessionCookie(user, true);
    const session = toDbSession(user);
    sessionCache = { at: Date.now(), value: session };
    return { data: { session }, error: null };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return { data: { session: null }, error: null }; // user backed out — not a real error
    }
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(firebaseAuth, provider); // navigates away; completeRedirectSignIn() finishes this on return
      return { data: { session: null }, error: null };
    }
    return { data: { session: null }, error: { message: friendlyAuthError(err) } };
  }
}

// keep the server's httpOnly cookie in step whenever Firebase silently refreshes the ID token
if (typeof window !== "undefined") {
  onIdTokenChanged(firebaseAuth, (user) => {
    if (user) syncSessionCookie(user).catch(() => {});
  });
}

const auth = {
  async getSession(): Promise<{ data: { session: DbSession | null }; error: Err }> {
    if (sessionCache && Date.now() - sessionCache.at < SESSION_TTL) return { data: { session: sessionCache.value }, error: null };
    try {
      const user = await waitForFirebaseUser();
      const value = user ? toDbSession(user) : null;
      sessionCache = { at: Date.now(), value };
      return { data: { session: value }, error: null };
    } catch {
      return { data: { session: null }, error: { message: "Network error" } };
    }
  },

  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const { user } = await signInWithEmailAndPassword(firebaseAuth, email, password);
      await syncSessionCookie(user);
      const session = toDbSession(user);
      sessionCache = { at: Date.now(), value: session };
      return { data: { session }, error: null };
    } catch (err) {
      return { data: { session: null }, error: { message: friendlyAuthError(err) } };
    }
  },

  async signUp({ email, password, options }: { email: string; password: string; options?: { data?: { full_name?: string } } }) {
    try {
      const { user } = await createUserWithEmailAndPassword(firebaseAuth, email, password);
      const fullName = options?.data?.full_name ?? "";
      if (fullName) await updateProfile(user, { displayName: fullName });
      await syncSessionCookie(user, true);
      const session = toDbSession(user);
      sessionCache = { at: Date.now(), value: session };
      return { data: { session }, error: null };
    } catch (err) {
      return { data: { session: null }, error: { message: friendlyAuthError(err) } };
    }
  },

  async signInWithGoogle() {
    return signInWithOAuth(new GoogleAuthProvider());
  },

  async signInWithApple() {
    const provider = new OAuthProvider("apple.com");
    provider.addScope("email");
    provider.addScope("name");
    return signInWithOAuth(provider);
  },

  /**
   * Call once on app load (e.g. the Login page) to finish a sign-in that fell
   * back to a redirect. Firebase sometimes finishes processing the redirect
   * (and fires onIdTokenChanged) before getRedirectResult() itself resolves,
   * so that call alone isn't reliable — fall back to just checking whether a
   * user is now signed in at all.
   */
  async completeRedirectSignIn(): Promise<{ data: { session: DbSession | null }; error: Err }> {
    try {
      const result = await getRedirectResult(firebaseAuth);
      const user = result?.user ?? (await waitForFirebaseUser());
      if (!user) return { data: { session: null }, error: null }; // no redirect was pending, nobody signed in
      await syncSessionCookie(user, true);
      const session = toDbSession(user);
      sessionCache = { at: Date.now(), value: session };
      return { data: { session }, error: null };
    } catch (err) {
      return { data: { session: null }, error: { message: friendlyAuthError(err) } };
    }
  },

  async signOut() {
    await firebaseSignOut(firebaseAuth).catch(() => {});
    await post("/api/auth/logout", {});
    sessionCache = { at: Date.now(), value: null };
    return { error: null };
  },
};

/* ───────── query builder ───────── */

type Table = "notes" | "tasks" | "alerts";

class Query implements PromiseLike<Result> {
  private q: {
    op: "select" | "insert" | "update" | "delete";
    filters: { col: string; op: "eq" | "in"; value: unknown }[];
    order: { col: string; asc: boolean } | null;
    limit: number | null;
    single: boolean;
    head: boolean;
    count: boolean;
    payload?: Record<string, unknown>;
  } = { op: "select", filters: [], order: null, limit: null, single: false, head: false, count: false };

  constructor(private table: Table) {}

  select(_cols?: string, opts?: { count?: "exact"; head?: boolean }) {
    if (this.q.op === "select") {
      this.q.count = opts?.count === "exact";
      this.q.head = !!opts?.head;
    }
    return this;
  }
  insert(row: Record<string, unknown>) { this.q.op = "insert"; this.q.payload = row; return this; }
  update(values: Record<string, unknown>) { this.q.op = "update"; this.q.payload = values; return this; }
  delete() { this.q.op = "delete"; return this; }
  eq(col: string, value: unknown) { this.q.filters.push({ col, op: "eq", value }); return this; }
  in(col: string, value: unknown[]) { this.q.filters.push({ col, op: "in", value }); return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.q.order = { col, asc: opts?.ascending ?? true }; return this; }
  limit(n: number) { this.q.limit = n; return this; }
  single() { this.q.single = true; return this; }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.run().then(ok, fail);
  }

  private async run(): Promise<Result> {
    try {
      const { res, json } = await post(`/api/data/${this.table}`, this.q);
      if (res.status === 401) sessionCache = { at: Date.now(), value: null };
      return {
        data: json.data ?? null,
        error: json.error ?? (res.ok ? null : { message: `Request failed (${res.status})` }),
        count: json.count ?? null,
      };
    } catch {
      return { data: null, error: { message: "Network error — check your connection." }, count: null };
    }
  }
}

export const db = {
  auth,
  from: (table: Table) => new Query(table),
};
