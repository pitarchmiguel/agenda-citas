import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Settings } from "@/lib/supabase/database.types";
import { env } from "@/lib/env";
import { fmtDate, fmtTime } from "@/lib/format";
import { sendTemplate, sendText, WhatsAppError } from "./client";
import { BUTTON_PAYLOAD, buildComponents, TEMPLATES, type TemplateKey, type TemplateVars } from "./templates";

/**
 * Plantilla de respaldo mientras Meta aprueba las propias: una plantilla ya aprobada con
 * tres botones (confirmar / cambiar / cancelar) y variables nombre, fecha, hora.
 * Se activa con META_FALLBACK_TEMPLATE (p. ej. "recordatorio_cita") y META_FALLBACK_TEMPLATE_LANG.
 */
const FALLBACK_KEYS: TemplateKey[] = ["recordatorio_24h", "cita_creada", "cita_reprogramada"];

function fallbackTemplate() {
  const name = process.env.META_FALLBACK_TEMPLATE;
  return name ? { name, language: process.env.META_FALLBACK_TEMPLATE_LANG ?? "es_ES" } : null;
}

function isMissingTemplate(e: unknown) {
  return e instanceof WhatsAppError && (e.code === 132001 || /does not exist/i.test(e.message));
}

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
    const fallback = fallbackTemplate();
    if (fallback && FALLBACK_KEYS.includes(key) && isMissingTemplate(e)) {
      const fbBody = `Hola ${vars.nombre}, te recordamos tu cita el ${vars.fecha} a las ${vars.hora}. ¿Puedes asistir?`;
      try {
        const waId = await sendTemplate({
          to: a.client.phone,
          name: fallback.name,
          language: fallback.language,
          components: [
            { type: "body", parameters: [vars.nombre, vars.fecha, vars.hora].map((text) => ({ type: "text", text })) },
            { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: BUTTON_PAYLOAD.confirm(a.id) }] },
            { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: BUTTON_PAYLOAD.reschedule(a.id) }] },
            { type: "button", sub_type: "quick_reply", index: "2", parameters: [{ type: "payload", payload: BUTTON_PAYLOAD.cancel(a.id) }] },
          ],
        });
        await recordOutgoing(db, a, fallback.name, fbBody, waId);
        return waId;
      } catch (e2) {
        await recordOutgoing(db, a, fallback.name, fbBody, null, e2 instanceof Error ? e2.message : String(e2));
        throw e2;
      }
    }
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
