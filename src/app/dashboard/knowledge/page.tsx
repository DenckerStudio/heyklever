import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Kilder | Klever",
  description: "Koble kilder og start utkast til kiosken.",
};

export default async function KnowledgePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
