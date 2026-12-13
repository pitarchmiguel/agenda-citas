import "server-only";
import { addHours } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { env } from "@/lib/env";
import { newPublicToken } from "@/lib/tokens";
import { fmtDate, fmtTime } from "@/lib/format";
import { loadAppointment, loadSettings, setAppointmentStatus } from "@/lib/appointments";
import { fromWaNumber, markAsRead } from "./client";
import { replyText } from "./notify";

type Db = SupabaseClient<Database>;

type WebhookMessage = {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  button?: { payload: string; text: string };
  interactive?: { type: string; button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
};
type WebhookStatus = { id: string; status: string; timestamp: string; errors?: { title?: string; message?: string }[] };
type WebhookBody = {
  object?: string;
  entry?: { changes?: { field?: string; value?: { messages?: WebhookMessage[]; statuses?: WebhookStatus[] } }[] }[];
};

export async function handleWebhook(db: Db, body: WebhookBody) {
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;
      for (const s of value.statuses ?? []) await handleStatus(db, s);
      for (const m of value.messages ?? []) await handleMessage(db, m);
    }
  }
}

async function handleStatus(db: Db, s: WebhookStatus) {
  const at = new Date(Number(s.timestamp) * 1000 || Date.now()).toISOString();
  const patch: Database["public"]["Tables"]["messages"]["Update"] = {};
  // Los estados pueden llegar desordenados: no retroceder de "read" a "delivered"
  const { data: current } = await db.from("messages").select("status").eq("wa_message_id", s.id).maybeSingle();
  const rank: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 };
  if ((rank[s.status] ?? 0) >= (rank[current?.status ?? ""] ?? 0)) patch.status = s.status;
  if (s.status === "delivered") patch.delivered_at = at;
  if (s.status === "read") {
    patch.read_at = at;
    patch.delivered_at = patch.delivered_at ?? at;
  }
  if (s.status === "failed") patch.error = s.errors?.map((e) => e.message ?? e.title).filter(Boolean).join("; ") || "failed";
  await db.from("messages").update(patch).eq("wa_message_id", s.id);
}

async function handleMessage(db: Db, m: WebhookMessage) {
  // Idempotencia: Meta puede reenviar el mismo mensaje
  const { data: dup } = await db.from("messages").select("id").eq("wa_message_id", m.id).maybeSingle();
  if (dup) return;

  const phone = fromWaNumber(m.from);
  const { data: client } = await db.from("clients").select("*").eq("phone", phone).maybeSingle();

  const payload = m.button?.payload ?? m.interactive?.button_reply?.id ?? null;
  const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? `[${m.type}]`;

  const match = payload?.match(/^(CONFIRM|RESCHEDULE|CANCEL):([0-9a-f-]{36})$/);
  const appointmentId = match?.[2] ?? null;

  await db.from("messages").insert({
    client_id: client?.id ?? null,
    appointment_id: appointmentId,
    direction: "in",
    wa_message_id: m.id,
    body: text,
    status: "received",
  });
  void markAsRead(m.id);

  if (!match || !appointmentId) return; // Texto libre: queda en el historial para el equipo

  const action = match[1];
  const appt = await loadAppointment(db, appointmentId).catch(() => null);
  if (!appt || appt.client_id !== client?.id) {
    await replyText(db, null, client?.id ?? null, phone, "No encontramos esa cita. Escríbenos y te ayudamos.");
    return;
  }
  const settings = await loadSettings(db);
  const when = `${fmtDate(appt.starts_at, settings.timezone, "EEEE d 'de' MMMM")} a las ${fmtTime(appt.starts_at, settings.timezone)}`;

  if (appt.status === "cancelled") {
    await replyText(db, appt, client.id, phone, `Esa cita ya estaba cancelada. Si quieres otra fecha, escríbenos.`);
    return;
  }
  if (appt.status !== "pending" && appt.status !== "confirmed") return;

  if (action === "CONFIRM") {
    if (appt.status !== "confirmed") await setAppointmentStatus(db, appt.id, "confirmed", { actor: "client" });
    await replyText(db, appt, client.id, phone, `¡Perfecto! Tu cita queda confirmada para el ${when}. Hasta pronto 👋`);
    return;
  }

  if (action === "CANCEL") {
    await setAppointmentStatus(db, appt.id, "cancelled", { actor: "client", notify: false });
    await replyText(db, appt, client.id, phone, `Hemos cancelado tu cita del ${when}. Cuando quieras otra, escríbenos o pídela por aquí.`);
    return;
  }

  if (action === "RESCHEDULE") {
    const { token, hash } = newPublicToken();
    await db.from("reschedule_tokens").insert({ appointment_id: appt.id, token_hash: hash, expires_at: addHours(new Date(), 48).toISOString() });
    const link = `${env.appUrl()}/r/${token}`;
    await replyText(db, appt, client.id, phone, `Sin problema. Elige otra fecha y hora aquí (enlace válido 48 h):\n${link}`);
  }
}
