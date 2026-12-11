import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/graph/status/route";

const mock = vi.hoisted(() => ({ user: { id: "00000000-0000-4000-8000-000000000001" } as { id: string } | null, status: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mock.user } }) } }) }));
vi.mock("@/lib/graph/client", () => ({ getGraphStatus: mock.status }));
beforeEach(() => {
  vi.stubEnv("GRAPH_EXPLORER_ENABLED", "true");
  mock.user = { id: "00000000-0000-4000-8000-000000000001" };
  mock.status.mockReset().mockResolvedValue({ mode: "c2", status: "current" });
});
it("does not expose status to anonymous users or when disabled", async () => {
  mock.user = null;
  expect((await GET()).status).toBe(401);
  expect(mock.status).not.toHaveBeenCalled();
  mock.user = { id: "00000000-0000-4000-8000-000000000001" };
  vi.stubEnv("GRAPH_EXPLORER_ENABLED", "false");
  expect((await GET()).status).toBe(503);
  expect(mock.status).not.toHaveBeenCalled();
});
it("uses the authenticated owner and prohibits caching", async () => {
  const response = await GET();
  expect(response.status).toBe(200);
  expect(mock.status).toHaveBeenCalledWith(mock.user?.id);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("keeps backend credentials and internal errors out of the response", async () => {
  mock.status.mockRejectedValue(new Error("private password and host"));
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private");
});
