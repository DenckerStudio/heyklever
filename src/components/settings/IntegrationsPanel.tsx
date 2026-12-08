"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FolderSync } from "lucide-react";

export function IntegrationsPanel() {
  return (
    <div className="rounded-xl border bg-card p-5 space-y-3">
      <h3 className="font-medium">Data sources</h3>
      <p className="text-sm text-muted-foreground">
        Google Drive and Microsoft 365 are connected from Knowledge. Folders stay in sync automatically — no file-by-file upload.
      </p>
      <Button asChild>
        <Link href="/dashboard/knowledge">
          <FolderSync className="h-4 w-4 mr-2" />
          Open Sources
        </Link>
      </Button>
    </div>
  );
}
