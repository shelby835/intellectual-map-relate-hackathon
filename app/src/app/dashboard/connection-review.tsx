"use client";
import { useLanguage } from "@/lib/i18n/provider";

import { useState } from "react";

type Suggestion = { from: string; to: string; relation: string; reason: string; excluded?: boolean };
type ConnectionResult = { summary: string; suggestions: Suggestion[] };

export default function ConnectionReview({ onPreview }: { onPreview?: (suggestions: Suggestion[]) => void }) {
  const { t, errorText } = useLanguage();
  const [result, setResult] = useState<ConnectionResult | null>(null); const [jobId, setJobId] = useState(""); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState("");
  async function suggest() { setBusy(true); setNotice(""); const res = await fetch("/api/connections", { method: "POST" }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setJobId(data.jobId); setResult(data.result); }
  async function approve() { if (!result) return; setBusy(true); setNotice(""); const activeResult = { ...result, suggestions: result.suggestions.filter((item) => !item.excluded) }; const res = await fetch("/api/connections/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, result: activeResult }) }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); location.reload(); }
  function toggleExcluded(index: number) { setResult((current) => current ? { ...current, suggestions: current.suggestions.map((item, i) => i === index ? { ...item, excluded: !item.excluded } : item) } : current); }
  const activeCount = result?.suggestions.filter((item) => !item.excluded).length ?? 0;
  return <section className="card connection-review"><h2>{t("関係の発見")}</h2><p>{t("承認済みの概念から、未登録の関係候補をAIが提案します。候補は採用するまでマップに追加されません。")}</p><p className="notice" role="status">{errorText(notice)}</p>{!result && <button disabled={busy} onClick={suggest}>{busy ? t("提案中…") : t("AIに関係候補を提案させる")}</button>}{result && <><p>{result.summary}</p>{result.suggestions.length ? <ul>{result.suggestions.map((item, index) => <li className={item.excluded ? "is-excluded" : ""} key={`${item.from}-${item.to}-${index}`}><strong>{item.from} → {item.to}</strong><small>{item.relation}</small><p>{item.reason}</p><button className="secondary" disabled={busy} onClick={() => toggleExcluded(index)}>{item.excluded ? t("候補に戻す") : t("候補から除く")}</button></li>)}</ul> : <p>{t("新しい関係候補は見つかりませんでした。")}</p>}<div className="actions"><button className="secondary" disabled={activeCount === 0} onClick={() => onPreview?.(result.suggestions.filter((item) => !item.excluded))}>{t("候補をマップで薄く表示")}</button><button disabled={busy || activeCount === 0} onClick={approve}>{busy ? t("保存中…") : t("残した候補を採用")}</button><button className="secondary" disabled={busy} onClick={() => { setResult(null); setNotice("関係候補をすべて却下しました。"); }}>{t("すべて却下")}</button></div></>}</section>;
}
