import { getServerUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

/**
 * Overview: source status, knowledge health, document pulse, AI chat.
 * Content is rendered by DashboardViewRenderer when currentView === 'overview'.
 */
export default async function DashboardOverviewPage() {
	const user = await getServerUser();
	if (!user) redirect("/signin");
	return null;
}
