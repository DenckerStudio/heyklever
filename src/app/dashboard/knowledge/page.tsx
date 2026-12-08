import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Knowledge | Klever",
  description: "Connect sources, review the library, and close knowledge gaps.",
};

export default async function KnowledgePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  return null;
}
