import type { Metadata } from "next";
import { addDays } from "date-fns";
import { CalendarPlus, CheckCircle2, Clock, Inbox, MessageCircleWarning, Users } from "lucide-react";
import { getAppointmentsInRange, getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, toDateKey, ucfirst, zonedToUtc } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { AppointmentRow } from "@/components/agenda/appointment-row";
import { NewAppointmentButton } from "@/components/agenda/new-appointment-button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Hoy" };
export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const settings = await getSettings();
  const tz = settings.timezone;
  const todayKey = toDateKey(new Date(), tz);
  const dayStart = zonedToUtc(todayKey, "00:00", tz);
  const tomorrowStart = addDays(dayStart, 1);
  const weekEnd = addDays(dayStart, 7);

  const supabase = await createClient();
  const [appointments, failedReminders, clientsCount] = await Promise.all([
    getAppointmentsInRange(dayStart, weekEnd),
    supabase.from("reminders").select("id", { count: "exact", head: true }).eq("status", "failed").gte("send_at", addDays(new Date(), -2).toISOString()),
    supabase.from("clients").select("id", { count: "exact", head: true }),
  ]);

  const today = appointments.filter((a) => new Date(a.starts_at) < tomorrowStart);
  const tomorrow = appointments.filter((a) => new Date(a.starts_at) >= tomorrowStart && new Date(a.starts_at) < addDays(tomorrowStart, 1));
  const active = today.filter((a) => a.status === "pending" || a.status === "confirmed");
  const confirmed = active.filter((a) => a.status === "confirmed").length;
  const week = appointments.filter((a) => a.status === "pending" || a.status === "confirmed").length;
  const now = new Date();
  const next = active.find((a) => new Date(a.ends_at) > now);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Hoy"
        description={ucfirst(fmtDate(new Date(), tz, "EEEE, d 'de' MMMM"))}
        actions={<NewAppointmentButton dateKey={todayKey} className="hidden md:inline-flex" />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Clock} label="Citas hoy" value={active.length} hint={next ? `Siguiente a las ${fmtDate(next.starts_at, tz, "HH:mm")}` : "Nada pendiente"} />
        <Stat icon={CheckCircle2} label="Confirmadas" value={`${confirmed}/${active.length}`} hint={active.length - confirmed > 0 ? `${active.length - confirmed} sin confirmar` : "Todas confirmadas"} />
        <Stat icon={CalendarPlus} label="Próximos 7 días" value={week} hint="Citas activas" />
        <Stat
          icon={failedReminders.count ? MessageCircleWarning : Users}
          label={failedReminders.count ? "Avisos fallidos" : "Clientes"}
          value={failedReminders.count ? failedReminders.count : (clientsCount.count ?? 0)}
          hint={failedReminders.count ? "Revisa la conexión de WhatsApp" : "En tu base de datos"}
          tone={failedReminders.count ? "warn" : undefined}
        />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Agenda de hoy</h2>
        {today.length === 0 ? (
          <EmptyState icon={Inbox} title="Sin citas hoy" description="Añade una cita o disfruta del día tranquilo." action={<NewAppointmentButton dateKey={todayKey} variant="outline" />} />
        ) : (
          <div className="flex flex-col gap-2">
            {today.map((a) => (
              <AppointmentRow key={a.id} a={a} timezone={tz} />
            ))}
          </div>
        )}
      </section>

      {tomorrow.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Mañana · {tomorrow.length} {tomorrow.length === 1 ? "cita" : "citas"}</h2>
          <div className="flex flex-col gap-2">
            {tomorrow.map((a) => (
              <AppointmentRow key={a.id} a={a} timezone={tz} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, hint, tone }: { icon: React.ElementType; label: string; value: React.ReactNode; hint?: string; tone?: "warn" }) {
  return (
    <Card size="sm" className="gap-1 px-3.5 py-3">
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium">{label}</span>
        <Icon className={cn("size-4", tone === "warn" && "text-status-pending")} />
      </div>
      <p className="font-heading text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
    </Card>
  );
}
