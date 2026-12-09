import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Review articles | Klever",
};

export default async function KnowledgeReviewPage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
