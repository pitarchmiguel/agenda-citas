import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarX2, Mail, MessageCircle, MessageSquareOff, Phone } from "lucide-react";
import { getClientDetail, getSettings } from "@/lib/data";
import { fmtAgo, fmtDate, fmtDateTime, fmtPhone, fmtTime } from "@/lib/format";
import { ClientAvatar } from "@/components/common/client-avatar";
import { EmptyState } from "@/components/common/empty-state";
import { ClientSheetButton } from "@/components/clientes/client-sheet-button";
import { NewAppointmentButton } from "@/components/agenda/new-appointment-button";
import { AppointmentRow } from "@/components/agenda/appointment-row";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/clientes/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const detail = await getClientDetail(id);
  return { title: detail?.client.full_name ?? "Cliente" };
}

export default async function ClientPage(props: PageProps<"/clientes/[id]">) {
  const { id } = await props.params;
  const [detail, settings] = await Promise.all([getClientDetail(id), getSettings()]);
  if (!detail) notFound();
  const { client, appointments, messages } = detail;
  const tz = settings.timezone;
  const now = new Date();

  const upcoming = appointments.filter((a) => new Date(a.starts_at) >= now && (a.status === "pending" || a.status === "confirmed")).reverse();
  const past = appointments.filter((a) => !(new Date(a.starts_at) >= now && (a.status === "pending" || a.status === "confirmed")));
  const completed = appointments.filter((a) => a.status === "completed").length;
  const noShows = appointments.filter((a) => a.status === "no_show").length;

  const withClient = (a: (typeof appointments)[number]) => ({ ...a, client, events: undefined });

  return (
    <div className="flex flex-col gap-5">
      <Link href="/clientes" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clientes
      </Link>

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-center gap-4">
          <ClientAvatar name={client.full_name} className="size-14 text-base" />
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-semibold tracking-tight md:text-2xl">{client.full_name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <a href={`tel:${client.phone}`} className="inline-flex items-center gap-1 hover:text-foreground">
                <Phone className="size-3.5" /> {fmtPhone(client.phone)}
              </a>
              <a href={`https://wa.me/${client.phone.replace("+", "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                <MessageCircle className="size-3.5 text-whatsapp" /> WhatsApp
              </a>
              {client.email && (
                <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Mail className="size-3.5" /> {client.email}
                </a>
              )}
              {!client.whatsapp_opt_in && (
                <Badge variant="outline" className="gap-1 text-status-pending">
                  <MessageSquareOff /> Sin avisos
                </Badge>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <ClientSheetButton client={client} variant="outline" />
          <NewAppointmentButton client={client} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Mini label="Citas" value={appointments.length} />
        <Mini label="Completadas" value={completed} />
        <Mini label="No presentado" value={noShows} tone={noShows > 0 ? "warn" : undefined} />
      </div>

      <Tabs defaultValue="citas">
        <TabsList className="w-full md:w-auto">
          <TabsTrigger value="citas" className="flex-1 md:flex-none">Citas</TabsTrigger>
          <TabsTrigger value="mensajes" className="flex-1 md:flex-none">Mensajes {messages.length > 0 && <span className="text-muted-foreground">({messages.length})</span>}</TabsTrigger>
          <TabsTrigger value="notas" className="flex-1 md:flex-none">Notas</TabsTrigger>
        </TabsList>

        <TabsContent value="citas" className="mt-4 flex flex-col gap-5">
          {appointments.length === 0 && <EmptyState icon={CalendarX2} title="Sin citas todavía" action={<NewAppointmentButton client={client} variant="outline" />} />}
          {upcoming.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-muted-foreground">Próximas</h3>
              {upcoming.map((a) => (
                <AppointmentRow key={a.id} a={withClient(a)} timezone={tz} showDate={fmtDate(a.starts_at, tz, "EEE d MMM")} />
              ))}
            </section>
          )}
          {past.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-muted-foreground">Historial</h3>
              <ol className="relative flex flex-col gap-3 border-l pl-4">
                {past.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute top-3 -left-[21px] size-2.5 rounded-full border-2 border-background bg-border" />
                    <AppointmentRow a={withClient(a)} timezone={tz} showDate={fmtDate(a.starts_at, tz, "d MMM yyyy")} />
                    {a.events && a.events.length > 0 && (
                      <ul className="mt-1 ml-14 flex flex-col gap-0.5 text-[11px] text-muted-foreground">
                        {[...a.events].sort((x, y) => x.created_at.localeCompare(y.created_at)).map((e) => (
                          <li key={e.id}>
                            {fmtDateTime(e.created_at, tz)} · {eventLabel(e.type, e.actor)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </TabsContent>

        <TabsContent value="mensajes" className="mt-4">
          {messages.length === 0 ? (
            <EmptyState icon={MessageCircle} title="Sin mensajes" description="Aquí verás los recordatorios enviados y las respuestas del cliente." />
          ) : (
            <div className="flex flex-col gap-2">
              {[...messages].reverse().map((m) => (
                <div key={m.id} className={cn("flex", m.direction === "out" ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-sm md:max-w-[65%]",
                      m.direction === "out" ? "rounded-br-md bg-[oklch(0.93_0.06_150)] text-[oklch(0.25_0.05_150)] dark:bg-[oklch(0.35_0.07_150)] dark:text-[oklch(0.95_0.03_150)]" : "rounded-bl-md border bg-card",
                    )}
                  >
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className={cn("mt-1 text-right text-[10px] opacity-70")}>
                      {m.template_name && <span>{m.template_name} · </span>}
                      {fmtDateTime(m.created_at, tz)}
                      {m.direction === "out" && <span> · {statusLabel(m.status)}</span>}
                    </p>
                    {m.error && <p className="mt-0.5 text-[10px] text-destructive">{m.error}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="notas" className="mt-4">
          <Card>
            <CardContent>
              {client.notes ? <p className="whitespace-pre-wrap text-sm">{client.notes}</p> : <p className="text-sm text-muted-foreground">Sin notas. Edita el cliente para añadirlas.</p>}
              <p className="mt-3 text-xs text-muted-foreground">Cliente desde {fmtDate(client.created_at, tz, "d MMM yyyy")} · actualizado {fmtAgo(client.updated_at)}</p>
            </CardContent>
          </Card>
          <div className="mt-3">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/clientes/${client.id}`}>Actualizar</Link>
            </Button>
          </div>
        </TabsContent>
      </Tabs>
      <span className="sr-only">{fmtTime(now, tz)}</span>
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: number; tone?: "warn" }) {
  return (
    <Card size="sm" className="gap-0.5 px-3.5 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("font-heading text-xl font-semibold tabular-nums", tone === "warn" && "text-status-noshow")}>{value}</p>
    </Card>
  );
}

function eventLabel(type: string, actor: string) {
  const who = actor === "client" ? "el cliente" : actor === "staff" ? "el equipo" : "el sistema";
  const map: Record<string, string> = {
    created: `Creada por ${who}`,
    confirmed: `Confirmada por ${who}`,
    rescheduled: `Movida por ${who}`,
    cancelled: `Cancelada por ${who}`,
    completed: "Completada",
    no_show: "No se presentó",
    reminder_sent: "Recordatorio enviado por WhatsApp",
    note: "Actualizada",
  };
  return map[type] ?? type;
}

function statusLabel(s: string) {
  const map: Record<string, string> = { sent: "enviado", delivered: "entregado", read: "leído", failed: "fallido" };
  return map[s] ?? s;
}
