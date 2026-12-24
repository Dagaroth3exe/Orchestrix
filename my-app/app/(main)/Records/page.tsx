import { redirect } from "next/navigation";

/**
 * The Listening Room (vinyl/turntable) is pulled from the app for now.
 * Its real implementation is kept at page.tsx.disabled, alongside
 * app/components/listening/ and lib/records.ts / lib/vinylAudio.ts — nothing
 * was deleted, so this is easy to bring back later.
 */
export default function RecordsPage() {
  redirect("/dashboard");
}
