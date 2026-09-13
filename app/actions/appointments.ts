"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { getSettings, getServices, getCurrentProfile } from "@/lib/data";
import { getFreeSlots, parseOpeningHours } from "@/lib/availability";
import { busyIntervals, createAppointment, rescheduleAppointment, setAppointmentStatus, ConflictError } from "@/lib/appointments";
import { normalizePhone, zonedToUtc } from "@/lib/format";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function fail(e: unknown): Result<never> {
  if (e instanceof ConflictError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: e instanceof Error ? e.message : "Algo ha fallado" };
}

function revalidateAll() {
  revalidatePath("/hoy");
  revalidatePath("/agenda");
  revalidatePath("/clientes", "layout");
}

const slotsSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  durationMinutes: z.number().int().min(5).max(600),
  ignoreAppointmentId: z.string().uuid().optional(),
});

/** Horas libres (ISO) para un día y una duración. */
export async function getSlotsAction(raw: z.infer<typeof slotsSchema>): Promise<Result<string[]>> {
  try {
    const input = slotsSchema.parse(raw);
    const [settings, supabase] = await Promise.all([getSettings(), createClient()]);
    const dayStart = zonedToUtc(input.dateKey, "00:00", settings.timezone);
    const busy = await busyIntervals(supabase, dayStart, addDays(dayStart, 1), input.ignoreAppointmentId);
    const slots = getFreeSlots({
      dateKey: input.dateKey,
      tz: settings.timezone,
      openingHours: parseOpeningHours(settings.opening_hours),
      slotMinutes: settings.slot_minutes,
      durationMinutes: input.durationMinutes,
      busy,
    });
    return { ok: true, data: slots.map((d) => d.toISOString()) };
  } catch (e) {
    return fail(e);
  }
}

const createSchema = z.object({
  client: z.union([
    z.object({ id: z.string().uuid() }),
    z.object({ fullName: z.string().trim().min(2, "Nombre demasiado corto"), phone: z.string().trim().min(6, "Teléfono no válido") }),
  ]),
  serviceId: z.string().uuid().nullable(),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(5).max(600),
  notes: z.string().trim().max(1000).optional(),
  notify: z.boolean().default(true),
});

export async function createAppointmentAction(raw: z.input<typeof createSchema>): Promise<Result<{ id: string }>> {
  try {
    const input = createSchema.parse(raw);
    const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()]);
    if (!profile) return { ok: false, error: "Sesión caducada" };

    let clientId: string;
    if ("id" in input.client) {
      clientId = input.client.id;
    } else {
      const phone = normalizePhone(input.client.phone);
      if (!phone) return { ok: false, error: "El teléfono no es válido" };
      const existing = await supabase.from("clients").select("id").eq("phone", phone).maybeSingle();
      if (existing.data) {
        clientId = existing.data.id;
      } else {
        const { data, error } = await supabase
          .from("clients")
          .insert({ full_name: input.client.fullName, phone })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        clientId = data.id;
      }
    }

    const appt = await createAppointment(supabase, {
      clientId,
      serviceId: input.serviceId,
      startsAt: new Date(input.startsAt),
      durationMinutes: input.durationMinutes,
      notes: input.notes,
      staffId: profile.id,
      actor: "staff",
      actorId: profile.id,
      notify: input.notify,
    });
    revalidateAll();
    return { ok: true, data: { id: appt.id } };
  } catch (e) {
    return fail(e);
  }
}

export async function rescheduleAppointmentAction(raw: { id: string; startsAt: string; notify: boolean }): Promise<Result> {
  try {
    const input = z.object({ id: z.string().uuid(), startsAt: z.string().datetime(), notify: z.boolean() }).parse(raw);
    const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()]);
    if (!profile) return { ok: false, error: "Sesión caducada" };
    await rescheduleAppointment(supabase, input.id, new Date(input.startsAt), { actor: "staff", actorId: profile.id, notify: input.notify });
    revalidateAll();
    return { ok: true, data: undefined };
  } catch (e) {
    return fail(e);
  }
}

export async function setAppointmentStatusAction(raw: {
  id: string;
  status: "pending" | "confirmed" | "cancelled" | "completed" | "no_show";
  notify?: boolean;
}): Promise<Result> {
  try {
    const input = z
      .object({ id: z.string().uuid(), status: z.enum(["pending", "confirmed", "cancelled", "completed", "no_show"]), notify: z.boolean().optional() })
      .parse(raw);
    const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()]);
    if (!profile) return { ok: false, error: "Sesión caducada" };
    await setAppointmentStatus(supabase, input.id, input.status, { actor: "staff", actorId: profile.id, notify: input.notify ?? false });
    revalidateAll();
    return { ok: true, data: undefined };
  } catch (e) {
    return fail(e);
  }
}

export async function updateAppointmentNotesAction(raw: { id: string; notes: string }): Promise<Result> {
  try {
    const input = z.object({ id: z.string().uuid(), notes: z.string().max(1000) }).parse(raw);
    const supabase = await createClient();
    const { error } = await supabase.from("appointments").update({ notes: input.notes || null }).eq("id", input.id);
    if (error) throw new Error(error.message);
    revalidateAll();
    return { ok: true, data: undefined };
  } catch (e) {
    return fail(e);
  }
}

export async function listServicesAction() {
  return getServices();
}
