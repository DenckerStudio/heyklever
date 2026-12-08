import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Share | Klever",
  description: "Public Client URLs that answer from your knowledge base.",
};

export default async function KnowledgeSharePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
