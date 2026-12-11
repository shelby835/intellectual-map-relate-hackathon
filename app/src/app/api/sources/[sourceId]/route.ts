import { localSubmissionEnabled, localCall } from "@/lib/submission/local";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { isSourceImagePath } from "@/lib/source-image";

export async function GET(_: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  if (localSubmissionEnabled()) { try {return NextResponse.json(await localCall("source",{id:(await params).sourceId}));} catch {return NextResponse.json({error:"資料が見つかりません。"},{status:404});} }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { sourceId } = await params;
  const { data: row, error } = await supabase.from("sources").select("id,title,type,url,created_at,storage_path").eq("id", sourceId).eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!row) return NextResponse.json({ error: "資料が見つかりません。" }, { status: 404 });
  const { storage_path: path, ...source } = row;
  const image = path && isSourceImagePath(path)
    ? await supabase.storage.from("source-files").createSignedUrl(path, 300)
    : null;
  const [{ data: notes }, { data: nodeLinks }, { data: edgeLinks }, { data: jobs }, { data: allNodes }] = await Promise.all([
    supabase.from("notes").select("content").eq("source_id", source.id).order("created_at"),
    supabase.from("source_nodes").select("node_id,nodes(id,name,description)").eq("source_id", source.id),
    supabase.from("source_edges").select("edge_id,edges(id,from_node_id,to_node_id,relation_type,evidence)").eq("source_id", source.id),
    supabase.from("extraction_jobs").select("result").eq("source_id", source.id).eq("status", "approved").order("completed_at", { ascending: false }).limit(1),
    supabase.from("nodes").select("id,name"),
  ]);
  const names = new Map((allNodes ?? []).map((node) => [node.id, node.name]));
  const edges = (edgeLinks ?? []).flatMap((link) => {
    const linkedEdge = link.edges as { id: string; from_node_id: string; to_node_id: string; relation_type: string; evidence: string | null } | { id: string; from_node_id: string; to_node_id: string; relation_type: string; evidence: string | null }[] | null;
    const edge = Array.isArray(linkedEdge) ? linkedEdge[0] : linkedEdge;
    return edge ? [{ ...edge, from_name: names.get(edge.from_node_id) ?? "不明な概念", to_name: names.get(edge.to_node_id) ?? "不明な概念" }] : [];
  });
  return NextResponse.json({ source, imageUrl: image?.data?.signedUrl ?? null, notes: notes ?? [], nodes: nodeLinks?.map((link) => link.nodes).filter(Boolean) ?? [], edges, fallback: jobs?.[0]?.result ?? null });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { sourceId } = await params;
  const { title } = await request.json() as { title?: string };
  const nextTitle = title?.trim();
  if (!nextTitle) return NextResponse.json({ error: "資料名を入力してください。" }, { status: 400 });
  const { data: source, error } = await supabase.from("sources").update({ title: nextTitle, updated_at: new Date().toISOString() }).eq("id", sourceId).eq("user_id", user.id).select("id,title,type,created_at").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!source) return NextResponse.json({ error: "資料が見つかりません。" }, { status: 404 });
  return NextResponse.json({ source });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });

  const { sourceId } = await params;
  const { data: source, error: sourceError } = await supabase
    .from("sources")
    .select("id, storage_path")
    .eq("id", sourceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (sourceError) return NextResponse.json({ error: sourceError.message }, { status: 500 });
  if (!source) return NextResponse.json({ error: "資料が見つかりません。" }, { status: 404 });

  if (source.storage_path) {
    const { error: storageError } = await supabase.storage.from("source-files").remove([source.storage_path]);
    if (storageError) return NextResponse.json({ error: `ファイルを削除できませんでした: ${storageError.message}` }, { status: 500 });
  }

  const { error: deleteError } = await supabase.from("sources").delete().eq("id", source.id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
