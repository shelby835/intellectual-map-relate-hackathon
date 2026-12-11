"use client";
import { useLanguage } from "@/lib/i18n/provider";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const { t } = useLanguage();
  return <main className="auth"><section className="panel">
    <h1>{t("エラーが発生しました")}</h1>
    <p>{t("処理を完了できませんでした。もう一度お試しください。")}</p>
    <button type="button" onClick={retry}>{t("再試行")}</button>
    <p><a href="/dashboard">{t("ホームに戻る")}</a></p>
  </section></main>;
}
