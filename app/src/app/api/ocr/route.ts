import { NextResponse } from "next/server";
import { readImageText } from "@/lib/ai/gemini";
import { imageMime, MAX_IMAGE_BYTES } from "@/lib/source-image";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "4 MB以下のJPEG・PNGを1枚選択してください。" }, { status: 400 });
  }
  const mime = await imageMime(file);
  if (!mime) return NextResponse.json({ error: "JPEG・PNGに対応しています。" }, { status: 415 });
  try {
    const text = await readImageText(Buffer.from(await file.arrayBuffer()).toString("base64"), mime);
    if (!text) return NextResponse.json({ error: "文字を読み取れませんでした。再試行するか、本文を入力してください。" }, { status: 422 });
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "読み取りに失敗しました。再試行するか、本文を入力してください。" }, { status: 502 });
  }
}
