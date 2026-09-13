import "server-only";
import { google, type calendar_v3 } from "googleapis";
import { randomUUID } from "node:crypto";
import { addDays, subDays } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { env } from "@/lib/env";
import { authorizedClient } from "./auth";
import { APPOINTMENT_ID_KEY } from "./calendar";
import { loadSettings, rescheduleAppointment, setAppointmentStatus } from "@/lib/appointments";

type Db = SupabaseClient<Database>;

/**
 * Sincroniza cambios de Google → panel.
 * - Eventos creados por el panel (con appointmentId): si cambian de hora se mueve la cita; si se borran se cancela.
 * - Resto de eventos: bloquean huecos (blocked_slots).
 */
export async function syncFromGoogle(db: Db): Promise<{ processed: number; full: boolean }> {
  const auth = await authorizedClient();
  if (!auth) return { processed: 0, full: false };
  const cal = google.calendar({ version: "v3", auth });
  const settings = await loadSettings(db);
  const calendarId = settings.google_calendar_id || "primary";

  const { data: tokens } = await db.from("google_tokens").select("sync_token").eq("id", 1).single();
  let syncToken = tokens?.sync_token ?? null;
  let full = !syncToken;

  const items: calendar_v3.Schema$Event[] = [];
  let pageToken: string | undefined;
  let nextSyncToken: string | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      do {
        const res = await cal.events.list({
          calendarId,
          singleEvents: true,
          showDeleted: true,
          maxResults: 250,
          pageToken,
          ...(syncToken
            ? { syncToken }
            : { timeMin: subDays(new Date(), 7).toISOString(), timeMax: addDays(new Date(), 120).toISOString() }),
        });
        items.push(...(res.data.items ?? []));
        pageToken = res.data.nextPageToken ?? undefined;
        if (res.data.nextSyncToken) nextSyncToken = res.data.nextSyncToken;
      } while (pageToken);
      break;
    } catch (e) {
      const status = (e as { code?: number }).code;
      if (status === 410 && syncToken) {
        // Token caducado: sincronización completa
        syncToken = null;
        full = true;
        items.length = 0;
        pageToken = undefined;
        continue;
      }
      throw e;
    }
  }

  if (full) await db.from("blocked_slots").delete().eq("source", "google");

  for (const ev of items) {
    if (!ev.id) continue;
    const appointmentId = ev.extendedProperties?.private?.[APPOINTMENT_ID_KEY];

    if (appointmentId) {
      await reconcileAppointment(db, appointmentId, ev);
      continue;
    }

    const cancelled = ev.status === "cancelled";
    if (cancelled || ev.transparency === "transparent") {
      // Si era un bloqueo manual copiado a Google y lo borran allí, se elimina también aquí
      await db.from("blocked_slots").delete().eq("google_event_id", ev.id);
      continue;
    }
    // Bloqueos manuales ya copiados a Google: solo actualizar horas
    const { data: manual } = await db.from("blocked_slots").select("id").eq("google_event_id", ev.id).eq("source", "manual").maybeSingle();
    if (manual) {
      if (ev.start?.dateTime && ev.end?.dateTime) {
        await db.from("blocked_slots").update({ starts_at: new Date(ev.start.dateTime).toISOString(), ends_at: new Date(ev.end.dateTime).toISOString() }).eq("id", manual.id);
      }
      continue;
    }
    const allDay = Boolean(ev.start?.date);
    const startsAt = ev.start?.dateTime ?? (ev.start?.date ? `${ev.start.date}T00:00:00${offsetFor(settings.timezone)}` : null);
    const endsAt = ev.end?.dateTime ?? (ev.end?.date ? `${ev.end.date}T00:00:00${offsetFor(settings.timezone)}` : null);
    if (!startsAt || !endsAt) continue;
    await db.from("blocked_slots").upsert(
      {
        google_event_id: ev.id,
        title: ev.summary ?? null,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        all_day: allDay,
      },
      { onConflict: "google_event_id" },
    );
  }

  if (nextSyncToken) await db.from("google_tokens").update({ sync_token: nextSyncToken }).eq("id", 1);
  return { processed: items.length, full };
}

async function reconcileAppointment(db: Db, appointmentId: string, ev: calendar_v3.Schema$Event) {
  const { data: appt } = await db.from("appointments").select("id, starts_at, status, google_event_id").eq("id", appointmentId).maybeSingle();
  if (!appt) return;
  if (appt.google_event_id && ev.id && appt.google_event_id !== ev.id) return; // copia/duplicado, ignorar

  if (ev.status === "cancelled") {
    if (appt.status === "pending" || appt.status === "confirmed") {
      await db.from("appointments").update({ google_event_id: null }).eq("id", appt.id);
      await setAppointmentStatus(db, appt.id, "cancelled", { actor: "staff", notify: true });
    }
    return;
  }

  const newStart = ev.start?.dateTime ? new Date(ev.start.dateTime) : null;
  if (!newStart) return;
  if (Math.abs(newStart.getTime() - new Date(appt.starts_at).getTime()) < 60_000) return;
  if (appt.status !== "pending" && appt.status !== "confirmed") return;

  try {
    await rescheduleAppointment(db, appt.id, newStart, { actor: "staff", notify: true });
  } catch (e) {
    console.error("No se pudo aplicar el cambio de Google Calendar:", e);
  }
}

/** Desplazamiento aproximado para eventos de día completo (solo se usa para bloquear el día). */
function offsetFor(tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(new Date());
  const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+00:00";
  const m = raw.match(/([+-]\d{2}:\d{2})/);
  return m ? m[1] : "+00:00";
}

/** Registra (o renueva) el canal de notificaciones push de Google Calendar. */
export async function ensureWatchChannel(db: Db, force = false) {
  const auth = await authorizedClient();
  if (!auth) return { status: "not-connected" as const };
  const appUrl = env.appUrl();
  if (!appUrl.startsWith("https://")) return { status: "needs-https" as const };

  const { data: row } = await db.from("google_tokens").select("channel_id, resource_id, channel_expires_at").eq("id", 1).single();
  const expires = row?.channel_expires_at ? new Date(row.channel_expires_at) : null;
  const stillValid = expires && expires.getTime() - Date.now() > 24 * 3600 * 1000;
  if (!force && row?.channel_id && stillValid) return { status: "valid" as const };

  const settings = await loadSettings(db);
  const cal = google.calendar({ version: "v3", auth });

  if (row?.channel_id && row.resource_id) {
    await cal.channels.stop({ requestBody: { id: row.channel_id, resourceId: row.resource_id } }).catch(() => {});
  }

  const id = randomUUID();
  const { data } = await cal.events.watch({
    calendarId: settings.google_calendar_id || "primary",
    requestBody: { id, type: "web_hook", address: `${appUrl}/api/google/webhook`, token: env.cronSecret() },
  });
  await db
    .from("google_tokens")
    .update({
      channel_id: id,
      resource_id: data.resourceId ?? null,
      channel_expires_at: data.expiration ? new Date(Number(data.expiration)).toISOString() : null,
    })
    .eq("id", 1);
  return { status: "renewed" as const };
}
