export const SUBMISSION_DATASET = "intellectual-map-fictional-v1";
export const submissionSources = {
  "en": {
    "title": "Submission demo: fictional workflow",
    "content": "Fictional workflow for testing Intellectual Map. This is not an academic claim.\n\nThis workflow uses four concepts: Observation Lens, Organizing Notebook,\nComparison Table, and Hypothesis Card.\n\nObservation Lens is a fictional tool for reading observed facts.\nOrganizing Notebook records the facts read with Observation Lens.\nThe records in Organizing Notebook provide material for Comparison Table.\nComparison Table reveals differences that are summarized in Hypothesis Card.\n\nThe three relationships describe only this fictional workflow.\nThere are no real people, organizations, personal data, or research findings."
  },
  "ja": {
    "title": "提出用デモ：架空の作業手順",
    "content": "【動作検証用の架空メモ：現実の学術的主張ではありません】\n\nこのメモでは、次の4つの概念だけを扱います。\n「観測レンズ」は、観察した事実を読み取るために使う架空の道具です。\n「整理ノート」は、読み取った事実を並べて記録する架空のノートです。\n「比較テーブル」は、記録した事実の違いを比較する架空の表です。\n「仮説カード」は、比較から考えた仮説を書き留める架空のカードです。\n\nこの架空の作業手順では、観測レンズから読み取った事実を整理ノートに記録します。\n整理ノートの記録は、比較テーブルの材料になります。\n比較テーブルで見つけた違いは、仮説カードにまとめます。\n\nこの3つの関係は、このメモに書いた架空の手順だけを説明します。\n現実の人物、組織、個人情報、実際の研究結果は含んでいません。"
  }
} as const;
export function isSubmissionSource(title: string, content: string) {
 const normalize = (value: string) => value.replace(/\r\n/g, "\n").trim();
 return Object.values(submissionSources).some(source => source.title === title && normalize(source.content) === normalize(content));
}

import type { ExtractionResult } from "@/lib/ai/extraction-schema";
export function isSubmissionApproval(candidate: ExtractionResult, original: ExtractionResult) {
 const nodes = candidate.nodes.every(node => original.nodes.some(item => item.name === node.name && item.description === node.description && item.evidence === node.evidence));
 const edges = candidate.edges.every(edge => original.edges.some(item => item.from === edge.from && item.to === edge.to && item.relation === edge.relation && item.evidence === edge.evidence));
 return candidate.summary === original.summary && nodes && edges;
}
