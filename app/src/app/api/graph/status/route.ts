import { localSubmissionEnabled, LOCAL_OWNER } from "@/lib/submission/local-config";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGraphStatus } from "@/lib/graph/client";

export const runtime = "nodejs";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if (localSubmissionEnabled()) { try {return reply(await getGraphStatus(LOCAL_OWNER));} catch {return reply({error:"同期状態を確認できません。しばらくしてから再度確認してください。"},503);} }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return reply({ error: "ログインが必要です。" }, 401);
  if (process.env.GRAPH_EXPLORER_ENABLED !== "true") return reply({ error: "経路探索は現在無効です。" }, 503);
  try { return reply(await getGraphStatus(user.id)); }
  catch { return reply({ error: "同期状態を確認できません。しばらくしてから再度確認してください。" }, 503); }
}
