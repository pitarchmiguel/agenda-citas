# Agenda · Panel de citas con recordatorios por WhatsApp

Panel para un negocio: agenda, clientes con historial, recordatorios automáticos por WhatsApp (Meta Cloud API) con botones **Confirmar / Cambiar / Cancelar**, y sincronización bidireccional con Google Calendar.

**Stack:** Next.js 16 (App Router) · Tailwind v4 + shadcn/ui · Supabase (Postgres, Auth, RLS) · Meta WhatsApp Cloud API · Google Calendar API · Vercel (Cron).

## Capturas

| Hoy | Agenda |
| --- | --- |
| ![Hoy](docs/screenshots/01-hoy.jpg) | ![Agenda](docs/screenshots/02-agenda.jpg) |

| Clientes | Ficha de cliente |
| --- | --- |
| ![Clientes](docs/screenshots/03-clientes.jpg) | ![Ficha de cliente](docs/screenshots/04-cliente-detalle.jpg) |

| Ajustes |
| --- |
| ![Ajustes](docs/screenshots/05-ajustes.jpg) |

**Móvil**

| Hoy | Agenda | Clientes |
| --- | --- | --- |
| <img src="docs/screenshots/06-movil-hoy.jpg" width="260" alt="Hoy en móvil"> | <img src="docs/screenshots/07-movil-agenda.jpg" width="260" alt="Agenda en móvil"> | <img src="docs/screenshots/08-movil-clientes.jpg" width="260" alt="Clientes en móvil"> |

---

## 1. Puesta en marcha local

```bash
pnpm install
cp .env.example .env.local   # rellena las variables (ver abajo)
pnpm dev
```

Genera los secretos:

```bash
openssl rand -base64 32   # TOKENS_SECRET
openssl rand -hex 24      # CRON_SECRET
```

## 2. Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) y copia `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API).
2. Ejecuta `supabase/migrations/0001_init.sql` en el **SQL Editor** (o `supabase db push` con la CLI).
3. En **Authentication → Providers → Email** activa email/contraseña. Crea el primer usuario en **Authentication → Users → Add user** (el primer usuario es `owner`).
4. En **Authentication → URL Configuration** añade `http://localhost:3000/auth/callback` y la URL de producción a *Redirect URLs* (para el acceso por enlace mágico).

## 3. Google Calendar

1. En [Google Cloud Console](https://console.cloud.google.com) crea un proyecto y activa **Google Calendar API**.
2. *APIs y servicios → Pantalla de consentimiento*: tipo Externo, añade los scopes `calendar.events`, `calendar.readonly`, `userinfo.email`, y el email del negocio como usuario de prueba.
3. *Credenciales → Crear ID de cliente OAuth → Aplicación web*. URIs de redirección autorizadas:
   - `http://localhost:3000/api/google/oauth`
   - `https://TU-DOMINIO/api/google/oauth`
4. Copia `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` al `.env`.
5. En el panel: **Ajustes → Integraciones → Conectar con Google**.

Las notificaciones push (Google → panel al instante) solo funcionan con HTTPS público, es decir, en producción. En local, la sincronización de respaldo (cron cada 15 min o botón *Sincronizar ahora*) sigue funcionando.

## 4. WhatsApp (Meta Cloud API)

1. En [developers.facebook.com](https://developers.facebook.com) crea una app de tipo **Business** y añade el producto **WhatsApp**.
2. En *WhatsApp → Configuración de la API* copia `META_PHONE_NUMBER_ID` y `META_WABA_ID`. Para producción crea un **System User** en Meta Business Suite con permiso `whatsapp_business_messaging` y genera un token permanente → `META_ACCESS_TOKEN`.
3. *Configuración de la app → Básica*: `META_APP_SECRET`.
4. Inventa un `META_VERIFY_TOKEN` y ponlo en el `.env`.
5. *WhatsApp → Configuración → Webhook*: URL `https://TU-DOMINIO/api/whatsapp/webhook`, token de verificación = `META_VERIFY_TOKEN`. Suscríbete al campo **messages**.
6. Crea y envía a aprobación estas **plantillas** (Administrador de WhatsApp → Plantillas de mensajes), idioma **Español (es)**, categoría **Utilidad**:

| Nombre | Cuerpo | Botones (respuesta rápida) |
|---|---|---|
| `recordatorio_24h` | `Hola {{1}}, te recordamos tu cita de {{2}} el {{3}} a las {{4}} en {{5}}. ¿Podrás venir?` | Confirmar · Cambiar · Cancelar |
| `recordatorio_2h` | `Hola {{1}}, hoy a las {{2}} tienes tu cita en {{3}}. ¡Te esperamos!` | — |
| `cita_creada` | `Hola {{1}}, hemos reservado tu cita de {{2}} para el {{3}} a las {{4}} en {{5}}. Si no puedes venir, avísanos con los botones de abajo.` | Confirmar · Cambiar · Cancelar |
| `cita_reprogramada` | `Hola {{1}}, tu cita de {{2}} ha cambiado: ahora es el {{3}} a las {{4}} en {{5}}. Confírmanos que te viene bien.` | Confirmar · Cambiar · Cancelar |
| `cita_cancelada` | `Hola {{1}}, tu cita del {{2}} a las {{3}} en {{4}} ha sido cancelada. Escríbenos si quieres otra fecha.` | — |

> Importante: el orden de las variables debe ser exactamente el de `lib/whatsapp/templates.ts` (`params`). Las plantillas se pueden crear automáticamente con `node scripts/create-templates.mts` una vez configurado `META_ACCESS_TOKEN`.

Mientras las plantillas están en revisión puedes probar con el **número de pruebas** de Meta y hasta 5 destinatarios (Ajustes → Integraciones → *Enviar mensaje de prueba*).

### Probar el webhook en local

```bash
ngrok http 3000
```

Usa la URL de ngrok como webhook en Meta y como `NEXT_PUBLIC_APP_URL` en `.env.local` (para que los enlaces de reprogramación apunten a ngrok).

## 5. Despliegue en Vercel

Producción actual: **https://agenda-citas-nine.vercel.app** (proyecto `agenda-citas` del equipo `pitarch`). El alias `agenda-citas-pitarch.vercel.app` lleva protección SSO de Vercel y no sirve para webhooks.


```bash
vercel link
vercel env add ...      # o pega las variables en el dashboard
vercel --prod
```

El plan Hobby de Vercel solo permite crons diarios, así que `vercel.ts` deja dos crons de respaldo diarios y la cadencia real la marca **pg_cron en Supabase** (`supabase/migrations/0003_pg_cron.sql`): `/api/cron/reminders` cada 5 min y `/api/cron/calendar-sync` cada 15 min, llamando al dominio guardado en Vault (`app_url`) con el `cron_secret`. Si cambias de dominio, actualiza el secreto `app_url` en Vault.

Tras el primer despliegue:
- Actualiza `NEXT_PUBLIC_APP_URL` y `GOOGLE_REDIRECT_URI` con el dominio real.
- Registra el webhook de WhatsApp con la URL de producción.
- Reconecta Google desde Ajustes para que se registre el canal push.

## 6. Cómo funciona

- **Bloqueos** → `lib/blocks.ts`: los huecos bloqueados a mano se guardan en `blocked_slots` (`source = 'manual'`) y se copian a Google Calendar; los eventos de Google llegan como `source = 'google'`.
- **Citas** → `lib/appointments.ts` orquesta: comprueba solapes, guarda, genera historial, encola recordatorios, sincroniza con Google y avisa por WhatsApp.
- **Recordatorios** → tabla `reminders`; el cron reclama los vencidos con `claim_due_reminders()` (bloqueo `FOR UPDATE SKIP LOCKED`, sin duplicados) y envía la plantilla.
- **Respuestas del cliente** → `app/api/whatsapp/webhook`: verifica la firma HMAC, y según el botón confirma, cancela o envía un enlace `/r/<token>` (48 h) para elegir otra hora desde el móvil.
- **Google** → `lib/google/sync.ts`: sincronización incremental con `syncToken`; los eventos del panel se reconocen por `extendedProperties.private.appointmentId`, el resto bloquean huecos.

## Scripts

```bash
pnpm dev         # desarrollo
pnpm build       # build de producción
pnpm typecheck   # tsc --noEmit
pnpm lint        # eslint
```
