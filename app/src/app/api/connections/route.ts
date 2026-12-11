import { embedKnowledge, suggestConnections } from "@/lib/ai/gemini";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const [{ data: nodeRows }, { data: edgeRows }] = await Promise.all([
    supabase.from("nodes").select("id,name,description,embedding").eq("status", "approved").order("created_at").limit(40),
    supabase.from("edges").select("from_node_id,to_node_id,relation_type").eq("status", "approved"),
  ]);
  if (!nodeRows || nodeRows.length < 2) return NextResponse.json({ error: "関係提案には承認済みの概念が2件以上必要です。" }, { status: 422 });
  const nodes = [...nodeRows];
  try {
    for (let index = 0; index < nodes.length; index += 1) {
      if (nodes[index].embedding) continue;
      const embedding = await embedKnowledge(`${nodes[index].name}\n${nodes[index].description ?? ""}`.slice(0, 6_000));
      const vector = `[${embedding.join(",")}]`;
      const { error } = await supabase.from("nodes").update({ embedding: vector }).eq("id", nodes[index].id).eq("user_id", user.id);
      if (error) throw error;
      nodes[index] = { ...nodes[index], embedding: vector };
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "意味検索の準備に失敗しました。";
    return NextResponse.json({ error: message }, { status: 422 });
  }
  const names = new Map(nodes.map((node) => [node.id, node.name]));
  const existing = (edgeRows ?? []).flatMap((edge) => {
    const from = names.get(edge.from_node_id); const to = names.get(edge.to_node_id);
    return from && to ? [{ from, to, relation: edge.relation_type }] : [];
  });
  const { data: job, error: jobError } = await supabase.from("connection_jobs").insert({ user_id: user.id, status: "processing" }).select().single();
  if (jobError || !job) return NextResponse.json({ error: jobError?.message ?? "提案処理を開始できません。" }, { status: 500 });
  try {
    const semanticPairMap = new Map<string, { from: string; to: string; similarity: number }>();
    for (const node of nodes) {
      const { data: matches } = await supabase.rpc("match_nodes", { query_embedding: node.embedding, match_count: 6 });
      for (const match of matches ?? []) {
        if (match.id === node.id || typeof match.similarity !== "number") continue;
        const key = [node.id, match.id].sort().join(":");
        if (!semanticPairMap.has(key)) semanticPairMap.set(key, { from: node.name, to: match.name, similarity: match.similarity });
      }
    }
    const raw = await suggestConnections(nodes, existing, [...semanticPairMap.values()]);
    const knownNames = new Set(nodes.map((node) => node.name));
    const existingKeys = new Set(existing.map((edge) => `${edge.from}\u0000${edge.to}\u0000${edge.relation}`));
    const suggestions = raw.suggestions.filter((item) => item.from !== item.to && knownNames.has(item.from) && knownNames.has(item.to) && !existingKeys.has(`${item.from}\u0000${item.to}\u0000${item.relation}`));
    const result = { ...raw, suggestions };
    await supabase.from("connection_jobs").update({ status: "completed", result, completed_at: new Date().toISOString() }).eq("id", job.id);
    return NextResponse.json({ jobId: job.id, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "関係候補の提案に失敗しました。";
    await supabase.from("connection_jobs").update({ status: "failed", result: { error: message }, completed_at: new Date().toISOString() }).eq("id", job.id);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
