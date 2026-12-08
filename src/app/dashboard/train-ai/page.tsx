import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Create content | Klever",
  description: "Generate documents for your knowledge base.",
};

export default function TrainAIPage() {
  redirect("/dashboard/knowledge/create");
}
