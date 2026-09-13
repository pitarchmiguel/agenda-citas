import type { Metadata } from "next";
import { addDays, endOfMonth, getISODay, startOfMonth, subDays } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { getAppointmentsInRange, getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { toDateKey, zonedToUtc } from "@/lib/format";
import { AgendaView, type AgendaViewMode } from "@/components/agenda/agenda-view";

export const metadata: Metadata = { title: "Agenda" };
export const dynamic = "force-dynamic";

export default async function AgendaPage(props: PageProps<"/agenda">) {
  const sp = await props.searchParams;
  const settings = await getSettings();
  const tz = settings.timezone;
  const dateKey = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : toDateKey(new Date(), tz);
  const view: AgendaViewMode = sp.v === "day" || sp.v === "week" || sp.v === "month" ? sp.v : "week";

  // Semana (lunes-domingo) que contiene el día
  const noon = zonedToUtc(dateKey, "12:00", tz);
  const local = toZonedTime(noon, tz);
  const weekStartKey = toDateKey(subDays(noon, getISODay(local) - 1), tz);

  // Cuadrícula mensual: de lunes de la primera semana a domingo de la última
  const monthStart = startOfMonth(local);
  const monthEnd = endOfMonth(local);
  const gridStartKey = toDateKey(zonedToUtc(toDateKey(subDays(monthStart, getISODay(monthStart) - 1), tz), "12:00", tz), tz);
  const gridEndKey = toDateKey(zonedToUtc(toDateKey(addDays(monthEnd, 7 - getISODay(monthEnd)), tz), "12:00", tz), tz);

  // Un solo rango que cubre semana y mes
  const from = zonedToUtc(gridStartKey < weekStartKey ? gridStartKey : weekStartKey, "00:00", tz);
  const weekEnd = addDays(zonedToUtc(weekStartKey, "00:00", tz), 7);
  const gridEnd = addDays(zonedToUtc(gridEndKey, "00:00", tz), 1);
  const to = gridEnd > weekEnd ? gridEnd : weekEnd;

  const supabase = await createClient();
  const [appointments, blocks] = await Promise.all([
    getAppointmentsInRange(from, to),
    supabase.from("blocked_slots").select("*").lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString()).order("starts_at"),
  ]);

  return (
    <AgendaView
      dateKey={dateKey}
      view={view}
      weekStartKey={weekStartKey}
      gridStartKey={gridStartKey}
      timezone={tz}
      appointments={appointments}
      blocks={blocks.data ?? []}
      openingHours={settings.opening_hours}
    />
  );
}
