"use client";

import { useState } from "react";
import { ContentTrainingPanel } from "@/components/train-ai/ContentTrainingPanel";
import { GeneratedHistoryPanel } from "@/components/train-ai/GeneratedHistoryPanel";
import { TrainAIProvider } from "@/lib/train-ai-context";
import { Button } from "@/components/ui/button";
import { FileText, History } from "lucide-react";

export function CreateContentView({ teamId }: { teamId: string }) {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <TrainAIProvider>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Skriv utkast</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Last opp en fil eller lim inn en lenke. AI skriver et kort utkast med en gang.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setShowHistory((v) => !v)}>
            <History className="h-4 w-4 mr-1" />
            Historikk
          </Button>
        </div>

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
