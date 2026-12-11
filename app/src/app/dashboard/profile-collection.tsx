"use client";
import { useLanguage } from "@/lib/i18n/provider";

import { useState } from "react";
import styles from "./profile-collection.module.css";

type Concept = { id: string; name: string; description: string | null };
type Source = { id: string; title: string };
type Edition = { title: string; ids: string[]; defaultTitle?: boolean };
type Notice = string | { key: string; name: string };
const emptyEdition: Edition = { title: "知の輪郭", ids: [], defaultTitle: true };
const motifs = [
  { shape: styles.disc, reason: "同心円で、一つの概念から考えが広がる様子を表しています。" },
  { shape: styles.lens, reason: "レンズで、一つの概念を通じて物事を見る視点を表しています。" },
  { shape: styles.weave, reason: "織り目で、異なる考えが交わる様子を表しています。" },
];

function motif(id: string) {
  let index = 0;
  for (const character of id) index = (index + character.charCodeAt(0)) % motifs.length;
  return motifs[index];
}

function readEdition(key: string): Edition {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof saved?.title === "string" && Array.isArray(saved.ids)) {
      return { title: saved.title, defaultTitle: saved.defaultTitle === true, ids: [...new Set<string>(saved.ids.filter((id: unknown) => typeof id === "string"))] };
    }
  } catch {
    // Storage can be unavailable in restricted browsing contexts.
  }
  return emptyEdition;
}

export default function ProfileCollection({ userId, concepts, sources, links }: {
  userId: string;
  concepts: Concept[];
  sources: Source[];
  links: { node_id: string; source_id: string }[];
}) {
  const { t, errorText, format } = useLanguage();
  const storageKey = `intellectual-map:lookbook:${userId}`;
  const [edition, setEdition] = useState(() => readEdition(storageKey));
  const [view, setView] = useState<"lookbook" | "cabinet">("lookbook");
  const [selectedId, setSelectedId] = useState("");
  const [notice, setNotice] = useState<Notice>("");
  const editionTitle = edition.defaultTitle ? t("知の輪郭") : edition.title;
  const conceptsById = new Map(concepts.map(concept => [concept.id, concept]));
  const published = edition.ids.flatMap(id => {
    const concept = conceptsById.get(id);
    return concept ? [concept] : [];
  });
  const selected = conceptsById.get(selectedId) ?? concepts[0];
  const linkedIds = new Set(links.filter(link => link.node_id === selected?.id).map(link => link.source_id));
  const linkedSources = sources.filter(source => linkedIds.has(source.id));

  function update(next: Edition, message: Notice = "") {
    setEdition(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setNotice(message);
    } catch {
      setNotice("このブラウザに変更を保存できませんでした。");
    }
  }

  function toggle(concept: Concept) {
    const included = edition.ids.includes(concept.id);
    const ids = included ? edition.ids.filter(id => id !== concept.id) : [...edition.ids, concept.id];
    update({ ...edition, ids }, { key: included ? "{name}を誌面から外しました。" : "{name}を誌面に追加しました。", name: concept.name });
  }

  function move(index: number, offset: number) {
    const ids = published.map(concept => concept.id);
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= ids.length) return;
    [ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]];
    update({ ...edition, ids });
  }

  return <section className={styles.collection} aria-label={t("知的プロフィールのコレクション")}>
    <nav className={styles.switcher} aria-label={t("プロフィールの表示")}>
      <button type="button" aria-pressed={view === "lookbook"} onClick={() => setView("lookbook")}>{t("知のルックブック")}</button>
      <button type="button" aria-pressed={view === "cabinet"} onClick={() => setView("cabinet")}>{t("アイデア標本棚")}</button>
    </nav>
    {view === "lookbook" ? <>
      <div className={styles.spread}>
        <div className={styles.cover}>
          <h2>{editionTitle.trim() || t("無題")}</h2>
          <div className={styles.motifs} aria-hidden="true">{published.slice(0, 3).map(concept => <span key={concept.id} className={motif(concept.id).shape} />)}</div>
        </div>
        {published.length ? <ol>{published.map(concept => <li key={concept.id}><strong>{concept.name}</strong>{concept.description && <p>{concept.description}</p>}</li>)}</ol> :
          <p className={styles.empty}>{t("掲載する概念を選ぶと、誌面ができあがります。")}</p>}
      </div>
      <div className={styles.editor}>
        <label>{t("作品タイトル")} <input maxLength={48} value={editionTitle} onChange={event => update({ ...edition, title: event.target.value, defaultTitle: false })} /></label>
        {concepts.length > 0 && <fieldset><legend>{t("掲載する概念と順番")}</legend>
          {[...published, ...concepts.filter(concept => !edition.ids.includes(concept.id))].map((concept, index) => <div className={styles.row} key={concept.id}>
            <label><input type="checkbox" checked={index < published.length} onChange={() => toggle(concept)} />{concept.name}</label>
            {index < published.length && <div className={styles.actions}>
              <button type="button" aria-label={format("{name}を前へ", { name: concept.name })} aria-disabled={index === 0} onClick={() => move(index, -1)}>{t("前へ")}</button>
              <button type="button" aria-label={format("{name}を後ろへ", { name: concept.name })} aria-disabled={index === published.length - 1} onClick={() => move(index, 1)}>{t("後ろへ")}</button>
            </div>}
          </div>)}
        </fieldset>}
      </div>
    </> : selected ? <div className={styles.cabinet}>
      <div className={styles.shelf} aria-label={t("収蔵品")}>
        {concepts.map(concept => <button key={concept.id} type="button" aria-pressed={selected.id === concept.id} onClick={() => setSelectedId(concept.id)}>
          <span aria-hidden="true" className={motif(concept.id).shape} />{concept.name}
        </button>)}
      </div>
      <article className={styles.specimen}>
        <h2>{selected.name}</h2>
        <dl>
          <dt>{t("モチーフを選んだ理由")}</dt><dd>{t(motif(selected.id).reason)}</dd>
          <dt>{t("定義")}</dt><dd>{selected.description || t("登録された定義はありません。")}</dd>
          <dt>{t("関連資料")}</dt><dd>{linkedSources.length ? <ul>{linkedSources.map(source => <li key={source.id}>{source.title}</li>)}</ul> : t("関連資料はありません。")}</dd>
        </dl>
        <button type="button" aria-disabled={edition.ids.includes(selected.id)} onClick={() => { if (!edition.ids.includes(selected.id)) toggle(selected); }}>
          {edition.ids.includes(selected.id) ? t("Lookbookに掲載済み") : t("Lookbookに追加")}
        </button>
      </article>
    </div> : <p>{t("概念を承認すると、ここに収蔵品が並びます。")}</p>}
    <p className={styles.notice} role="status">{typeof notice === "string" ? errorText(notice) : format(notice.key, { name: notice.name })}</p>
  </section>;
}
