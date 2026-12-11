import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/sources/route";
import { submissionSources } from "@/lib/submission/fixtures";

const mock = vi.hoisted(() => ({ query: vi.fn(), writes: [] as Array<{ table: string; value: Record<string, unknown> }> }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "dedicated-demo-owner" } } }) }, from: mock.query }) }));
beforeEach(() => {
  vi.stubEnv("SUBMISSION_DEMO_ENABLED", "true"); mock.writes.length = 0;
  mock.query.mockImplementation((table: string) => ({ insert(value: Record<string, unknown>) {
    mock.writes.push({ table, value });
    return { error: null, select: () => ({ single: async () => ({ data: { id: "new-demo-source" }, error: null }) }) };
  } }));
});
function request(title: string, content: string, url = "", file = false) {
  const form = new FormData(); form.set("title", title); form.set("content", content); form.set("url", url);
  if (file) form.set("file", new File(["private"], "file.pdf", { type: "application/pdf" }));
  return new Request("http://localhost/api/sources", { method: "POST", body: form });
}
it("rejects custom documents, URLs and uploads before any data write", async () => {
  for (const req of [request("Private", "Private"), request(submissionSources.en.title, submissionSources.en.content, "https://example.invalid"), request(submissionSources.en.title, submissionSources.en.content, "", true)]) expect((await POST(req)).status).toBe(400);
  expect(mock.query).not.toHaveBeenCalled();
});
it("stores the fixed fictional source under the authenticated demo owner", async () => {
  const response = await POST(request(submissionSources.en.title, submissionSources.en.content));
  expect(response.status).toBe(200);
  expect(mock.writes.map(write => write.table)).toEqual(["sources", "notes"]);
  expect(mock.writes.every(write => write.value.user_id === "dedicated-demo-owner")).toBe(true);
});
