import { afterEach, expect, it, vi } from "vitest";
import { exploreGraph } from "@/lib/graph/client";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const input = { operation: "path" as const, startId: "10000000-0000-4000-8000-000000000001", endId: "10000000-0000-4000-8000-000000000002", direction: "out" as const, maxHops: 5, relationTypes: [] };
function configure(url: string) { vi.stubEnv("GRAPH_SERVICE_URL", url); vi.stubEnv("GRAPH_SERVICE_TOKEN", "test-token-for-local-service-only-32"); }
it("refuses nonlocal plaintext before sending credentials", async () => {
  configure("http://example.org"); const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  await expect(exploreGraph("owner", input)).rejects.toMatchObject({ code: "tls_required" });
  expect(fetchMock).not.toHaveBeenCalled();
});
it("only sends the server-selected owner and token to the configured service", async () => {
  configure("http://127.0.0.1:7475"); const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 })); vi.stubGlobal("fetch", fetchMock);
  await expect(exploreGraph("authenticated-owner", input)).rejects.toMatchObject({ code: "invalid_response" });
  expect(fetchMock).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "error", cache: "no-store", headers: expect.objectContaining({ "X-Graph-User-Id": "authenticated-owner" }) }));
});
it("separates snapshot mismatch and timeout from no path", async () => {
  configure("http://127.0.0.1:7475"); const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
  await expect(exploreGraph("owner", input)).rejects.toMatchObject({ status: 409, code: "snapshot_stale" });
  fetchMock.mockResolvedValueOnce(new Response("{}", { status: 504 }));
  await expect(exploreGraph("owner", input)).rejects.toMatchObject({ status: 504, code: "timeout" });
});
