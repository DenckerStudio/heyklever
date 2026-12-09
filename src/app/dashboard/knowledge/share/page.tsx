import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Del | Klever",
  description: "Klient-URL-er som svarer fra kunnskapsbasen.",
};

export default async function KnowledgeSharePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
