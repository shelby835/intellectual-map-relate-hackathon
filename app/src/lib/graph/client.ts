import { graphResponseSchema, graphSyncSchema, type GraphRequest } from "./contracts";
import { z } from "zod";

export class GraphServiceError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

async function graphFetch(userId: string, path: string, input?: GraphRequest) {
  const base = process.env.GRAPH_SERVICE_URL;
  const token = process.env.GRAPH_SERVICE_TOKEN;
  if (!base || !token || token.length < 32) throw new GraphServiceError(503, "not_configured");
  const url = new URL(base);
  if (url.username || url.password || !["http:", "https:"].includes(url.protocol)) throw new GraphServiceError(503, "not_configured");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !loopback) throw new GraphServiceError(503, "tls_required");
  let response: Response;
  try {
    response = await fetch(new URL(path, url), {
      method: input ? "POST" : "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Graph-User-Id": userId },
      body: input ? JSON.stringify(input) : undefined,
    });
  } catch { throw new GraphServiceError(503, "unavailable"); }
  if (!response.ok) {
    if (response.status === 404) throw new GraphServiceError(409, "snapshot_stale");
    if (response.status === 504) throw new GraphServiceError(504, "timeout");
    throw new GraphServiceError(503, "unavailable");
  }
  return response;
}

export async function exploreGraph(userId: string, input: GraphRequest) {
  const response = await graphFetch(userId, "/explore", input);
  const result = graphResponseSchema.safeParse(await response.json());
  if (!result.success) throw new GraphServiceError(502, "invalid_response");
  return result.data;
}

export const graphStatusSchema = z.union([graphSyncSchema, z.object({ mode: z.literal("c1"), status: z.literal("snapshot"), asOf: z.string().datetime() })]);

export async function getGraphStatus(userId: string) {
  const response = await graphFetch(userId, "/sync-status");
  const result = graphStatusSchema.safeParse(await response.json());
  if (!result.success) throw new GraphServiceError(502, "invalid_response");
  return result.data;
}
