"use client";

import { DocumentPulseWidget } from "@/components/dashboard/DocumentPulseWidget";
import { KnowledgeGapsWidget } from "@/components/dashboard/KnowledgeGapsWidget";
import { SourcesStatusWidget } from "@/components/dashboard/SourcesStatusWidget";
import Link from "next/link";
import { MessageSquare } from "lucide-react";

export function OverviewView() {
  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Source status, recent indexing, and knowledge gaps for this team.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <SourcesStatusWidget />
        <KnowledgeGapsWidget />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <DocumentPulseWidget />
        <div className="rounded-lg border bg-card p-4 flex flex-col justify-center items-center min-h-[140px]">
          <MessageSquare className="h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground mb-3">AI Chat</p>
          <Link href="/dashboard" className="text-sm font-medium text-primary hover:underline">
            Open Notebook to chat with your knowledge base
          </Link>
        </div>
      </div>
    </div>
  );
}
