import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | undefined;

export function createClient(): SupabaseClient {
  const supabaseUrl = process.env.BUN_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.BUN_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error(
      "BUN_PUBLIC_SUPABASE_URL and BUN_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be configured.",
    );
  }

  browserClient ??= createBrowserClient(supabaseUrl, publishableKey);
  return browserClient;
}
