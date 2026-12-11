"use client";
import { useLanguage } from "@/lib/i18n/provider";

export default function NotFound() {
  const { t } = useLanguage();
  return <main className="auth"><section className="panel">
    <h1>{t("ページが見つかりません")}</h1>
    <p>{t("指定されたページは存在しないか、移動した可能性があります。")}</p>
    <a href="/dashboard">{t("ホームに戻る")}</a>
  </section></main>;
}
