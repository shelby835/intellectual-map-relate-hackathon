import { localSubmissionEnabled, localExtract } from "@/lib/submission/local";
import { submissionEnabled } from "@/lib/submission/config";
import { isSubmissionSource } from "@/lib/submission/fixtures";
import { extractText } from "unpdf";
import { isSourceImagePath } from "@/lib/source-image";
import mammoth from "mammoth";
import { extractKnowledge } from "@/lib/ai/provider";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
async function extract(request: Request) {
  if (localSubmissionEnabled()) return localExtract(request);
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const { sourceId } = await request.json();
  const { data: source } = await supabase.from("sources").select("*").eq("id", sourceId).single();
  if (!source) return NextResponse.json({ error: "資料が見つかりません。" }, { status: 404 });
  const { data: job, error: jobError } = await supabase.from("extraction_jobs").insert({ user_id: user.id, source_id: source.id, status: "processing" }).select().single();
  if (jobError || !job) return NextResponse.json({ error: jobError?.message ?? "処理を開始できません。" }, { status: 500 });
  try {
    const { data: notes } = await supabase.from("notes").select("content").eq("source_id", source.id);
    let content = notes?.map((note) => note.content).join("\n\n") ?? "";
    if (source.storage_path && !isSourceImagePath(source.storage_path)) {
      const { data: file, error } = await supabase.storage.from("source-files").download(source.storage_path);
      if (error || !file) throw new Error("PDFを読み込めませんでした。");
      const bytes = await file.arrayBuffer();
      if (source.storage_path.toLowerCase().endsWith(".docx")) {
        const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
        content = `${content}\n\n${value}`;
      } else {
        const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
        content = `${content}\n\n${text}`;
      }
    }
    content = content.trim();
    if (submissionEnabled() && !isSubmissionSource(source.title, content)) throw new Error("提出用モードでは付属の架空資料だけを登録できます。");
    if (source.type === "paper") {
      const referenceHeading = content.search(/\n\s*(参考文献|References|Bibliography)\s*\n/i);
      if (referenceHeading >= 0) content = content.slice(0, referenceHeading);
    }
    content = content.slice(0, 150_000);
    if (!content) throw new Error("ファイルからテキストを抽出できませんでした。画像のみのPDFやパスワード付きファイルには対応していません。");
    const result = await extractKnowledge(content, source.type);
    await supabase.from("extraction_jobs").update({ status: "completed", result, completed_at: new Date().toISOString() }).eq("id", job.id);
    return NextResponse.json({ jobId: job.id, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI抽出に失敗しました。";
    await supabase.from("extraction_jobs").update({ status: "failed", result: { error: message }, completed_at: new Date().toISOString() }).eq("id", job.id);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

let demoBusy = false, demoDay = "", demoCalls = 0;
export async function POST(request: Request) {
  if (!submissionEnabled()) return extract(request);
  const day = new Date().toISOString().slice(0, 10);
  if (day !== demoDay) { demoDay = day; demoCalls = 0; }
  if (demoBusy || demoCalls >= 10) return NextResponse.json({ error: "提出用AI抽出は処理中、または試行上限に達しています。" }, { status: 429 });
  demoBusy = true; demoCalls++;
  try { return await extract(request); } finally { demoBusy = false; }
}
