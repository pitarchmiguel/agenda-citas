import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureWatchChannel, syncFromGoogle } from "@/lib/google/sync";

export const maxDuration = 120;

export async function GET(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${env.cronSecret()}`)) return new Response("Unauthorized", { status: 401 });
  try {
    const admin = createAdminClient();
    const sync = await syncFromGoogle(admin);
    const channel = await ensureWatchChannel(admin);
    return NextResponse.json({ ok: true, sync, channel });
  } catch (e) {
    console.error("[cron calendar-sync]", e);
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
