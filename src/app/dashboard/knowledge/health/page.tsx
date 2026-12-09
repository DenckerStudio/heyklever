import { redirect } from "next/navigation";

export default function KnowledgeHealthPage() {
  redirect("/dashboard/analytics?tab=health");
}
