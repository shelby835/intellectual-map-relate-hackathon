"use client";
import { useLanguage } from "@/lib/i18n/provider";

import { useEffect, useState } from "react";

type Item = { id: string; title: string; question: string; reason: string; status: "open" | "done" | "dismissed"; created_at: string };
type Profile = { sourceCount: number; nodeCount: number; edgeCount: number; categories: { name: string; count: number }[] };

export default function LearningReview({ mode }: { mode: "archive" | "profile" }) {
  const { t, errorText } = useLanguage();
  const [profile, setProfile] = useState<Profile | null>(null); const [items, setItems] = useState<Item[]>([]); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/learning", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json();
      if (!controller.signal.aborted) { setProfile(data.profile); setItems(data.items); }
    }).catch(() => { if (!controller.signal.aborted) setNotice("処理に失敗しました。もう一度お試しください。"); });
    return () => controller.abort();
  }, []);
  async function generate() {
    setBusy(true); setNotice("");
    try {
      const res = await fetch("/api/learning", { method: "POST" }); const data = await res.json();
      if (!res.ok) { setNotice(data.error); return; }
      setItems(current => [...data.items, ...current]); setNotice("学習項目を追加しました。");
    } catch { setNotice("処理に失敗しました。もう一度お試しください。"); }
    finally { setBusy(false); }
  }
  async function update(id: string, status: Item["status"]) {
    setBusy(true);
    try {
      const res = await fetch("/api/learning", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) }); const data = await res.json();
      if (!res.ok) { setNotice(data.error); return; }
      setItems(current => current.map(item => item.id === id ? { ...item, status } : item));
    } catch { setNotice("処理に失敗しました。もう一度お試しください。"); }
    finally { setBusy(false); }
  }
  const openItems = items.filter((item) => item.status === "open"); const completedItems = items.filter((item) => item.status === "done"); const dismissedItems = items.filter((item) => item.status === "dismissed");
  return <section className={`card learning-review learning-review--${mode}`}>{mode === "profile" ? <><h2>{t("知的プロフィール")}</h2>{profile && <><div className="profile-stats"><span>{t("資料")} <strong>{profile.sourceCount}</strong></span><span>{t("概念")} <strong>{profile.nodeCount}</strong></span><span>{t("関係")} <strong>{profile.edgeCount}</strong></span></div>{profile.categories.length > 0 && <p className="profile-categories">{t("主なテーマ:")} {[...profile.categories].sort((a, b) => b.count - a.count).slice(0, 4).map((item) => `${item.name} (${item.count})`).join("・")}</p>}</>}<p>{t("蓄積した資料・概念・関係から、現在の知的な関心領域を振り返ります。")}</p></> : <><h2>{t("学習リスト")}</h2><p>{t("知識の不足・未接続・偏りを手掛かりに、次に深める問いを提案します。")}</p><button disabled={busy} onClick={generate}>{busy ? t("提案中…") : t("次に調べることを提案")}</button>{openItems.length > 0 && <><h3>{t("次に調べること")}</h3><ul>{openItems.map((item) => <li key={item.id}><strong>{item.title}</strong><p>{item.question}</p><small>{item.reason}</small><div className="actions"><button className="secondary" disabled={busy} onClick={() => update(item.id, "done")}>{t("完了")}</button><button className="secondary" disabled={busy} onClick={() => update(item.id, "dismissed")}>{t("不要")}</button></div></li>)}</ul></>}{completedItems.length > 0 && <><h3>{t("完了した学習項目")}</h3><ul className="learning-history">{completedItems.map((item) => <li key={item.id}><strong>{item.title}</strong><p>{item.question}</p><small>{item.reason}</small><button className="secondary" disabled={busy} onClick={() => update(item.id, "open")}>{t("未完了に戻す")}</button></li>)}</ul></>}{dismissedItems.length > 0 && <details className="learning-history"><summary>{t("不要にした項目（")}{dismissedItems.length}{t("件）")}</summary><ul>{dismissedItems.map((item) => <li key={item.id}><strong>{item.title}</strong><button className="secondary" disabled={busy} onClick={() => update(item.id, "open")}>{t("リストに戻す")}</button></li>)}</ul></details>}</>}<p className="notice" role="status">{errorText(notice)}</p></section>;
}
