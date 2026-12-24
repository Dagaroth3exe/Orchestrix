import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";

let auth: Auth | null = null;

/** Lazily initialised so a missing env var only breaks the request that needs it, not the whole build. */
export function adminAuth(): Auth {
  if (auth) return auth;

  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!projectId || !clientEmail || !privateKey) {
      throw new Error("FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY must be set");
    }
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }

  auth = getAuth();
  return auth;
}
