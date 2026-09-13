"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtDate, fmtTime } from "@/lib/format";

/**
 * Mantiene el panel al día sin recargar: escucha cambios en Supabase y refresca
 * los datos del servidor. Además avisa cuando un cliente actúa desde WhatsApp.
 */
export function RealtimeRefresh({ timezone }: { timezone: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    const describeAppointment = async (appointmentId: string) => {
      const { data, error } = await supabase.from("appointments").select("starts_at, client:clients(full_name)").eq("id", appointmentId).maybeSingle();
      if (error) console.warn("[realtime] no se pudo leer la cita", error.message);
      if (!data) return null;
      const name = data.client?.full_name?.split(" ")[0] ?? "Un cliente";
      const when = `${fmtDate(data.starts_at, timezone, "EEE d")} · ${fmtTime(data.starts_at, timezone)}`;
      return { name, when };
    };

    const channel = supabase
      .channel("panel-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "blocked_slots" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "clients" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, async (payload) => {
        refresh();
        if (payload.eventType !== "INSERT") return;
        const m = payload.new as { direction: string; body: string | null; client_id: string | null };
        if (m.direction !== "in" || !m.client_id) return;
        const { data: client } = await supabase.from("clients").select("full_name").eq("id", m.client_id).maybeSingle();
        toast.info(`WhatsApp de ${client?.full_name?.split(" ")[0] ?? "un cliente"}`, { description: m.body ?? "", duration: 6000 });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "appointment_events" }, async (payload) => {
        refresh();
        const e = payload.new as { type: string; actor: string; appointment_id: string };
        if (e.actor !== "client") return;
        const info = await describeAppointment(e.appointment_id);
        if (!info) return;
        if (e.type === "confirmed") toast.success(`${info.name} ha confirmado su cita`, { description: info.when, duration: 8000 });
        else if (e.type === "cancelled") toast.warning(`${info.name} ha cancelado su cita`, { description: info.when, duration: 8000 });
        else if (e.type === "rescheduled") toast.info(`${info.name} ha cambiado su cita`, { description: `Nueva hora: ${info.when}`, duration: 8000 });
      })
      .subscribe((status, err) => {
        if (status === "SUBSCRIBED") console.debug("[realtime] conectado");
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") console.warn("[realtime] sin conexión", err?.message ?? status);
      });

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [router, timezone]);

  return null;
}
