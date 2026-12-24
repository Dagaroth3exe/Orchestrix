"use client";

/** Thin client for enabling/disabling the end-of-day task-summary push notification. */

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const base64Safe = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64Safe);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function isPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && window.isSecureContext;
}

export async function getPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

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

export async function enablePush(): Promise<{ error: string | null }> {
  if (!isPushSupported()) return { error: "Push notifications aren't supported in this browser." };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { error: "Notification permission was denied." };

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return { error: "Push isn't configured yet." };

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));

  const { res, json } = await post("/api/push/subscribe", { subscription: sub.toJSON() });
  if (!res.ok) return { error: json.error ?? "Couldn't save the subscription." };
  return { error: null };
}

export async function disablePush(): Promise<{ error: string | null }> {
  const sub = await getPushSubscription();
  if (!sub) return { error: null };
  await post("/api/push/unsubscribe", { endpoint: sub.endpoint });
  await sub.unsubscribe();
  return { error: null };
}

export async function sendTestSummaryNow(): Promise<{ error: string | null }> {
  const { res, json } = await post("/api/notifications/daily-summary", {});
  if (!res.ok) return { error: json.error ?? "Couldn't send the summary." };
  return { error: null };
}
