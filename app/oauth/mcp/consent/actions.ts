"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSafeReturnPath } from "@/lib/auth/safe-return-path";
import { AUTH_SESSION_BOUND_COOKIE } from "@/lib/auth/session-lifetime";
import { E2E_COOKIE_NAME } from "@/lib/e2e/constants";
import { isE2eTestMode } from "@/lib/e2e/is-e2e-test-mode";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function switchMcpAccount(returnPathWithSearch: string): Promise<never> {
  const supabase = await createSupabaseServer();
  await supabase?.auth.signOut();

  const cookieStore = await cookies();
  cookieStore.delete(AUTH_SESSION_BOUND_COOKIE);
  if (isE2eTestMode()) {
    cookieStore.delete(E2E_COOKIE_NAME);
  }

  const safeReturnPath = resolveSafeReturnPath(returnPathWithSearch);
  if (safeReturnPath) {
    redirect(`/sign-in?next=${encodeURIComponent(safeReturnPath)}`);
  }

  redirect("/sign-in");
}
