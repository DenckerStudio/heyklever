import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function KnowledgeSharePage() {
  const user = await getServerUser();
  if (!user) redirect("/signin");
  redirect("/dashboard/client-desks");
}
