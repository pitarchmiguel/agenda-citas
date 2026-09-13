import { after } from "next/server";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncFromGoogle } from "@/lib/google/sync";

/** Notificación push de Google Calendar: algo cambió, sincronizamos. */
export async function POST(request: NextRequest) {
  const token = request.headers.get("x-goog-channel-token") ?? "";
  if (!safeEqual(token, env.cronSecret())) return new Response("Forbidden", { status: 403 });

  const state = request.headers.get("x-goog-resource-state");
  if (state === "sync") return new Response(null, { status: 200 }); // handshake inicial

  after(async () => {
    try {
      await syncFromGoogle(createAdminClient());
    } catch (e) {
      console.error("[google webhook]", e);
    }
  });
  return new Response(null, { status: 200 });
}
