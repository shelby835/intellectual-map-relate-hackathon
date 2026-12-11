import { localSubmissionEnabled, localSourcePost } from "@/lib/submission/local";
import { submissionEnabled } from "@/lib/submission/config";
import { isSubmissionSource } from "@/lib/submission/fixtures";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { imageMime, isSourceImagePath, MAX_IMAGE_BYTES } from "@/lib/source-image";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
export async function POST(request: Request) {
  if (localSubmissionEnabled()) return localSourcePost(request);
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const form = await request.formData(); const title = String(form.get("title") || "").trim(); const url = String(form.get("url") || "").trim(); const content = String(form.get("content") || "").trim(); const file = form.get("file");
  if (submissionEnabled() && (!isSubmissionSource(title, content) || url || (file instanceof File && file.size))) return NextResponse.json({ error: "提出用モードでは付属の架空資料だけを登録できます。" }, { status: 400 });
  const fileName = file instanceof File ? file.name.toLowerCase() : "";
  const isImage = file instanceof File && isSourceImagePath(fileName);
  const imageType = isImage && file.size <= MAX_IMAGE_BYTES ? await imageMime(file) : null;
  if (isImage && (!imageType || !content)) {
    return NextResponse.json({ error: "4 MB以下のJPEG・PNGと、確認済みの本文を入力してください。" }, { status: 400 });
  }
  const isPdf = file instanceof File && (file.type === "application/pdf" || fileName.endsWith(".pdf"));
  const isDocx = file instanceof File && (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || fileName.endsWith(".docx"));
  if (!title) return NextResponse.json({ error: "タイトルを入力してください。" }, { status: 400 });
  if (!content && !url && !(file instanceof File && file.size)) return NextResponse.json({ error: "URL、メモ、またはPDFを入力してください。" }, { status: 400 });
  if (file instanceof File && file.size) {
    if (!isPdf && !isDocx && !isImage) return NextResponse.json({ error: "PDF・Word・JPEG・PNGに対応しています。" }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "ファイルは10 MB以下にしてください。" }, { status: 400 });
  }
  const type = isImage ? "note" : file instanceof File && file.size ? "paper" : url ? "article" : "note";
  const { data: source, error } = await supabase.from("sources").insert({ user_id: user.id, title, url: url || null, type }).select().single();
  if (error || !source) return NextResponse.json({ error: error?.message ?? "資料を保存できませんでした。" }, { status: 500 });
  if (content) {
    const { error: noteError } = await supabase.from("notes").insert({ user_id: user.id, source_id: source.id, content });
    if (noteError) {
      await supabase.from("sources").delete().eq("id", source.id);
      return NextResponse.json({ error: noteError.message }, { status: 500 });
    }
  }
  if (file instanceof File && file.size) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_"); const storagePath = `${user.id}/${source.id}/${safeName}`;
    const contentType = imageType ?? (isPdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const { error: uploadError } = await supabase.storage.from("source-files").upload(storagePath, file, { contentType, upsert: false });
    if (uploadError) {
      await supabase.from("sources").delete().eq("id", source.id);
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }
    const { error: pathError } = await supabase.from("sources").update({ storage_path: storagePath }).eq("id", source.id);
    if (pathError) {
      await supabase.storage.from("source-files").remove([storagePath]);
      await supabase.from("sources").delete().eq("id", source.id);
      return NextResponse.json({ error: pathError.message }, { status: 500 });
    }
  }
  return NextResponse.json({ source });
}
