"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Calendar, CheckCircle2, Copy, Loader2, MessageCircle, RefreshCw, Unplug, XCircle } from "lucide-react";
import { disconnectGoogleAction, listGoogleCalendarsAction, sendTestWhatsAppAction, setGoogleCalendarAction, syncGoogleNowAction } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { fmtAgo } from "@/lib/format";

export type IntegrationsProps = {
  google: { configured: boolean; connection: { account_email: string | null; channel_expires_at: string | null; updated_at: string; synced: boolean } | null; calendarId: string; appUrl: string };
  whatsapp: { configured: boolean; phoneNumberId: string | null; webhookUrl: string };
  flash?: string;
};

export function Integrations({ google, whatsapp, flash }: IntegrationsProps) {
  useEffect(() => {
    if (flash === "ok") toast.success("Google Calendar conectado");
    if (flash === "error") toast.error("No se pudo conectar con Google");
    if (flash === "denied") toast.error("Has cancelado el acceso a Google");
  }, [flash]);

  return (
    <div className="flex flex-col gap-4">
      <GoogleCard {...google} />
      <WhatsAppCard {...whatsapp} />
    </div>
  );
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant="outline" className={ok ? "gap-1 text-status-confirmed" : "gap-1 text-muted-foreground"}>
      {ok ? <CheckCircle2 /> : <XCircle />} {label}
    </Badge>
  );
}

function GoogleCard({ configured, connection, calendarId, appUrl }: IntegrationsProps["google"]) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [calendars, setCalendars] = useState<{ id: string; name: string; primary: boolean }[] | null>(null);
  const connected = Boolean(connection);

  useEffect(() => {
    if (connected) listGoogleCalendarsAction().then((r) => r.ok && setCalendars(r.data));
  }, [connected]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="size-4" /> Google Calendar
        </CardTitle>
        <CardDescription>Las citas se copian a tu calendario y los eventos que crees en Google bloquean huecos.</CardDescription>
        <CardAction>
          <StatusBadge ok={connected} label={connected ? "Conectado" : "Sin conectar"} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!configured ? (
          <p className="text-sm text-muted-foreground">Faltan las variables GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET. Consulta el README para crearlas.</p>
        ) : !connected ? (
          <Button asChild className="w-fit">
            <a href="/api/google/oauth">Conectar con Google</a>
          </Button>
        ) : (
          <>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <Info label="Cuenta">{connection!.account_email ?? "—"}</Info>
              <Info label="Última sincronización">{fmtAgo(connection!.updated_at)}</Info>
              <Info label="Notificaciones push">
                {connection!.channel_expires_at ? (
                  <span className="text-status-confirmed">Activas</span>
                ) : appUrl.startsWith("https://") ? (
                  <span className="text-status-pending">Pendientes de registrar</span>
                ) : (
                  <span className="text-muted-foreground">Requieren HTTPS (en producción)</span>
                )}
              </Info>
              <Info label="Calendario">
                {calendars ? (
                  <Select value={calendarId} onValueChange={(v) => start(async () => {
                    const r = await setGoogleCalendarAction(v);
                    if (!r.ok) toast.error(r.error); else { toast.success("Calendario actualizado"); router.refresh(); }
                  })}>
                    <SelectTrigger className="h-8 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {calendars.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}{c.primary ? " (principal)" : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  calendarId
                )}
              </Info>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={pending} onClick={() => start(async () => {
                const r = await syncGoogleNowAction();
                if (!r.ok) toast.error(r.error); else { toast.success(`Sincronizado (${r.data.processed} cambios)`); router.refresh(); }
              })}>
                {pending ? <Loader2 className="animate-spin" /> : <RefreshCw data-icon="inline-start" />} Sincronizar ahora
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" className="text-destructive"><Unplug data-icon="inline-start" /> Desconectar</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Desconectar Google Calendar?</AlertDialogTitle>
                    <AlertDialogDescription>Las citas dejarán de sincronizarse. Los eventos ya creados en Google no se borran.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Volver</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => start(async () => {
                      const r = await disconnectGoogleAction();
                      if (!r.ok) toast.error(r.error); else { toast.success("Google desconectado"); router.refresh(); }
                    })}>Desconectar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function WhatsAppCard({ configured, phoneNumberId, webhookUrl }: IntegrationsProps["whatsapp"]) {
  const [pending, start] = useTransition();
  const [phone, setPhone] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageCircle className="size-4 text-whatsapp" /> WhatsApp Business (Meta)
        </CardTitle>
        <CardDescription>Envía recordatorios y recibe las respuestas de los clientes.</CardDescription>
        <CardAction>
          <StatusBadge ok={configured} label={configured ? "Configurado" : "Sin configurar"} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {!configured && <p className="text-muted-foreground">Faltan variables META_*. El panel funciona igualmente; los mensajes quedarán registrados como fallidos hasta que se configure.</p>}
        <Info label="Número (Phone Number ID)">{phoneNumberId ?? "—"}</Info>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">URL del webhook (pégala en Meta for Developers → WhatsApp → Configuración)</p>
          <div className="flex gap-2">
            <Input readOnly value={webhookUrl} className="font-mono text-xs" />
            <Button variant="outline" size="icon" aria-label="Copiar" onClick={() => navigator.clipboard.writeText(webhookUrl).then(() => toast.success("Copiado"))}>
              <Copy />
            </Button>
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Enviar mensaje de prueba</p>
          <div className="flex gap-2">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="600 111 222" inputMode="tel" />
            <Button disabled={!configured || pending || phone.length < 9} onClick={() => start(async () => {
              const r = await sendTestWhatsAppAction(phone);
              if (!r.ok) toast.error(r.error); else toast.success("Mensaje enviado");
            })}>
              {pending && <Loader2 className="animate-spin" />} Enviar
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Con el número de pruebas de Meta solo funciona con destinatarios añadidos a la lista de prueba.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-0.5 font-medium">{children}</div>
    </div>
  );
}
