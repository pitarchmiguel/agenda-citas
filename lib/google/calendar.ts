import "server-only";
import { google, type calendar_v3 } from "googleapis";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Settings } from "@/lib/supabase/database.types";
import { authorizedClient } from "./auth";
import { STATUS_LABEL, fmtPhone } from "@/lib/format";

type Db = SupabaseClient<Database>;
type ApptForGoogle = Database["public"]["Tables"]["appointments"]["Row"] & {
  client: Database["public"]["Tables"]["clients"]["Row"] | null;
  service: Database["public"]["Tables"]["services"]["Row"] | null;
};

export const APPOINTMENT_ID_KEY = "appointmentId";

function toEvent(a: ApptForGoogle, settings: Settings): calendar_v3.Schema$Event {
  const title = [a.client?.full_name ?? "Cliente", a.service?.name].filter(Boolean).join(" · ");
  const lines = [
    a.client ? `Tel: ${fmtPhone(a.client.phone)}` : null,
    `Estado: ${STATUS_LABEL[a.status]}`,
    a.notes ? `Notas: ${a.notes}` : null,
    "",
    "Creado desde el panel de citas.",
  ].filter((l) => l !== null);
  return {
    summary: title,
    description: lines.join("\n"),
    start: { dateTime: a.starts_at, timeZone: settings.timezone },
    end: { dateTime: a.ends_at, timeZone: settings.timezone },
    extendedProperties: { private: { [APPOINTMENT_ID_KEY]: a.id } },
    colorId: a.status === "confirmed" ? "10" : a.status === "pending" ? "5" : undefined,
    reminders: { useDefault: false, overrides: [] },
  };
}

/** Crea o actualiza el evento de Google de una cita. Silencioso si Google no está conectado. */
export async function upsertGoogleEvent(db: Db, a: ApptForGoogle, settings: Settings) {
  const auth = await authorizedClient();
  if (!auth) return;
  const cal = google.calendar({ version: "v3", auth });
  const calendarId = settings.google_calendar_id || "primary";
  const requestBody = toEvent(a, settings);

  try {
    if (a.google_event_id) {
      await cal.events.patch({ calendarId, eventId: a.google_event_id, requestBody });
      return;
    }
  } catch (e) {
    const status = (e as { code?: number }).code;
    if (status !== 404 && status !== 410) throw e;
    // El evento se borró en Google: se recrea abajo.
  }

  const { data } = await cal.events.insert({ calendarId, requestBody });
  if (data.id) await db.from("appointments").update({ google_event_id: data.id }).eq("id", a.id);
}

export async function deleteGoogleEvent(db: Db, a: ApptForGoogle, settings: Settings) {
  if (!a.google_event_id) return;
  const auth = await authorizedClient();
  if (!auth) return;
  const cal = google.calendar({ version: "v3", auth });
  try {
    await cal.events.delete({ calendarId: settings.google_calendar_id || "primary", eventId: a.google_event_id });
  } catch (e) {
    const status = (e as { code?: number }).code;
    if (status !== 404 && status !== 410) throw e;
  }
  await db.from("appointments").update({ google_event_id: null }).eq("id", a.id);
}

export async function listCalendars() {
  const auth = await authorizedClient();
  if (!auth) return [];
  const cal = google.calendar({ version: "v3", auth });
  const { data } = await cal.calendarList.list({ minAccessRole: "writer" });
  return (data.items ?? []).map((c) => ({ id: c.id!, name: c.summary ?? c.id!, primary: Boolean(c.primary) }));
}
