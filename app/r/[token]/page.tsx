import type { Metadata } from "next";
import { CalendarX2, Link2Off } from "lucide-react";
import { resolveRescheduleToken } from "@/app/actions/public";
import { RescheduleFlow } from "./reschedule-flow";

export const metadata: Metadata = { title: "Cambiar cita", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ReschedulePage(props: PageProps<"/r/[token]">) {
  const { token } = await props.params;
  const resolved = await resolveRescheduleToken(token);

  if ("error" in resolved) {
    const copy = {
      invalid: { title: "Enlace no válido", text: "Este enlace no existe. Responde al mensaje de WhatsApp para pedir uno nuevo." },
      used: { title: "Enlace ya utilizado", text: "Este cambio ya se aplicó. Si necesitas otro, responde al WhatsApp con «Cambiar»." },
      expired: { title: "Enlace caducado", text: "Los enlaces duran 48 horas. Responde al WhatsApp para recibir otro." },
      inactive: { title: "Cita no disponible", text: "Esta cita ya no está activa. Escríbenos por WhatsApp si quieres una nueva." },
    }[resolved.error as "invalid" | "used" | "expired" | "inactive"];
    return (
      <Shell>
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            {resolved.error === "inactive" ? <CalendarX2 className="size-6" /> : <Link2Off className="size-6" />}
          </div>
          <h1 className="font-heading text-lg font-semibold">{copy.title}</h1>
          <p className="max-w-xs text-sm text-muted-foreground">{copy.text}</p>
        </div>
      </Shell>
    );
  }

  const { appointment, settings } = resolved;
  return (
    <Shell businessName={settings.business_name}>
      <RescheduleFlow
        token={token}
        businessName={settings.business_name}
        timezone={settings.timezone}
        appointment={{
          id: appointment.id,
          starts_at: appointment.starts_at,
          ends_at: appointment.ends_at,
          clientName: appointment.client?.full_name.split(" ")[0] ?? "",
          serviceName: appointment.service?.name ?? null,
        }}
      />
    </Shell>
  );
}

function Shell({ children, businessName }: { children: React.ReactNode; businessName?: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-background px-4 py-6 md:justify-center">
      <div className="w-full max-w-md">
        {businessName && <p className="mb-3 text-center text-xs font-medium tracking-wide text-muted-foreground uppercase">{businessName}</p>}
        <div className="rounded-2xl border bg-card p-5 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
