"use client";
import { useLanguage } from "@/lib/i18n/provider";

import { useEffect, useState, type FormEvent } from "react";
import { graphResponseSchema, graphSyncSchema, type GraphResponse } from "@/lib/graph/contracts";
import { syncStatusText } from "@/lib/graph/sync-status";
import styles from "./graph-explorer.module.css";

type Concept = { id: string; name: string; description: string | null };
export default function GraphExplorer({ concepts, onOpenConcept, onShowPath, onClearPath }: { concepts: Concept[]; onOpenConcept: (id: string) => void; onShowPath: (result: GraphResponse) => void; onClearPath: () => void }) {
  const { t, errorText, locale, dateLocale } = useLanguage();
  const [startId, setStartId] = useState(concepts[0]?.id ?? "");
  const [endId, setEndId] = useState(concepts[1]?.id ?? "");
  const [direction, setDirection] = useState("out");
  const [maxHops, setMaxHops] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<GraphResponse | null>(null);
  const [liveSync, setLiveSync] = useState<GraphResponse["sync"]>();
  const [syncUnavailable, setSyncUnavailable] = useState(false);
  const [snapshotMode, setSnapshotMode] = useState(false);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    async function poll() {
      controller = new AbortController();
      const deadline = setTimeout(() => controller?.abort(), 5000);
      try {
        const response = await fetch("/api/graph/status", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("unavailable");
        const data = await response.json();
        const parsed = graphSyncSchema.safeParse(data);
        if (!parsed.success && !(data.mode === "c1" && data.status === "snapshot")) throw new Error("invalid_status");
        if (!stopped) { setLiveSync(parsed.success ? parsed.data : undefined); setSnapshotMode(!parsed.success); setSyncUnavailable(false); }
      } catch { if (!stopped) setSyncUnavailable(true); }
      finally { clearTimeout(deadline); if (!stopped) timer = setTimeout(poll, 3000); }
    }
    void poll();
    return () => { stopped = true; clearTimeout(timer); controller?.abort(); };
  }, []);
  function resetResult() { setResult(null); setError(""); onClearPath(); }
  async function search(event: FormEvent) {
    event.preventDefault(); setBusy(true); resetResult();
    try {
      const response = await fetch("/api/graph/explore", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ operation: "path", startId, endId, direction, maxHops }) });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "探索できませんでした。");
      const validated = graphResponseSchema.safeParse(data);
      if (!validated.success) throw new Error("探索結果を読み取れませんでした。");
      setResult(validated.data);
    } catch (cause) { setError(cause instanceof Error && cause.name !== "TimeoutError" ? cause.message : "応答がありません。再度お試しください。"); }
    finally { setBusy(false); }
  }
  return <section className={`card ${styles.explorer}`} aria-labelledby="graph-explorer-title">
    <h2 id="graph-explorer-title">{t("概念をつなぐ経路")}</h2>
    <p>{t("2つの概念の間にある関係と、中間の概念をたどります。")}</p>
    <div role="status" aria-live="polite" className={styles.caption}>
      {syncUnavailable ? t("自動同期の状態を確認できません。探索結果の鮮度に注意してください。") : snapshotMode ? t("手動更新モードです。承認後は探索用データの更新が必要です。") : liveSync ? `${t("自動同期：")}${liveSync.status === "current" ? t("最終確認時点まで反映済み") : liveSync.status === "paused" || liveSync.status === "unavailable" ? t("停止中") : t("反映待ち")}` : t("同期状態を確認しています。")}
      {!syncUnavailable && liveSync?.lastSyncedAt && <span> ({t("最終確認：")}{new Date(liveSync.lastSyncedAt).toLocaleString(dateLocale)})</span>}
    </div>
    {concepts.length < 2 ? <p>{t("承認済みの概念を2件以上登録すると探索できます。")}</p> : <form onSubmit={search} className={styles.form}>
      <label><span id="graph-start-label">{t("始点")}</span><select aria-labelledby="graph-start-label" value={startId} disabled={busy} required onChange={(event) => { setStartId(event.target.value); resetResult(); }}>{concepts.map((node) => <option value={node.id} key={node.id}>{node.name}</option>)}</select></label>
      <label><span id="graph-end-label">{t("終点")}</span><select aria-labelledby="graph-end-label" value={endId} disabled={busy} required onChange={(event) => { setEndId(event.target.value); resetResult(); }}>{concepts.map((node) => <option value={node.id} key={node.id}>{node.name}</option>)}</select></label>
      <label><span id="graph-direction-label">{t("たどる向き")}</span><select aria-labelledby="graph-direction-label" value={direction} disabled={busy} onChange={(event) => { setDirection(event.target.value); resetResult(); }}><option value="out">{t("始点から出る関係")}</option><option value="in">{t("始点に入る関係")}</option><option value="both">{t("両方向")}</option></select></label>
      <label><span id="graph-hops-label">{t("最大ホップ数")}</span><select aria-labelledby="graph-hops-label" value={maxHops} disabled={busy} onChange={(event) => { setMaxHops(Number(event.target.value)); resetResult(); }}>{[1, 2, 3, 4, 5].map((count) => <option value={count} key={count}>{count}</option>)}</select></label>
      <button disabled={busy || !startId || !endId}>{busy ? t("探索中…") : t("経路を探す")}</button>
    </form>}
    {error && <p role="alert" className={styles.error}>{errorText(error)}</p>}
    <div role="status" aria-live="polite" aria-atomic="true">{busy ? t("経路を探索しています。") : result?.status === "found" ? (locale === "en" ? `Found a ${result.distance}-hop path.` : `${result.distance}ホップの経路が見つかりました。`) : result?.status === "truncated" ? t("探索上限に達しました。最短経路は確定できていません。") : result ? (locale === "en" ? `No path found within ${result.maxHops} hops.` : `${result.maxHops}ホップ以内の経路は見つかりませんでした。`) : ""}</div>
    {result && <>
      <p className={styles.caption}>{t("探索データ：")}{new Date(result.asOf).toLocaleString(dateLocale)}{t("時点。")}{t(syncStatusText(result.sync))}</p>
      {result.sync?.lastSyncedAt && <p className={styles.caption}>{t("最終同期確認：")}{new Date(result.sync.lastSyncedAt).toLocaleString(dateLocale)}</p>}
      {result.path.length > 0 && <ol className={styles.path}>{result.nodes.map((node, index) => {
        const edge = result.edges[index];
        const next = result.nodes[index + 1];
        const forward = edge?.from_node_id === node.id;
        return <li key={node.id}>
          <button className="secondary" type="button" onClick={() => onOpenConcept(node.id)}>{node.name}</button>
          <small>{index === 0 ? t("始点") : index === result.nodes.length - 1 ? t("終点") : t("中間概念")}{node.major_name ? ` · ${node.major_name}` : ""}</small>
          {edge && next && <div className={styles.relation}>
            <p>{forward ? `${node.name} → ${next.name}` : `${next.name} → ${node.name}`}：{edge.relation_type}</p>
            <p>{edge.evidence || t("この関係の根拠は登録されていません。")}</p>
          </div>}
        </li>;
      })}</ol>}
      {result.path.length > 0 && <button className="secondary" type="button" onClick={() => onShowPath(result)}>{t("マップで経路を強調")}</button>}
      <button className="secondary" type="button" onClick={resetResult}>{t("結果を閉じる")}</button>
    </>}
  </section>;
}
