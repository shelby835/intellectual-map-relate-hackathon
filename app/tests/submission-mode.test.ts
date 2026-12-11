import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { submissionConfig, submissionMutationAllowed } from "@/lib/submission/config";
import { submissionSources, isSubmissionSource, isSubmissionApproval, SUBMISSION_DATASET } from "@/lib/submission/fixtures";

const mock = vi.hoisted(() => ({ login: vi.fn(), normal: vi.fn(), sessionUser: vi.fn(), cookies: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({ auth: { signInWithPassword: mock.login } })) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mock.normal }));
vi.mock("next/headers", () => ({ cookies: mock.cookies }));

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("SUBMISSION_DEMO_ENABLED", "false");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://aaaaaaaaaaaaaaaaaaaa.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture-public-key");
  vi.stubEnv("SUBMISSION_DEMO_PROJECT_REF", "aaaaaaaaaaaaaaaaaaaa");
  vi.stubEnv("SUBMISSION_DEMO_USER_ID", "00000000-0000-4000-8000-000000000002");
  vi.stubEnv("SUBMISSION_DEMO_EMAIL", "fixture@example.invalid");
  vi.stubEnv("SUBMISSION_DEMO_PASSWORD", "fixture-password-".repeat(4));
  mock.login.mockReset(); mock.normal.mockReset(); mock.cookies.mockReset();
});

it("keeps cookie-based authentication intact when submission mode is off", async () => {
  const normal = { auth: { getUser: mock.sessionUser } };
  mock.normal.mockReturnValue(normal);
  mock.cookies.mockResolvedValue({ getAll: () => [{ name: "normal-session", value: "fixture" }] });
  const { createClient } = await import("@/lib/supabase/server");
  expect(await createClient()).toBe(normal);
  expect(mock.login).not.toHaveBeenCalled();
});

it("fails closed for incomplete or mismatched demo configuration", () => {
  expect(submissionConfig()).toBeNull();
  vi.stubEnv("SUBMISSION_DEMO_ENABLED", "true");
  expect(submissionConfig()?.dataset).toBe(SUBMISSION_DATASET);
  vi.stubEnv("SUBMISSION_DEMO_PROJECT_REF", "bbbbbbbbbbbbbbbbbbbb");
  expect(() => submissionConfig()).toThrow("project mismatch");
  vi.stubEnv("SUBMISSION_DEMO_PROJECT_REF", "aaaaaaaaaaaaaaaaaaaa");
  vi.stubEnv("SUBMISSION_DEMO_PASSWORD", "");
  expect(() => submissionConfig()).toThrow("incomplete");
});

it("authenticates a real marked demo owner and does not accept another user", async () => {
  vi.stubEnv("SUBMISSION_DEMO_ENABLED", "true");
  const { submissionClient } = await import("@/lib/submission/client");
  mock.login.mockResolvedValue({ data: { user: { id: "00000000-0000-4000-8000-000000000099", app_metadata: {} }, session: { expires_at: 9999999999 } }, error: null });
  await expect(submissionClient()).rejects.toThrow("authentication failed");
  mock.login.mockResolvedValue({ data: { user: { id: process.env.SUBMISSION_DEMO_USER_ID, app_metadata: { submission_demo: true, dataset: SUBMISSION_DATASET, project_ref: process.env.SUBMISSION_DEMO_PROJECT_REF } }, session: { expires_at: 9999999999 } }, error: null });
  const first = await submissionClient();
  expect(await submissionClient()).toBe(first);
  expect(mock.login).toHaveBeenCalledTimes(2);
});

it("restricts submission mutations and rejects cross-origin writes", async () => {
  expect(submissionMutationAllowed("POST", "/api/extract")).toBe(true);
  for (const [method, path] of [["POST", "/api/categories"], ["POST", "/api/connections"], ["DELETE", "/api/sources/example"]]) expect(submissionMutationAllowed(method, path)).toBe(false);
  vi.stubEnv("SUBMISSION_DEMO_ENABLED", "true");
  const { updateSession } = await import("@/lib/supabase/middleware");
  const denied = await updateSession(new NextRequest("http://localhost:3000/api/extract", { method: "POST", headers: { origin: "https://outside.invalid" } }));
  expect(denied.status).toBe(403);
  const allowed = await updateSession(new NextRequest("http://localhost:3000/api/extract", { method: "POST", headers: { origin: "http://localhost:3000" } }));
  expect(allowed.headers.get("x-middleware-next")).toBe("1");
  const normalized = await updateSession(new NextRequest("http://localhost:3000/api/sources", { method: "POST", headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" } }));
  expect(normalized.headers.get("x-middleware-next")).toBe("1");
  const callback = await updateSession(new NextRequest("http://localhost:3000/auth/callback?code=fixture"));
  expect(callback.status).toBe(307);
  expect(mock.normal).not.toHaveBeenCalled();
});

it("accepts only fictional inputs and original AI suggestions in demo approval", () => {
  const source = submissionSources.en;
  expect(isSubmissionSource(source.title, source.content.replace(/\n/g, "\r\n"))).toBe(true);
  expect(isSubmissionSource("Private source", "private document")).toBe(false);
  const result = { summary: "fictional", nodes: [{ name: "A", description: "example", evidence: "example" }], edges: [] };
  expect(isSubmissionApproval(result, result)).toBe(true);
  expect(isSubmissionApproval({ ...result, nodes: [{ ...result.nodes[0], description: "injected private material" }] }, result)).toBe(false);
});

it("validates isolated local settings without requiring hosted Supabase credentials",()=>{
 vi.stubEnv("LOCAL_SUBMISSION_ENABLED","true");vi.stubEnv("LOCAL_SERVICE_URL","http://127.0.0.1:7489");vi.stubEnv("LOCAL_SERVICE_TOKEN","test-only-local-token-".repeat(3));vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","");vi.stubEnv("SUBMISSION_DEMO_PASSWORD","");expect(submissionConfig()).toBeNull();vi.stubEnv("LOCAL_SERVICE_URL","http://external.invalid");expect(()=>submissionConfig()).toThrow("loopback");
});
