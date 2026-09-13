import "server-only";
import { subMinutes } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Settings } from "@/lib/supabase/database.types";
import { sendReminder } from "@/lib/whatsapp/notify";

type Db = SupabaseClient<Database>;

/** Recalcula los recordatorios pendientes de una cita según los ajustes. */
export async function scheduleReminders(db: Db, appointmentId: string, startsAt: Date, settings: Settings) {
  await db.from("reminders").delete().eq("appointment_id", appointmentId).in("status", ["pending", "skipped", "failed"]);
  const now = new Date();
  const rows = settings.reminder_offsets
    .map((offset) => ({ appointment_id: appointmentId, offset_minutes: offset, send_at: subMinutes(startsAt, offset) }))
    .filter((r) => r.send_at > now)
    .map((r) => ({ ...r, send_at: r.send_at.toISOString() }));
  if (rows.length === 0) return;
  const { error } = await db.from("reminders").upsert(rows, { onConflict: "appointment_id,offset_minutes", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function skipPendingReminders(db: Db, appointmentId: string) {
  await db.from("reminders").update({ status: "skipped" }).eq("appointment_id", appointmentId).eq("status", "pending");
}

/** Procesa recordatorios vencidos. Pensado para el cron; usa el cliente admin. */
export async function processDueReminders(db: Db, batchSize = 50) {
  const { data: due, error } = await db.rpc("claim_due_reminders", { batch_size: batchSize });
  if (error) throw new Error(error.message);
  if (!due || due.length === 0) return { claimed: 0, sent: 0, skipped: 0, failed: 0 };

  const settings = await db.from("settings").select("*").eq("id", 1).single();
  if (settings.error) throw new Error(settings.error.message);

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const reminder of due) {
    const { data: appt } = await db
      .from("appointments")
      .select("*, client:clients(*), service:services(*)")
      .eq("id", reminder.appointment_id)
      .single();

    const shouldSkip =
      !appt ||
      !appt.client ||
      !appt.client.whatsapp_opt_in ||
      !["pending", "confirmed"].includes(appt.status) ||
      new Date(appt.starts_at) < new Date() ||
      (settings.data.remind_only_unconfirmed && appt.status === "confirmed" && reminder.offset_minutes < 1440);

    if (shouldSkip) {
      await db.from("reminders").update({ status: "skipped" }).eq("id", reminder.id);
      skipped++;
      continue;
    }

    try {
      const waId = await sendReminder(db, appt, reminder.offset_minutes, settings.data);
      await db
        .from("reminders")
        .update({ status: "sent", sent_at: new Date().toISOString(), wa_message_id: waId })
        .eq("id", reminder.id);
      await db.from("appointment_events").insert({
        appointment_id: appt.id,
        type: "reminder_sent",
        actor: "system",
        payload: { offset_minutes: reminder.offset_minutes, wa_message_id: waId },
      });
      sent++;
    } catch (e) {
      failed++;
      await db
        .from("reminders")
        .update({ status: "failed", error: e instanceof Error ? e.message : String(e) })
        .eq("id", reminder.id);
    }
  }
  return { claimed: due.length, sent, skipped, failed };
}
