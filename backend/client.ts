import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.SUPABASE_URL ??
  process.env.BUN_PUBLIC_SUPABASE_URL ??
  "https://avybfrakbunqmeswsgtf.supabase.co";

export function createSupabaseClient() {
  const apiSecret = process.env.SUPABASE_API_SECRET;
  if (!apiSecret) {
    throw new Error("SUPABASE_API_SECRET must be set in the backend environment.");
  }

  return createClient(supabaseUrl, apiSecret, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}