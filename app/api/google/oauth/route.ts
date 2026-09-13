import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectWithCode, getAuthUrl } from "@/lib/google/auth";
import { ensureWatchChannel, syncFromGoogle } from "@/lib/google/sync";
import { env } from "@/lib/env";

const STATE_COOKIE = "g_oauth_state";

/**
 * Sin `code`: inicia el flujo OAuth (solo usuarios del panel).
 * Con `code`: callback de Google; guarda tokens, sincroniza y registra el canal push.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/ajustes", request.url));

  const sp = request.nextUrl.searchParams;
  const code = sp.get("code");
  const settingsUrl = new URL("/ajustes?tab=integraciones", env.appUrl());

  if (!code) {
    if (sp.get("error")) {
      settingsUrl.searchParams.set("google", "denied");
      return NextResponse.redirect(settingsUrl);
    }
    const state = randomBytes(16).toString("hex");
    const res = NextResponse.redirect(getAuthUrl(state));
    res.cookies.set(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: env.appUrl().startsWith("https"), maxAge: 600, path: "/" });
    return res;
  }

  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (!expected || expected !== sp.get("state")) {
    settingsUrl.searchParams.set("google", "state");
    return NextResponse.redirect(settingsUrl);
  }

  try {
    const admin = createAdminClient();
    await connectWithCode(admin, code);
    await syncFromGoogle(admin).catch((e) => console.error("[google sync inicial]", e));
    await ensureWatchChannel(admin, true).catch((e) => console.error("[google watch]", e));
    settingsUrl.searchParams.set("google", "ok");
  } catch (e) {
    console.error("[google oauth]", e);
    settingsUrl.searchParams.set("google", "error");
  }
  const res = NextResponse.redirect(settingsUrl);
  res.cookies.delete(STATE_COOKIE);
  return res;
}
