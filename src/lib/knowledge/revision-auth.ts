import type { NextRequest } from "next/server";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";

export function revisionServiceAuthorized(req: NextRequest): boolean {
  const header = req.headers.get("x-knowledge-revision-secret")?.trim() ?? "";
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const presented = header || bearer;
  if (!presented) return false;

  const configured = process.env.KNOWLEDGE_REVISION_SECRET?.trim();
  if (configured && presented === configured) return true;

  try {
    return presented === getSupabaseSecretKey();
  } catch {
    return false;
  }
}
