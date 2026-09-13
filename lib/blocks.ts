import "server-only";
import { google } from "googleapis";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BlockedSlot, Database } from "@/lib/supabase/database.types";
import { authorizedClient } from "@/lib/google/auth";
import { loadSettings } from "@/lib/appointments";

type Db = SupabaseClient<Database>;

/** Crea un bloqueo manual y lo copia a Google Calendar (si está conectado). */
export async function createBlock(db: Db, input: { startsAt: Date; endsAt: Date; title: string | null; createdBy: string | null }): Promise<BlockedSlot> {
  const { data, error } = await db
    .from("blocked_slots")
    .insert({
      source: "manual",
      title: input.title,
      starts_at: input.startsAt.toISOString(),
      ends_at: input.endsAt.toISOString(),
      created_by: input.createdBy,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  try {
    const auth = await authorizedClient();
    if (auth) {
      const settings = await loadSettings(db);
      const cal = google.calendar({ version: "v3", auth });
      const res = await cal.events.insert({
        calendarId: settings.google_calendar_id || "primary",
        requestBody: {
          summary: input.title ? `Bloqueado · ${input.title}` : "Bloqueado",
          description: "Hueco bloqueado desde el panel de citas.",
          start: { dateTime: data.starts_at, timeZone: settings.timezone },
          end: { dateTime: data.ends_at, timeZone: settings.timezone },
          colorId: "8",
          reminders: { useDefault: false, overrides: [] },
        },
      });
      if (res.data.id) {
        await db.from("blocked_slots").update({ google_event_id: res.data.id }).eq("id", data.id);
        data.google_event_id = res.data.id;
      }
    }
  } catch (e) {
    console.error("[blocks] no se pudo copiar el bloqueo a Google:", e instanceof Error ? e.message : e);
  }
  return data;
}

export async function deleteBlock(db: Db, id: string) {
  const { data: block, error } = await db.from("blocked_slots").select("*").eq("id", id).eq("source", "manual").maybeSingle();
  if (error) throw new Error(error.message);
  if (!block) throw new Error("El bloqueo no existe o no es manual");

  if (block.google_event_id) {
    try {
      const auth = await authorizedClient();
      if (auth) {
        const settings = await loadSettings(db);
        await google.calendar({ version: "v3", auth }).events.delete({ calendarId: settings.google_calendar_id || "primary", eventId: block.google_event_id });
      }
    } catch (e) {
      const status = (e as { code?: number }).code;
      if (status !== 404 && status !== 410) console.error("[blocks] no se pudo borrar en Google:", e instanceof Error ? e.message : e);
    }
  }
  const del = await db.from("blocked_slots").delete().eq("id", id);
  if (del.error) throw new Error(del.error.message);
}
