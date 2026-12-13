import { redirect } from "next/navigation";

export default function KnowledgeCreateRedirectPage() {
  redirect("/dashboard/knowledge/library");
}