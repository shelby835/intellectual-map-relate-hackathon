import { expect, it } from "vitest";
import { graphSyncSchema } from "@/lib/graph/contracts";
import { syncStatusText } from "@/lib/graph/sync-status";

const state = { mode: "c2" as const, status: "current" as const, appliedRevision: "9", observedRevision: "9", observedAt: "2026-12-10T00:00:00.000Z", lastSyncedAt: "2026-12-10T00:00:00.000Z" };
it("distinguishes manual snapshots, observed freshness, delay and stopped sync", () => {
  expect(syncStatusText(undefined)).toContain("次のデータ更新");
  expect(syncStatusText(state)).toContain("保存直後は反映に時間");
  expect(syncStatusText({ ...state, status: "lagging" })).toContain("同期を待って");
  expect(syncStatusText({ ...state, status: "paused" })).toContain("同期が停止");
  expect(syncStatusText({ ...state, status: "unavailable" })).toContain("最後に反映");
});
it("validates sync status without rounding bigint revisions", () => {
  expect(graphSyncSchema.parse({ ...state, appliedRevision: "9223372036854775807" }).appliedRevision).toBe("9223372036854775807");
  expect(graphSyncSchema.safeParse({ ...state, appliedRevision: 9 }).success).toBe(false);
  expect(graphSyncSchema.safeParse({ ...state, status: "synchronized_forever" }).success).toBe(false);
});
