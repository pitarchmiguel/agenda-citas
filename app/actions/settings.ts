"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/data";
import { disconnectGoogle } from "@/lib/google/auth";
import { listCalendars } from "@/lib/google/calendar";
import { ensureWatchChannel, syncFromGoogle } from "@/lib/google/sync";
import { env } from "@/lib/env";
import { normalizePhone } from "@/lib/format";
import { sendText } from "@/lib/whatsapp/client";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const err = (e: unknown): Result<never> => ({ ok: false, error: e instanceof Error ? e.message : String(e) });

const timeRange = z.tuple([z.string().regex(/^\d{2}:\d{2}$/), z.string().regex(/^\d{2}:\d{2}$/)]);
const settingsSchema = z.object({
  businessName: z.string().trim().min(1, "El nombre es obligatorio").max(80),
  address: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  timezone: z.string().min(3),
  slotMinutes: z.number().int().min(5).max(120),
  openingHours: z.record(z.string().regex(/^[1-7]$/), z.array(timeRange).max(3)),
});
export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettingsAction(raw: SettingsInput): Promise<Result> {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  const s = parsed.data;
  for (const ranges of Object.values(s.openingHours)) {
    for (const [a, b] of ranges) if (a >= b) return { ok: false, error: "Cada tramo debe terminar después de empezar" };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({
      business_name: s.businessName,
      address: s.address || null,
      phone: s.phone || null,
      timezone: s.timezone,
      slot_minutes: s.slotMinutes,
      opening_hours: s.openingHours,
    })
    .eq("id", 1);
  if (error) return err(error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function saveReminderSettingsAction(raw: { offsets: number[]; remindOnlyUnconfirmed: boolean; sendCreationMessage: boolean }): Promise<Result> {
  const parsed = z
    .object({ offsets: z.array(z.number().int().min(15).max(10080)).max(4), remindOnlyUnconfirmed: z.boolean(), sendCreationMessage: z.boolean() })
    .safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Datos no válidos" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({
      reminder_offsets: [...new Set(parsed.data.offsets)].sort((a, b) => b - a),
      remind_only_unconfirmed: parsed.data.remindOnlyUnconfirmed,
      send_creation_message: parsed.data.sendCreationMessage,
    })
    .eq("id", 1);
  if (error) return err(error);
  revalidatePath("/ajustes");
  return { ok: true, data: undefined };
}

const serviceSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Nombre obligatorio").max(80),
  durationMinutes: z.number().int().min(5).max(600),
  price: z.number().min(0).max(100000).nullable(),
  color: z.string().min(1),
  active: z.boolean(),
});
export type ServiceInput = z.input<typeof serviceSchema>;

export async function saveServiceAction(raw: ServiceInput): Promise<Result<{ id: string }>> {
  const parsed = serviceSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  const s = parsed.data;
  const supabase = await createClient();
  const payload = { name: s.name, duration_minutes: s.durationMinutes, price_cents: s.price == null ? null : Math.round(s.price * 100), color: s.color, active: s.active };
  const q = s.id ? supabase.from("services").update(payload).eq("id", s.id).select("id").single() : supabase.from("services").insert(payload).select("id").single();
  const { data, error } = await q;
  if (error) return err(error);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function deleteServiceAction(id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("services").delete().eq("id", id);
  if (error) return err(error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/* ---------------- Google ---------------- */
async function requireStaff() {
  const p = await getCurrentProfile();
  if (!p) throw new Error("Sesión caducada");
  return p;
}

export async function disconnectGoogleAction(): Promise<Result> {
  try {
    await requireStaff();
    await disconnectGoogle(createAdminClient());
    revalidatePath("/ajustes");
    return { ok: true, data: undefined };
  } catch (e) {
    return err(e);
  }
}

export async function syncGoogleNowAction(): Promise<Result<{ processed: number }>> {
  try {
    await requireStaff();
    const admin = createAdminClient();
    const r = await syncFromGoogle(admin);
    await ensureWatchChannel(admin).catch(() => {});
    revalidatePath("/", "layout");
    return { ok: true, data: { processed: r.processed } };
  } catch (e) {
    return err(e);
  }
}

export async function listGoogleCalendarsAction(): Promise<Result<{ id: string; name: string; primary: boolean }[]>> {
  try {
    await requireStaff();
    return { ok: true, data: await listCalendars() };
  } catch (e) {
    return err(e);
  }
}

export async function setGoogleCalendarAction(calendarId: string): Promise<Result> {
  try {
    await requireStaff();
    const supabase = await createClient();
    const { error } = await supabase.from("settings").update({ google_calendar_id: calendarId }).eq("id", 1);
    if (error) throw error;
    const admin = createAdminClient();
    await admin.from("google_tokens").update({ sync_token: null }).eq("id", 1);
    await syncFromGoogle(admin).catch(() => {});
    await ensureWatchChannel(admin, true).catch(() => {});
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- WhatsApp ---------------- */
export async function sendTestWhatsAppAction(rawPhone: string): Promise<Result> {
  try {
    await requireStaff();
    if (!env.meta.configured()) return { ok: false, error: "WhatsApp no está configurado (faltan variables META_*)" };
    const phone = normalizePhone(rawPhone);
    if (!phone) return { ok: false, error: "Teléfono no válido" };
    await sendText({ to: phone, body: "✅ Prueba de conexión del panel de citas. Si lees esto, WhatsApp está bien configurado." });
    return { ok: true, data: undefined };
  } catch (e) {
    return err(e);
  }
}
