"use client";
import { useLanguage } from "@/lib/i18n/provider";

import { useEffect, useRef, useState } from "react";
import { MAX_IMAGE_BYTES } from "@/lib/source-image";

export default function SourceFileInput({ disabled, onRead }: { disabled: boolean; onRead: (text: string) => void }) {
  const { t, errorText } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    const form = input.current?.form;
    const clear = () => { setPreview(""); setMessage(""); };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  function attachPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !input.current) return;

    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : null;
    if (!extension || !file.size || file.size > MAX_IMAGE_BYTES) {
      setMessage("4 MB以下のJPEG・PNGを選んでください。HEIC形式の写真はJPEGに変換すると添付できます。");
      return;
    }

    try {
      const photo = new File([file], `photo.${extension}`, { type: file.type, lastModified: file.lastModified });
      const transfer = new DataTransfer();
      transfer.items.add(photo);
      input.current.files = transfer.files;
      setPreview(URL.createObjectURL(photo));
      setMessage("写真を添付しました。文字の読み取り、またはメモ欄への手入力に進めます。");
    } catch {
      setMessage("このブラウザでは撮影した写真を直接添付できません。添付ファイル欄から写真を選んでください。");
    }
  }

  async function read() {
    const file = input.current?.files?.[0];
    if (!file || reading) return;
    const form = new FormData();
    form.set("file", file);
    setReading(true);
    setMessage("");
    try {
      const response = await fetch("/api/ocr", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (input.current?.files?.[0] !== file) return;
      onRead(result.text);
      setMessage("メモ欄に転記しました。画像と見比べて修正し、資料を保存してください。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "読み取りに失敗しました。");
    } finally {
      setReading(false);
    }
  }

  return <>
    <label>{t("添付ファイル（PDF・Wordは10 MB、JPEG・PNGは4 MBまで）")}
      <input ref={input} name="file" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        setMessage("");
        setPreview(file && /\.(jpe?g|png)$/i.test(file.name) ? URL.createObjectURL(file) : "");
      }} />
    </label>
    <input ref={camera} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={attachPhoto} />
    <button type="button" className="secondary" disabled={reading || disabled} onClick={() => camera.current?.click()}>
      {t("カメラで撮影")}
    </button>
    {preview && <>
      <img src={preview} alt={t("読み取る画像")} style={{ maxWidth: "100%", maxHeight: 360, objectFit: "contain" }} />
      <button type="button" className="secondary" onClick={read} disabled={reading || disabled}>{reading ? t("読み取り中…") : t("画像から文字を読み取る")}</button>
      <small>{t("読み取った文字はメモ欄に入ります。メモ欄で修正や手入力ができます。")}</small>
    </>}
    {message && <p role="status">{errorText(message)}</p>}
  </>;
}
