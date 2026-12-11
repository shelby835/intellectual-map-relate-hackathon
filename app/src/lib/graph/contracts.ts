import { z } from "zod";

export const graphRequestSchema = z.object({
  operation: z.enum(["neighbors", "reachable", "path"]).default("path"),
  startId: z.string().uuid(),
  endId: z.string().uuid().optional(),
  direction: z.enum(["out", "in", "both"]).default("out"),
  maxHops: z.number().int().min(1).max(5).default(5),
  relationTypes: z.array(z.string().min(1).max(120)).max(12).default([]),
}).strict().refine((input) => input.operation !== "path" || !!input.endId, { message: "終点を選択してください。" });

const graphNodeSchema = z.object({
  id: z.string().uuid(), name: z.string().max(500), description: z.string().max(10000).nullable(),
  major_name: z.string().max(500).nullable(), minor_name: z.string().max(500).nullable(),
});
const graphEdgeSchema = z.object({
  id: z.string().uuid(), from_node_id: z.string().uuid(), to_node_id: z.string().uuid(),
  relation_type: z.string().max(120), evidence: z.string().max(20000).nullable(),
});
export const graphSyncSchema = z.object({
  mode: z.literal("c2"),
  status: z.enum(["initializing", "waiting", "lagging", "current", "unavailable", "paused"]),
  appliedRevision: z.string().regex(/^(0|[1-9][0-9]{0,18})$/).nullable(),
  observedRevision: z.string().regex(/^(0|[1-9][0-9]{0,18})$/).nullable(),
  observedAt: z.string().datetime().nullable(), lastSyncedAt: z.string().datetime().nullable(),
});
export const graphResponseSchema = z.object({
  backend: z.literal("relate"), generation: z.string().max(64), hash: z.string().length(64), asOf: z.string().datetime(),
  nodeCount: z.number().int().nonnegative(), edgeCount: z.number().int().nonnegative(),
  status: z.enum(["found", "not_found_within_hops", "ok", "truncated"]), truncated: z.boolean(),
  maxHops: z.number().int().min(1).max(5), direction: z.enum(["out", "in", "both"]),
  nodes: z.array(graphNodeSchema).max(200), edges: z.array(graphEdgeSchema).max(500),
  path: z.array(z.string().uuid()).max(6), pathEdgeIds: z.array(z.string().uuid()).max(5),
  distance: z.number().int().min(0).max(5).nullable(), exhausted: z.boolean(),
  sync: graphSyncSchema.optional(),
});
export type GraphRequest = z.infer<typeof graphRequestSchema>;
export type GraphResponse = z.infer<typeof graphResponseSchema>;
