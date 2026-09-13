import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addMinutes, differenceInMinutes } from "date-fns";
import type { AppointmentStatus, Database, EventActor, Json, Settings } from "@/lib/supabase/database.types";
import { overlaps, type Interval } from "@/lib/availability";
import { scheduleReminders, skipPendingReminders } from "@/lib/reminders";
import { deleteGoogleEvent, upsertGoogleEvent } from "@/lib/google/calendar";
import { notifyAppointment } from "@/lib/whatsapp/notify";

export type Db = SupabaseClient<Database>;

function logSettled(label: string, results: PromiseSettledResult<unknown>[]) {
  for (const r of results) if (r.status === "rejected") console.error(`[appointments] ${label}:`, r.reason instanceof Error ? r.reason.message : r.reason);
}

export class ConflictError extends Error {
  constructor() {
    super("Ese hueco ya está ocupado. Elige otra hora.");
  }
}

export async function loadSettings(db: Db): Promise<Settings> {
  const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return data;
}

/** Intervalos ocupados (citas activas + bloqueos de Google) en un rango. */
export async function busyIntervals(db: Db, from: Date, to: Date, ignoreAppointmentId?: string): Promise<Interval[]> {
  const [appts, blocks] = await Promise.all([
    db
      .from("appointments")
      .select("id, starts_at, ends_at")
      .in("status", ["pending", "confirmed"])
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    db.from("blocked_slots").select("starts_at, ends_at").lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString()),
  ]);
  const list: Interval[] = [];
  for (const a of appts.data ?? []) {
    if (a.id === ignoreAppointmentId) continue;
    list.push({ start: new Date(a.starts_at), end: new Date(a.ends_at) });
  }
  for (const b of blocks.data ?? []) list.push({ start: new Date(b.starts_at), end: new Date(b.ends_at) });
  return list;
}

async function assertFree(db: Db, interval: Interval, ignoreId?: string) {
  const busy = await busyIntervals(db, interval.start, interval.end, ignoreId);
  if (busy.some((b) => overlaps(b, interval))) throw new ConflictError();
}

export const APPOINTMENT_FULL = "*, client:clients(*), service:services(*)" as const;

export async function loadAppointment(db: Db, id: string) {
  const { data, error } = await db.from("appointments").select(APPOINTMENT_FULL).eq("id", id).single();
  if (error) throw new Error(error.message);
  return data;
}
export type AppointmentFull = Awaited<ReturnType<typeof loadAppointment>>;

async function logEvent(
  db: Db,
  appointmentId: string,
  type: Database["public"]["Enums"]["event_type"],
  actor: EventActor,
  actorId: string | null,
  payload: Json = {},
) {
  await db.from("appointment_events").insert({ appointment_id: appointmentId, type, actor, actor_id: actorId, payload });
}

export type CreateAppointmentInput = {
  clientId: string;
  serviceId: string | null;
  startsAt: Date;
  durationMinutes: number;
  notes?: string | null;
  staffId?: string | null;
  source?: Database["public"]["Enums"]["appointment_source"];
  actor: EventActor;
  actorId?: string | null;
  /** Enviar mensaje de WhatsApp de cita creada (si el cliente lo permite y está activado en ajustes). */
  notify: boolean;
};

export async function createAppointment(db: Db, input: CreateAppointmentInput) {
  const endsAt = addMinutes(input.startsAt, input.durationMinutes);
  await assertFree(db, { start: input.startsAt, end: endsAt });

  const { data: appt, error } = await db
    .from("appointments")
    .insert({
      client_id: input.clientId,
      service_id: input.serviceId,
      staff_id: input.staffId ?? null,
      starts_at: input.startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      notes: input.notes ?? null,
      source: input.source ?? "panel",
      created_by: input.actorId ?? null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await logEvent(db, appt.id, "created", input.actor, input.actorId ?? null);
  const settings = await loadSettings(db);
  await scheduleReminders(db, appt.id, input.startsAt, settings);

  const full = await loadAppointment(db, appt.id);
  logSettled(
    "crear",
    await Promise.allSettled([
      upsertGoogleEvent(db, full, settings),
      input.notify && settings.send_creation_message ? notifyAppointment(db, full, "cita_creada", settings) : Promise.resolve(),
    ]),
  );
  return full;
}

export async function rescheduleAppointment(
  db: Db,
  id: string,
  newStart: Date,
  opts: { actor: EventActor; actorId?: string | null; notify: boolean; confirm?: boolean },
) {
  const current = await loadAppointment(db, id);
  if (current.status === "cancelled" || current.status === "completed") throw new Error("La cita ya no se puede mover.");
  const duration = differenceInMinutes(new Date(current.ends_at), new Date(current.starts_at));
  const newEnd = addMinutes(newStart, duration);
  await assertFree(db, { start: newStart, end: newEnd }, id);

  const status: AppointmentStatus = opts.confirm ? "confirmed" : current.status;
  const { error } = await db
    .from("appointments")
    .update({ starts_at: newStart.toISOString(), ends_at: newEnd.toISOString(), status })
    .eq("id", id);
  if (error) throw new Error(error.message);

  await logEvent(db, id, "rescheduled", opts.actor, opts.actorId ?? null, { from: current.starts_at, to: newStart.toISOString() });
  const settings = await loadSettings(db);
  await scheduleReminders(db, id, newStart, settings);

  const full = await loadAppointment(db, id);
  logSettled(
    "mover",
    await Promise.allSettled([
      upsertGoogleEvent(db, full, settings),
      opts.notify ? notifyAppointment(db, full, "cita_reprogramada", settings) : Promise.resolve(),
    ]),
  );
  return full;
}

export async function setAppointmentStatus(
  db: Db,
  id: string,
  status: AppointmentStatus,
  opts: { actor: EventActor; actorId?: string | null; notify?: boolean },
) {
  const { error } = await db.from("appointments").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);

  const eventType = status === "pending" ? "note" : status;
  await logEvent(db, id, eventType, opts.actor, opts.actorId ?? null, status === "pending" ? { note: "Marcada como pendiente" } : {});

  const full = await loadAppointment(db, id);
  const settings = await loadSettings(db);

  if (status === "cancelled") {
    await skipPendingReminders(db, id);
    logSettled(
      "cancelar",
      await Promise.allSettled([
        deleteGoogleEvent(db, full, settings),
        opts.notify ? notifyAppointment(db, full, "cita_cancelada", settings) : Promise.resolve(),
      ]),
    );
  } else if (status === "pending" || status === "confirmed") {
    await scheduleReminders(db, id, new Date(full.starts_at), settings);
    await upsertGoogleEvent(db, full, settings).catch((e) => console.error("[appointments] google:", e instanceof Error ? e.message : e));
  } else {
    await skipPendingReminders(db, id);
  }
  return full;
}
