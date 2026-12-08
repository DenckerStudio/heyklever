import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Library | Klever",
};

export default async function KnowledgeLibraryPage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
