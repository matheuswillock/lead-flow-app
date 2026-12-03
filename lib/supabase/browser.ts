import { createBrowserClient } from "@supabase/ssr"

function buildBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return null
  return createBrowserClient(url, anon)
}

type BrowserSupabaseClient = NonNullable<ReturnType<typeof buildBrowserClient>>

let browserClient: BrowserSupabaseClient | null = null

export const createSupabaseBrowser = (): BrowserSupabaseClient | null => {
  if (typeof window === "undefined") {
    return buildBrowserClient()
  }
  if (!browserClient) {
    browserClient = buildBrowserClient()
  }
  return browserClient
}
