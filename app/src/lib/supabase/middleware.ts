import { submissionEnabled, submissionConfig, submissionMutationAllowed } from "@/lib/submission/config";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  if (submissionEnabled()) {
    try { submissionConfig(); }
    catch { return NextResponse.json({ error: "Submission demo is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
    if (request.nextUrl.pathname.startsWith("/auth/")) return NextResponse.redirect(new URL("/submission", request.url));
    if (request.nextUrl.pathname.startsWith("/api/")) {
      const origin = request.headers.get("origin");
      // Next can normalize nextUrl to localhost while the browser uses 127.0.0.1.
      const host = request.headers.get("host") || request.nextUrl.host;
      let sameOrigin = !origin;
      if (origin) {
        try {
          const parsed = new URL(origin);
          sameOrigin = parsed.origin === origin && parsed.protocol === request.nextUrl.protocol && parsed.host === host && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
        } catch { sameOrigin = false; }
      }
      if (!sameOrigin || !submissionMutationAllowed(request.method, request.nextUrl.pathname)) return NextResponse.json({ error: "提出用モードでは資料登録・AI抽出・承認・経路探索を試せます。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const response = NextResponse.next({ request });response.headers.set("Cache-Control", "no-store");return response;
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: (items) => { items.forEach(({ name, value }) => request.cookies.set(name, value)); response = NextResponse.next({ request }); items.forEach(({ name, value, options }) => response.cookies.set(name, value, options)); } } },
  );
  await supabase.auth.getUser();
  return response;
}
