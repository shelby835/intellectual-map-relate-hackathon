import { expect, it } from "vitest";
import { graphRequestSchema } from "@/lib/graph/contracts";
it("requires a destination only for path operations and rejects excess filters", () => {
  const startId = "10000000-0000-4000-8000-000000000001";
  expect(graphRequestSchema.safeParse({ startId }).success).toBe(false);
  expect(graphRequestSchema.safeParse({ operation: "neighbors", startId }).success).toBe(true);
  expect(graphRequestSchema.safeParse({ operation: "neighbors", startId, relationTypes: Array(13).fill("x") }).success).toBe(false);
});
