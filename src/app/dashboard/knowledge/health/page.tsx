import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Knowledge health | Klever",
};

export default async function KnowledgeHealthPage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
