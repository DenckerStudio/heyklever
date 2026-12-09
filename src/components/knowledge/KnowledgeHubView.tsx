"use client";

import { usePathname, useRouter } from "next/navigation";
import { ClipboardCheck, FolderSync, Share2 } from "lucide-react";
import { knowledgeTabFromPath, knowledgeTabToPath, type KnowledgeTab } from "@/lib/contexts/DashboardViewContext";
import { useTeams } from "@/lib/hooks/useTeams";
import { cn } from "@/lib/utils";
import { SourcesView } from "./SourcesView";
import { ReviewView } from "./ReviewView";
import { ClientUrlManager } from "@/components/settings/ClientUrlManager";

const TABS: { id: KnowledgeTab; label: string; icon: typeof FolderSync }[] = [
  { id: "sources", label: "Kilder", icon: FolderSync },
  { id: "review", label: "Utkast", icon: ClipboardCheck },
  { id: "share", label: "Del", icon: Share2 },
];

export function KnowledgeHubView() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentTeam } = useTeams();
  const tab = knowledgeTabFromPath(pathname);

  return (
    <div className="h-full flex flex-col">
      <div className="px-6 pt-6 pb-4 border-b border-border/40">
        <div className="max-w-5xl mx-auto space-y-4">
          <div>
            <h1 className="text-2xl font-semibold">Kunnskap</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Koble kilder, skriv utkast, og del en klient-URL.
            </p>
          </div>
          <div className="flex gap-2 overflow-x-auto">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => router.push(knowledgeTabToPath(item.id))}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors shrink-0",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-5xl mx-auto">
          {!currentTeam?.id ? (
            <p className="text-sm text-muted-foreground py-12 text-center">Velg et team for å fortsette.</p>
          ) : tab === "sources" ? (
            <SourcesView teamId={currentTeam.id} />
          ) : tab === "review" ? (
            <ReviewView teamId={currentTeam.id} />
          ) : (
            <ClientUrlManager teamId={currentTeam.id} />
          )}
        </div>
      </div>
    </div>
  );
}
