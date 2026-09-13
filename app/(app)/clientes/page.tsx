import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Users } from "lucide-react";
import { getClientStats, getSettings, searchClients } from "@/lib/data";
import { fmtDateShort, fmtPhone, fmtRelativeDay, fmtTime, ucfirst } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ClientAvatar } from "@/components/common/client-avatar";
import { ClientSearch } from "@/components/clientes/client-search";
import { ClientSheetButton } from "@/components/clientes/client-sheet-button";

export const metadata: Metadata = { title: "Clientes" };
export const dynamic = "force-dynamic";

export default async function ClientsPage(props: PageProps<"/clientes">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const [clients, settings] = await Promise.all([searchClients(q, 200), getSettings()]);
  const stats = await getClientStats(clients.map((c) => c.id));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Clientes" description={`${clients.length} ${clients.length === 1 ? "cliente" : "clientes"}${q ? ` para “${q}”` : ""}`} actions={<ClientSheetButton />} />
      <Suspense>
        <ClientSearch />
      </Suspense>

      {clients.length === 0 ? (
        <EmptyState icon={Users} title={q ? "Sin resultados" : "Todavía no hay clientes"} description={q ? "Prueba con otro nombre o teléfono." : "Los clientes se crean aquí o directamente al agendar una cita."} action={!q && <ClientSheetButton variant="outline" />} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {clients.map((c) => {
            const s = stats.get(c.id);
            return (
              <li key={c.id}>
                <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/60 md:px-4">
                  <ClientAvatar name={c.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">{fmtPhone(c.phone)}</p>
                  </div>
                  <div className="hidden text-right text-xs text-muted-foreground sm:block">
                    {s?.next ? (
                      <p>
                        <span className="font-medium text-foreground">Próxima:</span> {ucfirst(fmtRelativeDay(s.next, settings.timezone))} {fmtTime(s.next, settings.timezone)}
                      </p>
                    ) : s?.last ? (
                      <p>Última visita {fmtDateShort(s.last, settings.timezone)}</p>
                    ) : (
                      <p>Sin citas</p>
                    )}
                    {s && s.total > 0 && <p>{s.total} {s.total === 1 ? "cita" : "citas"}</p>}
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
