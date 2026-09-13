import type { Metadata } from "next";
import Link from "next/link";
import { getServices, getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/common/page-header";
import { BusinessForm } from "@/components/ajustes/business-form";
import { ServicesManager } from "@/components/ajustes/services-manager";
import { RemindersForm } from "@/components/ajustes/reminders-form";
import { Integrations } from "@/components/ajustes/integrations";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Ajustes" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "negocio", label: "Negocio y horario" },
  { id: "servicios", label: "Servicios" },
  { id: "recordatorios", label: "Recordatorios" },
  { id: "integraciones", label: "Integraciones" },
] as const;

export default async function SettingsPage(props: PageProps<"/ajustes">) {
  const sp = await props.searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as (typeof TABS)[number]["id"]) : "negocio";
  const [settings, services, supabase] = await Promise.all([getSettings(), getServices(false), createClient()]);
  const { data: connection } = await supabase.from("google_connection").select("*").maybeSingle();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Ajustes" description="Configura el negocio, los servicios y las integraciones." />
      <nav className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/ajustes?tab=${t.id}`}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "negocio" && <BusinessForm settings={settings} />}
      {tab === "servicios" && <ServicesManager services={services} />}
      {tab === "recordatorios" && <RemindersForm settings={settings} />}
      {tab === "integraciones" && (
        <Integrations
          flash={typeof sp.google === "string" ? sp.google : undefined}
          google={{ configured: env.google.configured(), connection: connection ?? null, calendarId: settings.google_calendar_id, appUrl: env.appUrl() }}
          whatsapp={{ configured: env.meta.configured(), phoneNumberId: process.env.META_PHONE_NUMBER_ID ?? null, webhookUrl: `${env.appUrl()}/api/whatsapp/webhook` }}
        />
      )}
    </div>
  );
}
