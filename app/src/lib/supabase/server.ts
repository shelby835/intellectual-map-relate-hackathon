import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { submissionEnabled } from "@/lib/submission/config";
import { submissionClient } from "@/lib/submission/client";

export async function createClient() {
  if (submissionEnabled()) return submissionClient();
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (items) => {
          try { items.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch { /* Server Component */ }
        },
      },
    },
  );
}
