import "server-only";
import { google } from "googleapis";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { env } from "@/lib/env";
import { decrypt, encrypt } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];

export function oauthClient() {
  return new google.auth.OAuth2(env.google.clientId(), env.google.clientSecret(), env.google.redirectUri());
}

export function getAuthUrl(state: string) {
  return oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: GOOGLE_SCOPES,
    state,
  });
}

/** Intercambia el código de OAuth, guarda el refresh token cifrado y devuelve el email de la cuenta. */
export async function connectWithCode(db: Db, code: string) {
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error("Google no devolvió refresh token. Revoca el acceso en tu cuenta de Google y vuelve a conectar.");
  }
  client.setCredentials(tokens);
  const { data: info } = await google.oauth2({ version: "v2", auth: client }).userinfo.get();

  const { error } = await db.from("google_tokens").upsert({
    id: 1,
    account_email: info.email ?? null,
    refresh_token_enc: encrypt(tokens.refresh_token),
    access_token: tokens.access_token ?? null,
    expires_at: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
    sync_token: null,
    channel_id: null,
    resource_id: null,
    channel_expires_at: null,
  });
  if (error) throw new Error(error.message);
  return info.email ?? null;
}

/**
 * Cliente OAuth autorizado con el refresh token guardado, o null si Google no está conectado.
 * Los tokens solo son legibles con el service role, por eso ignora el cliente recibido y usa el admin.
 */
export async function authorizedClient() {
  if (!env.google.configured()) return null;
  const db = createAdminClient();
  const { data } = await db.from("google_tokens").select("*").eq("id", 1).maybeSingle();
  if (!data) return null;

  const client = oauthClient();
  client.setCredentials({
    refresh_token: decrypt(data.refresh_token_enc),
    access_token: data.access_token ?? undefined,
    expiry_date: data.expires_at ? new Date(data.expires_at).getTime() : undefined,
  });
  client.on("tokens", (t) => {
    if (!t.access_token) return;
    void db
      .from("google_tokens")
      .update({ access_token: t.access_token, expires_at: t.expiry_date ? new Date(t.expiry_date).toISOString() : null })
      .eq("id", 1);
  });
  return client;
}

export async function disconnectGoogle(db: Db) {
  const client = await authorizedClient();
  if (client) {
    try {
      const { data } = await db.from("google_tokens").select("channel_id, resource_id").eq("id", 1).maybeSingle();
      if (data?.channel_id && data.resource_id) {
        await google.calendar({ version: "v3", auth: client }).channels.stop({ requestBody: { id: data.channel_id, resourceId: data.resource_id } });
      }
      const creds = client.credentials;
      if (creds.refresh_token) await client.revokeToken(creds.refresh_token);
    } catch {
      // Ignorar: puede que ya esté revocado
    }
  }
  await db.from("google_tokens").delete().eq("id", 1);
  await db.from("blocked_slots").delete().eq("source", "google");
  await db.from("blocked_slots").update({ google_event_id: null }).eq("source", "manual");
}
