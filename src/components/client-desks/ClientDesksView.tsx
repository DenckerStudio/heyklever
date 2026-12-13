"use client";

import Link from "next/link";
import { BarChart3, Headset } from "lucide-react";
import { KioskKnowledgePanel } from "@/components/kiosk/KioskKnowledgePanel";
import { DeskGroupsPanel } from "@/components/client-desks/DeskGroupsPanel";
import { ClientUrlManager } from "@/components/settings/ClientUrlManager";
import { Button } from "@/components/ui/button";
import { useTeams } from "@/lib/hooks/useTeams";
import { canPerform } from "@/lib/rbac";

export function ClientDesksView() {
  const { currentTeam } = useTeams();
  const canAdmin = currentTeam ? canPerform("admin", currentTeam.role) : false;

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Client desks</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Published links and floor kiosks that answer from attached knowledge.
          </p>
        </div>

        <div className="rounded-xl border bg-muted/20 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Headset className="h-4 w-4 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-medium">Walk-up integrations</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Jira Service Management and work sign-in stay in Settings. Deflection and kiosk health live in Analytics. Floor procedures are listed below.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/settings?tab=walk-up">Open Walk-up settings</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/analytics?tab=kiosk">
                <BarChart3 className="h-4 w-4 mr-1" />
                Walk-up analytics
              </Link>
            </Button>
          </div>
        </div>

        {!currentTeam?.id ? (
          <p className="text-sm text-muted-foreground py-12 text-center">Select a team to continue.</p>
        ) : (
          <>
            <KioskKnowledgePanel teamId={currentTeam.id} canAdmin={canAdmin} />
            {canAdmin && <DeskGroupsPanel teamId={currentTeam.id} />}
            <ClientUrlManager teamId={currentTeam.id} />
          </>
        )}
      </div>
    </div>
  );
}
