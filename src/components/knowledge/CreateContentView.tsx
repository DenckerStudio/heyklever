"use client";

import { useState } from "react";
import Link from "next/link";
import { ContentTrainingPanel } from "@/components/train-ai/ContentTrainingPanel";
import { GeneratedHistoryPanel } from "@/components/train-ai/GeneratedHistoryPanel";
import { TrainAISettingsPanel } from "@/components/train-ai/TrainAISettingsPanel";
import { TrainAIProvider } from "@/lib/train-ai-context";
import { Button } from "@/components/ui/button";
import { FileText, History, Settings2, Sparkles } from "lucide-react";

export function CreateContentView({ teamId }: { teamId: string }) {
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  return (
    <TrainAIProvider>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Create content</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Optional. Generate a document from files or URLs when you need something that does not already exist in a connected folder.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowHistory((v) => !v)}>
              <History className="h-4 w-4 mr-1" />
              History
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowSettings((v) => !v)}>
              <Settings2 className="h-4 w-4 mr-1" />
              Brand defaults
            </Button>
          </div>
        </div>

        <div className="rounded-xl border bg-muted/20 p-4 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground">
            Prefer connecting a source under Sources. Use Create when you want Klever to draft a new document. To convert an existing file into Markdown without adding facts, use{" "}
            <Link href="/dashboard/knowledge/prepare" className="underline underline-offset-2 text-foreground">
              Prepare
            </Link>
            .
          </p>
        </div>

        {showSettings && (
          <div className="rounded-xl border p-4">
            <TrainAISettingsPanel />
          </div>
        )}

        {showHistory && (
          <div className="rounded-xl border p-4">
            <GeneratedHistoryPanel teamId={teamId} />
          </div>
        )}

        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Draft from content</h3>
          </div>
          <ContentTrainingPanel teamId={teamId} />
        </div>
      </div>
    </TrainAIProvider>
  );
}
