import { localSubmissionEnabled, localCall, LOCAL_OWNER, type LocalDashboard } from "@/lib/submission/local";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { graphRequestSchema } from "@/lib/graph/contracts";
import { exploreGraph, GraphServiceError } from "@/lib/graph/client";

export const runtime = "nodejs";
const messages: Record<string, string> = {
  snapshot_stale: "探索データに現在の概念・関係が含まれていません。更新後に再度お試しください。",
  timeout: "探索に時間がかかっています。ホップ数を減らしてお試しください。",
  unavailable: "現在、経路探索を利用できません。資料の登録・保存は引き続き利用できます。",
};
const reply = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const supabase = localSubmissionEnabled() ? null : await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : {id:LOCAL_OWNER};
  if (!user) return reply("ログインが必要です。", 401);
  if (process.env.GRAPH_EXPLORER_ENABLED !== "true") return reply("経路探索は現在無効です。", 503);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply("JSON形式で送信してください。", 415);
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply("探索条件を指定してください。", 400);
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 8192) { await reader.cancel(); return reply("探索条件が大きすぎます。", 413); }
      chunks.push(value);
    }
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply("探索条件を読み取れません。", 400); }
    const parsed = graphRequestSchema.safeParse(body);
    if (!parsed.success) return reply("概念と1〜5ホップの探索条件を確認してください。", 400);
    const result = await exploreGraph(user.id, parsed.data);
    // Re-authorize against the source of truth. A stale snapshot cannot restore
    // deleted/rejected nodes or edges. Never use a service-role client here.
    const nodeIds = result.nodes.map((node) => node.id);
    const edgeIds = result.edges.map((edge) => edge.id);
    const local = localSubmissionEnabled() ? await localCall<LocalDashboard>("dashboard") : null;
    const [nodes, edges] = local ? [{data:local.initialNodes.filter(n=>nodeIds.includes(n.id)),error:null},{data:local.initialEdges.filter(e=>edgeIds.includes(e.id)),error:null}] : await Promise.all([
      supabase!.from("nodes").select("id,name,description").eq("user_id", user.id).eq("status", "approved").in("id", nodeIds),
      edgeIds.length ? supabase!.from("edges").select("id,from_node_id,to_node_id,relation_type,evidence").eq("user_id", user.id).eq("status", "approved").in("id", edgeIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (nodes.error || edges.error) return reply(messages.unavailable, 503);
    if (nodes.data?.length !== nodeIds.length || edges.data?.length !== edgeIds.length) return reply(messages.snapshot_stale, 409);
    const currentNodes = new Map((nodes.data ?? []).map((node) => [node.id, node]));
    const currentEdges = new Map((edges.data ?? []).map((edge) => [edge.id, edge]));
    if (result.edges.some((edge) => {
      const current = currentEdges.get(edge.id);
      return !current || current.from_node_id !== edge.from_node_id || current.to_node_id !== edge.to_node_id || current.relation_type !== edge.relation_type;
    })) return reply(messages.snapshot_stale, 409);
    return NextResponse.json({ ...result,
      nodes: result.nodes.map((node) => ({ ...node, ...currentNodes.get(node.id) })),
      edges: result.edges.map((edge) => ({ ...edge, ...currentEdges.get(edge.id) })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof GraphServiceError) return reply(messages[error.code] ?? messages.unavailable, error.status);
    return reply(messages.unavailable, 503);
  }
}
