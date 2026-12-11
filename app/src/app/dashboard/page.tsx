import { localSubmissionEnabled, localCall, type LocalDashboard } from "@/lib/submission/local";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Dashboard from "./dashboard";
import { submissionEnabled } from "@/lib/submission/config";
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (localSubmissionEnabled()) return <Dashboard {...await localCall<LocalDashboard>("dashboard")} submissionDemo graphExplorerEnabled />;
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: sources }, { data: nodes }, { data: edges }, { data: categories }, { data: sourceNodes }] = await Promise.all([
    supabase.from("sources").select("id,title,type,created_at").order("created_at", { ascending: false }),
    supabase.from("nodes").select("id,name,description").eq("status", "approved"),
    supabase.from("edges").select("id,from_node_id,to_node_id,relation_type,evidence").eq("status", "approved"),
    supabase.from("node_categories").select("node_id,major_name,minor_name"),
    supabase.from("source_nodes").select("node_id,source_id").eq("user_id", user.id),
  ]);
  return <Dashboard submissionDemo={submissionEnabled()} graphExplorerEnabled={process.env.GRAPH_EXPLORER_ENABLED === "true"} userId={user.id} initialSources={sources ?? []} initialNodes={nodes ?? []} initialEdges={edges ?? []} initialCategories={categories ?? []} sourceNodes={sourceNodes ?? []} />;
}
