import { redirect } from "next/navigation";
import AppShell from "@/app/components/AppShell";
import { currentUser } from "@/lib/server/session";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/Login");
  return <AppShell>{children}</AppShell>;
}
