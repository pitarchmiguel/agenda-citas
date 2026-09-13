import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Settings } from "@/lib/supabase/database.types";
import { env } from "@/lib/env";
import { fmtDate, fmtTime } from "@/lib/format";
import { sendTemplate, sendText } from "./client";
import { buildComponents, TEMPLATES, type TemplateKey, type TemplateVars } from "./templates";

type Db = SupabaseClient<Database>;
type Appt = Database["public"]["Tables"]["appointments"]["Row"] & {
  client: Database["public"]["Tables"]["clients"]["Row"] | null;
  service: Database["public"]["Tables"]["services"]["Row"] | null;
};

export function templateVars(a: Appt, settings: Settings): TemplateVars {
  return {
    nombre: a.client?.full_name.split(" ")[0] ?? "",
    servicio: a.service?.name ?? "tu cita",
    fecha: fmtDate(a.starts_at, settings.timezone, "EEEE d 'de' MMMM"),
    hora: fmtTime(a.starts_at, settings.timezone),
    negocio: settings.business_name,
  };
}

async function recordOutgoing(db: Db, a: Appt, template: string | null, body: string, waId: string | null, error?: string) {
  await db.from("messages").insert({
    client_id: a.client_id,
    appointment_id: a.id,
    direction: "out",
    wa_message_id: waId,
    template_name: template,
    body,
    status: error ? "failed" : "sent",
    error: error ?? null,
  });
}

/** Envía una plantilla asociada a una cita y la registra en el historial. */
export async function sendAppointmentTemplate(db: Db, a: Appt, key: TemplateKey, settings: Settings) {
  if (!a.client) throw new Error("La cita no tiene cliente");
  if (!a.client.whatsapp_opt_in) throw new Error("El cliente no acepta mensajes de WhatsApp");
  const vars = templateVars(a, settings);
  const body = TEMPLATES[key].body(vars);
  if (!env.meta.configured()) {
    await recordOutgoing(db, a, key, body, null, "WhatsApp no configurado");
    throw new Error("WhatsApp no está configurado");
  }
  try {
    const waId = await sendTemplate({ to: a.client.phone, name: key, components: buildComponents(key, vars, a.id) });
    await recordOutgoing(db, a, key, body, waId);
    return waId;
  } catch (e) {
    await recordOutgoing(db, a, key, body, null, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** Notificación de ciclo de vida (creada, reprogramada, cancelada). No lanza errores. */
export async function notifyAppointment(db: Db, a: Appt, key: Extract<TemplateKey, `cita_${string}`>, settings: Settings) {
  try {
    await sendAppointmentTemplate(db, a, key, settings);
  } catch (e) {
    console.warn(`[whatsapp] no se pudo enviar ${key}:`, e instanceof Error ? e.message : e);
  }
}

export async function sendReminder(db: Db, a: Appt, offsetMinutes: number, settings: Settings) {
  const key: TemplateKey = offsetMinutes >= 1440 ? "recordatorio_24h" : "recordatorio_2h";
  return sendAppointmentTemplate(db, a, key, settings);
}

/** Respuesta de texto libre (ventana de 24 h abierta por el cliente). */
export async function replyText(db: Db, a: Appt | null, clientId: string | null, to: string, body: string) {
  try {
    const waId = await sendText({ to, body, previewUrl: true });
    await db.from("messages").insert({ client_id: clientId, appointment_id: a?.id ?? null, direction: "out", wa_message_id: waId, body, status: "sent" });
  } catch (e) {
    await db.from("messages").insert({
      client_id: clientId,
      appointment_id: a?.id ?? null,
      direction: "out",
      body,
      status: "failed",
      error: e instanceof Error ? e.message : String(e),
    });
  }
}
