import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://wwqkeeducvxxvdpdxxnu.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_kPyc-lUnT2-pL9yUF-ITlg_Kr6Ylnwh";

// Un único cliente en el navegador evita crear múltiples instancias de Auth
// durante renders y montajes de componentes. En SSR se crea uno por llamada.
let browserClient: ReturnType<typeof createClient> | null = null;

export function supabaseBrowser() {
  if (typeof window === "undefined") {
    return createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  if (!browserClient) {
    browserClient = createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  return browserClient;
}
