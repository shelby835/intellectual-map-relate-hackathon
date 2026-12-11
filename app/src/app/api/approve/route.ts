import { localSubmissionEnabled, localApprove } from "@/lib/submission/local";
import { submissionEnabled } from "@/lib/submission/config";
import { isSubmissionApproval } from "@/lib/submission/fixtures";
import { extractionResultSchema } from "@/lib/ai/extraction-schema";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  if (localSubmissionEnabled()) return localApprove(request);
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const body = await request.json(); const result = extractionResultSchema.parse(body.result); const jobId = String(body.jobId);
  const { data: job } = await supabase.from("extraction_jobs").select("source_id,status,result").eq("id", jobId).eq("user_id", user.id).single();
  if (!job) return NextResponse.json({ error: "抽出履歴が見つかりません。" }, { status: 404 });
  if (submissionEnabled()) {
    const original = extractionResultSchema.safeParse(job.result);
    if (job.status !== "completed" || !original.success || !isSubmissionApproval(result, original.data)) return NextResponse.json({ error: "提出用モードでは今回のAI候補を選択して承認してください。" }, { status: 400 });
  }
  const nodeIds = new Map<string, string>();
  for (const node of result.nodes) {
    const { data, error } = await supabase.from("nodes").upsert({ user_id: user.id, name: node.name, description: node.description, status: "approved" }, { onConflict: "user_id,name" }).select("id,name").single();
    if (error || !data) return NextResponse.json({ error: error?.message ?? "概念を保存できません。" }, { status: 500 });
    nodeIds.set(data.name, data.id);
    const { error: linkError } = await supabase.from("source_nodes").upsert({ source_id: job.source_id, node_id: data.id, user_id: user.id });
    if (linkError) return NextResponse.json({ error: linkError.message }, { status: 500 });
  }
  const edgeRows = result.edges.flatMap((edge) => {
    const from = nodeIds.get(edge.from); const to = nodeIds.get(edge.to);
    return from && to && from !== to ? [{ user_id: user.id, from_node_id: from, to_node_id: to, relation_type: edge.relation, evidence: edge.evidence, status: "approved" }] : [];
  });
  if (edgeRows.length) {
    const { data: savedEdges, error } = await supabase.from("edges").insert(edgeRows).select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (savedEdges?.length) {
      const { error: linkError } = await supabase.from("source_edges").insert(savedEdges.map((edge) => ({ source_id: job.source_id, edge_id: edge.id, user_id: user.id })));
      if (linkError) return NextResponse.json({ error: linkError.message }, { status: 500 });
    }
  }
  await supabase.from("extraction_jobs").update({ status: "approved" }).eq("id", jobId);
  return NextResponse.json({ ok: true });
}
