import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { processDueReminders } from "@/lib/reminders";

export const maxDuration = 120;

function authorized(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  return safeEqual(header, `Bearer ${env.cronSecret()}`);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const result = await processDueReminders(createAdminClient());
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error("[cron reminders]", e);
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
