import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

async function categorizeKnowledge(nodes: { name: string; description: string | null }[]) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini APIキーが設定されていません。");
  const source = nodes.map((node) => `- ${node.name}: ${node.description ?? "説明なし"}`).join("\n");
  const response = await new GoogleGenAI({ apiKey }).models.generateContent({
    model: "gemini-3.8-flash",
    contents: `以下の知識ノードを意味が近いもの同士で階層分類してください。各ノードは必ず一度だけ分類し、name は入力の名称と完全に同じ文字列を返してください。major は広いテーマ（大カテゴリ）、minor は major 内のより具体的なテーマ（中カテゴリ）です。分類できない場合は major と minor を「未分類」にしてください。\n\n${source}`,
    config: { responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { assignments: { type: "array", items: { type: "object", properties: { name: { type: "string" }, major: { type: "string" }, minor: { type: "string" } }, required: ["name", "major", "minor"] } } }, required: ["assignments"] } },
  });
  if (!response.text) throw new Error("Geminiから分類結果が返りませんでした。");
  const parsed = JSON.parse(response.text) as { assignments?: { name: string; major: string; minor: string }[] };
  return parsed.assignments ?? [];
}

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { data: nodes, error } = await supabase.from("nodes").select("id,name,description").eq("status", "approved");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!nodes?.length) return NextResponse.json({ error: "分類する概念がありません。" }, { status: 400 });
  try {
    const proposed = await categorizeKnowledge(nodes);
    const idByName = new Map(nodes.map((node) => [node.name, node.id]));
    const rows = proposed.flatMap((item) => {
      const nodeId = idByName.get(item.name);
      return nodeId && item.major.trim() && item.minor.trim() ? [{ node_id: nodeId, user_id: user.id, major_name: item.major.trim(), minor_name: item.minor.trim(), updated_at: new Date().toISOString() }] : [];
    });
    const assigned = new Set(rows.map((row) => row.node_id));
    for (const node of nodes) if (!assigned.has(node.id)) rows.push({ node_id: node.id, user_id: user.id, major_name: "未分類", minor_name: "未分類", updated_at: new Date().toISOString() });
    const { error: saveError } = await supabase.from("node_categories").upsert(rows, { onConflict: "node_id" });
    if (saveError) return NextResponse.json({ error: saveError.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "カテゴリ整理に失敗しました。";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
