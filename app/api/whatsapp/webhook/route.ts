import { NextResponse, type NextRequest } from "next/server";
import { after } from "next/server";
import { env } from "@/lib/env";
import { verifyHmacSha256, safeEqual } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleWebhook } from "@/lib/whatsapp/handlers";

/** Verificación del webhook (Meta llama con hub.challenge al registrarlo). */
export async function GET(request: NextRequest) {
  if (!process.env.META_VERIFY_TOKEN) return new Response("WhatsApp not configured", { status: 503 });
  const sp = request.nextUrl.searchParams;
  const mode = sp.get("hub.mode");
  const token = sp.get("hub.verify_token") ?? "";
  const challenge = sp.get("hub.challenge") ?? "";
  if (mode === "subscribe" && safeEqual(token, env.meta.verifyToken())) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Mensajes entrantes y estados de entrega. Responde 200 inmediatamente y procesa después. */
export async function POST(request: NextRequest) {
  if (!process.env.META_APP_SECRET) return new Response("WhatsApp not configured", { status: 503 });
  const raw = await request.text();
  if (!verifyHmacSha256(env.meta.appSecret(), raw, request.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  after(async () => {
    try {
      await handleWebhook(createAdminClient(), body as Parameters<typeof handleWebhook>[1]);
    } catch (e) {
      console.error("[whatsapp webhook]", e);
    }
  });
  return NextResponse.json({ ok: true });
}
