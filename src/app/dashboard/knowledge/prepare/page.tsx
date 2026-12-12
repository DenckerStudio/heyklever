import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Prepare document | Klever",
  description: "Convert an existing document into faithful Markdown.",
};

export default async function KnowledgePreparePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
