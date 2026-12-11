import { connectionResultSchema } from "@/lib/ai/extraction-schema";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const body = await request.json(); const jobId = String(body.jobId); const result = connectionResultSchema.parse(body.result);
  const { data: job } = await supabase.from("connection_jobs").select("id").eq("id", jobId).eq("user_id", user.id).eq("status", "completed").maybeSingle();
  if (!job) return NextResponse.json({ error: "関係提案の履歴が見つかりません。" }, { status: 404 });
  const { data: nodes } = await supabase.from("nodes").select("id,name").eq("status", "approved");
  const nodeIds = new Map((nodes ?? []).map((node) => [node.name, node.id]));
  const rows = result.suggestions.flatMap((item) => {
    const from = nodeIds.get(item.from); const to = nodeIds.get(item.to);
    return from && to && from !== to ? [{ user_id: user.id, from_node_id: from, to_node_id: to, relation_type: item.relation, evidence: `AIによる関係提案: ${item.reason}`, status: "approved" }] : [];
  });
  if (!rows.length) return NextResponse.json({ error: "採用できる関係候補がありません。" }, { status: 422 });
  const { error } = await supabase.from("edges").insert(rows);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await supabase.from("connection_jobs").update({ status: "approved" }).eq("id", job.id);
  return NextResponse.json({ ok: true });
}
