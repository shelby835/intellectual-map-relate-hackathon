import type { GraphResponse } from "./contracts";

export function syncStatusText(sync: GraphResponse["sync"]): string {
  if (!sync) return "以後の追加・変更は、次のデータ更新まで反映されません。";
  if (sync.status === "current") return "最終確認時点までの変更を反映しています。保存直後は反映に時間がかかる場合があります。";
  if (sync.status === "paused" || sync.status === "unavailable") return "変更の同期が停止しています。表示中の結果は最後に反映したデータに基づきます。";
  return "変更の同期を待っています。新しい関係がまだ探索結果に含まれない場合があります。";
}
