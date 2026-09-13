"use server";

import { z } from "zod";
import { addDays } from "date-fns";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken } from "@/lib/tokens";
import { getFreeSlots, parseOpeningHours } from "@/lib/availability";
import { busyIntervals, loadAppointment, loadSettings, rescheduleAppointment, setAppointmentStatus, ConflictError } from "@/lib/appointments";
import { zonedToUtc } from "@/lib/format";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Valida un token de reprogramación y devuelve la cita si sigue siendo válida. */
export async function resolveRescheduleToken(token: string) {
  const admin = createAdminClient();
  const { data: row } = await admin.from("reschedule_tokens").select("*").eq("token_hash", hashToken(token)).maybeSingle();
  if (!row) return { error: "invalid" as const };
  if (row.used_at) return { error: "used" as const };
  if (new Date(row.expires_at) < new Date()) return { error: "expired" as const };
  const appointment = await loadAppointment(admin, row.appointment_id).catch(() => null);
  if (!appointment) return { error: "invalid" as const };
  if (appointment.status !== "pending" && appointment.status !== "confirmed") return { error: "inactive" as const };
  const settings = await loadSettings(admin);
  return { appointment, settings, tokenId: row.id };
}

export async function getPublicSlotsAction(raw: { token: string; dateKey: string }): Promise<Result<string[]>> {
  try {
    const input = z.object({ token: z.string().min(10), dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(raw);
    const resolved = await resolveRescheduleToken(input.token);
    if ("error" in resolved) return { ok: false, error: "El enlace ya no es válido" };
    const { appointment: a, settings } = resolved;
    const admin = createAdminClient();
    const dayStart = zonedToUtc(input.dateKey, "00:00", settings.timezone);
    const busy = await busyIntervals(admin, dayStart, addDays(dayStart, 1), a.id);
    const duration = Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);
    const slots = getFreeSlots({
      dateKey: input.dateKey,
      tz: settings.timezone,
      openingHours: parseOpeningHours(settings.opening_hours),
      slotMinutes: settings.slot_minutes,
      durationMinutes: duration,
      busy,
      minLeadMinutes: 60,
    });
    return { ok: true, data: slots.map((d) => d.toISOString()) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error" };
  }
}

export async function publicRescheduleAction(raw: { token: string; startsAt: string }): Promise<Result> {
  try {
    const input = z.object({ token: z.string().min(10), startsAt: z.string().datetime() }).parse(raw);
    const resolved = await resolveRescheduleToken(input.token);
    if ("error" in resolved) return { ok: false, error: "El enlace ya no es válido" };
    const admin = createAdminClient();
    await rescheduleAppointment(admin, resolved.appointment.id, new Date(input.startsAt), { actor: "client", notify: true, confirm: true });
    await admin.from("reschedule_tokens").update({ used_at: new Date().toISOString() }).eq("id", resolved.tokenId);
    return { ok: true, data: undefined };
  } catch (e) {
    if (e instanceof ConflictError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : "Error" };
  }
}

export async function publicCancelAction(raw: { token: string }): Promise<Result> {
  try {
    const resolved = await resolveRescheduleToken(raw.token);
    if ("error" in resolved) return { ok: false, error: "El enlace ya no es válido" };
    const admin = createAdminClient();
    await setAppointmentStatus(admin, resolved.appointment.id, "cancelled", { actor: "client", notify: false });
    await admin.from("reschedule_tokens").update({ used_at: new Date().toISOString() }).eq("id", resolved.tokenId);
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error" };
  }
}
