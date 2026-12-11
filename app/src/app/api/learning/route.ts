import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const [{ count: sourceCount }, { count: nodeCount }, { count: edgeCount }, { data: categories }, { data: items }] = await Promise.all([
    supabase.from("sources").select("id", { count: "exact", head: true }), supabase.from("nodes").select("id", { count: "exact", head: true }).eq("status", "approved"), supabase.from("edges").select("id", { count: "exact", head: true }).eq("status", "approved"), supabase.from("node_categories").select("major_name"), supabase.from("learning_items").select("id,title,question,reason,status,created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const categoryCounts = new Map<string, number>(); for (const category of categories ?? []) categoryCounts.set(category.major_name, (categoryCounts.get(category.major_name) ?? 0) + 1);
  return NextResponse.json({ profile: { sourceCount: sourceCount ?? 0, nodeCount: nodeCount ?? 0, edgeCount: edgeCount ?? 0, categories: [...categoryCounts.entries()].map(([name, count]) => ({ name, count })) }, items: items ?? [] });
}

export async function POST() {
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const [{ data: nodes }, { data: edges }, { data: categories }] = await Promise.all([
    supabase.from("nodes").select("id,name,description").eq("status", "approved").limit(80), supabase.from("edges").select("from_node_id,to_node_id,relation_type").eq("status", "approved").limit(120), supabase.from("node_categories").select("node_id,major_name,minor_name"),
  ]);
  if (!nodes?.length) return NextResponse.json({ error: "学習提案には承認済みの概念が必要です。" }, { status: 422 });
  try {
    const nodeText = nodes.map((node) => `- ${node.id}: ${node.name} — ${node.description ?? "説明なし"}`).join("\n");
    const categoryText = (categories ?? []).map((category) => `- ${category.node_id}: ${category.major_name} / ${category.minor_name}`).join("\n");
    const edgeText = (edges ?? []).map((edge) => `- ${edge.from_node_id} → ${edge.to_node_id}: ${edge.relation_type}`).join("\n");
    const apiKey = process.env.GEMINI_API_KEY; if (!apiKey) throw new Error("Gemini APIキーが設定されていません。");
    const response = await new GoogleGenAI({ apiKey }).models.generateContent({ model: "gemini-3.8-flash", contents: `ユーザーの知識マップから、次に調べると理解が深まる学習項目を最大5件提案してください。根拠のない断定はせず、既存概念の不足・未接続・偏りを手掛かりにしてください。relatedNodeIdsには下記のノードIDだけを使ってください。\n\nノード:\n${nodeText}\n\nカテゴリ:\n${categoryText}\n\n関係:\n${edgeText}`, config: { responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { items: { type: "array", items: { type: "object", properties: { title: { type: "string" }, question: { type: "string" }, reason: { type: "string" }, relatedNodeIds: { type: "array", items: { type: "string" } } }, required: ["title", "question", "reason", "relatedNodeIds"] } } }, required: ["items"] } } });
    const parsed = JSON.parse(response.text ?? "{}") as { items?: { title: string; question: string; reason: string; relatedNodeIds: string[] }[] };
    const validIds = new Set(nodes.map((node) => node.id)); const rows = (parsed.items ?? []).slice(0, 5).map((item) => ({ user_id: user.id, title: item.title.slice(0, 160), question: item.question.slice(0, 500), reason: item.reason.slice(0, 1000), related_node_ids: item.relatedNodeIds.filter((id) => validIds.has(id)) }));
    if (!rows.length) return NextResponse.json({ error: "学習項目を生成できませんでした。" }, { status: 422 });
    const { data, error } = await supabase.from("learning_items").insert(rows).select("id,title,question,reason,status,created_at");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data });
  } catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "学習項目の生成に失敗しました。" }, { status: 422 }); }
}

export async function PATCH(request: Request) {
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { id, status } = await request.json() as { id?: string; status?: "open" | "done" | "dismissed" };
  if (!id || !status) return NextResponse.json({ error: "更新内容が不正です。" }, { status: 400 });
  const { error } = await supabase.from("learning_items").update({ status }).eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
