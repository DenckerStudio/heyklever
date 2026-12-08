import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createMemberFolder } from "@/lib/storage/member-folders";
import {
  createSupabaseStorageFolder,
  type CreateSupabaseFolderResult,
  getDefaultBucket,
} from "@/lib/storage/team-storage";

export type CreateTeamFolderResult = CreateSupabaseFolderResult & {
  folderId?: string;
  folderName?: string;
  folderUrl?: string;
  publicFolderId?: string;
  privateFolderId?: string;
};

/**
 * Creates the default Supabase Storage folder structure for a team and
 * inserts the corresponding row in team_folders.
 */
export async function createTeamFolder(
  teamId: string,
  teamName: string,
  userId: string
): Promise<CreateTeamFolderResult> {
  try {
    const folderResult = await createSupabaseStorageFolder(teamId, teamName);
    if (!folderResult.success || !folderResult.folderId) {
      return {
        success: false,
        message: folderResult.message || "Failed to create storage folder",
      };
    }

    await createMemberFolder(teamId, userId).catch((err) =>
      console.error("Error creating member folder:", err)
    );

    const bucket = folderResult.storageBucket || getDefaultBucket();
    const teamCode = teamId.substring(0, 8).toUpperCase();
    const mainNamespace = `team_${teamCode}_main`;
    const publicNamespace = `team_${teamCode}_public`;
    const privateNamespace = `team_${teamCode}_private`;

    const supabase = await createSupabaseServerClient();
    const { error: dbError } = await supabase.from("team_folders").insert({
      team_id: teamId,
      provider: "supabase_storage",
      folder_id: folderResult.folderId,
      folder_name: folderResult.folderName || `${teamName} - Supabase`,
      folder_url: folderResult.folderUrl || `supabase://${bucket}/${folderResult.folderId}`,
      storage_bucket: bucket,
      pinecone_namespace: mainNamespace,
      public_namespace: publicNamespace,
      private_namespace: privateNamespace,
      public_folder_id: folderResult.publicFolderId || folderResult.folderId,
      private_folder_id: folderResult.privateFolderId || folderResult.folderId,
    });

    if (dbError) {
      console.error("Error storing team folder:", dbError);
      return { success: false, message: `Failed to store folder info: ${dbError.message}` };
    }

    return {
      success: true,
      folderId: folderResult.folderId,
      folderName: folderResult.folderName,
      folderUrl: folderResult.folderUrl,
      publicFolderId: folderResult.publicFolderId,
      privateFolderId: folderResult.privateFolderId,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to create storage folders: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}