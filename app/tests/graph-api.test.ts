import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/graph/explore/route";

const mock = vi.hoisted(() => ({ user: { id: "00000000-0000-4000-8000-000000000001" } as { id: string } | null, query: vi.fn(), graph: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mock.user } }) }, from: mock.query }) }));
vi.mock("@/lib/graph/client", () => ({ exploreGraph: mock.graph, GraphServiceError: class extends Error {} }));
const first = "10000000-0000-4000-8000-000000000001";
const last = "10000000-0000-4000-8000-000000000002";
const edgeId = "20000000-0000-4000-8000-000000000001";
const currentNodes = [{ id: first, name: "始点", description: "現在の説明" }, { id: last, name: "終点", description: null }];
const currentEdges = [{ id: edgeId, from_node_id: first, to_node_id: last, relation_type: "接続", evidence: "現在の根拠" }];
const result = { backend: "relate", status: "found", nodes: currentNodes, edges: currentEdges, path: [first, last], pathEdgeIds: [edgeId], distance: 1 };
const request = (body: unknown) => new Request("http://localhost/api/graph/explore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const input = { operation: "path", startId: first, endId: last };

beforeEach(() => {
  vi.stubEnv("GRAPH_EXPLORER_ENABLED", "true");
  mock.user = { id: "00000000-0000-4000-8000-000000000001" };
  mock.graph.mockReset().mockResolvedValue(structuredClone(result));
  mock.query.mockReset().mockImplementation((table: string) => {
    const chain = { select: vi.fn(), eq: vi.fn(), in: vi.fn() };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain);
    chain.in.mockResolvedValue({ data: table === "nodes" ? structuredClone(currentNodes) : structuredClone(currentEdges), error: null });
    return chain;
  });
});
describe("graph API trust boundary", () => {
  it("requires a session and does not contact the graph service for anonymous requests", async () => {
    mock.user = null;
    expect((await POST(request(input))).status).toBe(401); expect(mock.graph).not.toHaveBeenCalled();
  });
  it("is disabled by default and rejects client supplied owner/Cypher and invalid bounds", async () => {
    vi.stubEnv("GRAPH_EXPLORER_ENABLED", "false"); expect((await POST(request(input))).status).toBe(503);
    vi.stubEnv("GRAPH_EXPLORER_ENABLED", "true");
    for (const extra of [{ userId: first }, { cypher: "RETURN 1" }, { maxHops: 6 }]) expect((await POST(request({ ...input, ...extra }))).status).toBe(400);
    expect(mock.graph).not.toHaveBeenCalled();
  });
  it("passes the authenticated owner and hydrates current descriptions/evidence under owner and approved filters", async () => {
    mock.graph.mockResolvedValue({ ...result, nodes: result.nodes.map((node) => ({ ...node, description: "古い説明" })), edges: result.edges.map((edge) => ({ ...edge, evidence: "古い根拠" })) });
    const response = await POST(request(input)); expect(response.status).toBe(200);
    const body = await response.json(); expect(body.nodes[0].description).toBe("現在の説明"); expect(body.edges[0].evidence).toBe("現在の根拠");
    expect(mock.graph).toHaveBeenCalledWith(mock.user?.id, expect.objectContaining({ startId: first, maxHops: 5 }));
    for (const call of mock.query.mock.results) { expect(call.value.eq).toHaveBeenCalledWith("user_id", mock.user?.id); expect(call.value.eq).toHaveBeenCalledWith("status", "approved"); }
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("rejects a snapshot containing a deleted or inaccessible node", async () => {
    mock.query.mockImplementation(() => ({ select() { return this; }, eq() { return this; }, in: async () => ({ data: [], error: null }) }));
    expect((await POST(request(input))).status).toBe(409);
  });
  it("does not return a path if a current edge changed endpoints", async () => {
    mock.graph.mockResolvedValue({ ...result, edges: [{ ...currentEdges[0], to_node_id: edgeId }] });
    expect((await POST(request(input))).status).toBe(409);
  });
  it("limits payloads and keeps backend exceptions out of responses", async () => {
    expect((await POST(request({ padding: "x".repeat(9000) }))).status).toBe(413);
    mock.graph.mockRejectedValue(new Error("secret token or host"));
    const response = await POST(request(input)); expect(response.status).toBe(503); expect(await response.text()).not.toContain("secret token");
  });
});
