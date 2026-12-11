import { embedKnowledge } from "@/lib/ai/gemini";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { data: nodes, error } = await supabase.from("nodes").select("id,name,description").eq("status", "approved").is("embedding", null).limit(40);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let updated = 0;
  try {
    for (const node of nodes ?? []) {
      const embedding = await embedKnowledge(`${node.name}\n${node.description ?? ""}`.slice(0, 6_000));
      const { error: updateError } = await supabase.from("nodes").update({ embedding: `[${embedding.join(",")}]` }).eq("id", node.id).eq("user_id", user.id);
      if (updateError) throw updateError;
      updated += 1;
    }
    return NextResponse.json({ updated });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Embeddingの保存に失敗しました。";
    return NextResponse.json({ error: message, updated }, { status: 422 });
  }
}
