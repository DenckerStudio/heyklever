import { destinationForLegacyKey } from "@/lib/storage/legacy-layout";
import { listAllObjectKeysUnderPrefix, moveObject, type TeamStorageContext } from "@/lib/storage/team-storage";

export async function flattenLegacyTeamStorage(ctx: TeamStorageContext): Promise<{ moved: number; skipped: string[] }> {
  const keys = await listAllObjectKeysUnderPrefix(ctx, ctx.basePath);
  const { data: documents } = await ctx.admin
    .from("documents")
    .select("id, metadata")
    .eq("metadata->>team_id", ctx.teamId)
    .limit(1000);

  let moved = 0;
  const skipped: string[] = [];

  for (const key of keys) {
    const plan = destinationForLegacyKey(ctx.basePath, key);
    if (!plan || plan.dest === key) continue;
    try {
      await moveObject(ctx, key, plan.dest);
      moved += 1;
      await ctx.admin
        .from("ai_documents")
        .update({ object_path: plan.dest })
        .eq("team_id", ctx.teamId)
        .eq("object_path", key);
      const fileName = plan.dest.split("/").pop() || plan.dest;
      const context = plan.visibility === "public" ? "public" : "private";
      let stamped = false;
      for (const doc of documents ?? []) {
        const meta = { ...((doc.metadata ?? {}) as Record<string, unknown>) };
        let changed = false;
        for (const field of ["storage_path", "object_path", "path", "file_path"]) {
          if (meta[field] === key) {
            meta[field] = plan.dest;
            changed = true;
          }
        }
        if (!changed) continue;
        meta.visibility_scope = plan.visibility;
        meta.context = context;
        meta.file_name = fileName;
        await ctx.admin.from("documents").update({ metadata: meta, context, file_name: fileName }).eq("id", doc.id);
        stamped = true;
      }
      if (!stamped && !fileName.startsWith(".")) {
        await ctx.admin.from("documents").insert({
          team_id: ctx.teamId,
          file_name: fileName,
          context,
          metadata: {
            team_id: ctx.teamId,
            file_name: fileName,
            visibility_scope: plan.visibility,
            context,
            storage_path: plan.dest,
          },
        });
      }
    } catch (error) {
      console.error("flatten legacy object", {
        key,
        message: error instanceof Error ? error.message : "unknown",
      });
      skipped.push(key);
    }
  }

  return { moved, skipped };
}
