import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Client desks | Klever",
  description: "Published links and floor kiosks that answer from attached knowledge.",
};

export default async function ClientDesksPage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
