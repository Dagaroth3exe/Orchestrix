/**
 * Shared with proxy.ts (Edge runtime), which can only check for the cookie's
 * presence — it can't import firebase-admin (Node-only) to verify it. Keep
 * this file free of server-only / firebase-admin imports.
 */
export const SESSION_COOKIE = "orx_session";
export const SESSION_DAYS = 14; // max allowed by Firebase session cookies
