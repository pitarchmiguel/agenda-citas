-- =====================================================================
-- Panel de citas: esquema inicial
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type public.appointment_status as enum ('pending', 'confirmed', 'cancelled', 'completed', 'no_show');
create type public.appointment_source as enum ('panel', 'whatsapp', 'google', 'public');
create type public.reminder_status as enum ('pending', 'processing', 'sent', 'failed', 'skipped');
create type public.message_direction as enum ('in', 'out');
create type public.event_type as enum (
  'created', 'confirmed', 'rescheduled', 'cancelled', 'completed', 'no_show', 'reminder_sent', 'note'
);
create type public.event_actor as enum ('staff', 'client', 'system');

-- ---------- Utilidades ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Perfiles de usuario (equipo del negocio) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
begin
  select not exists (select 1 from public.profiles) into first_user;
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    case when first_user then 'owner' else 'staff' end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Ajustes del negocio (fila única) ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  business_name text not null default 'Mi negocio',
  address text,
  phone text,
  timezone text not null default 'Europe/Madrid',
  -- { "1": [["09:00","14:00"],["16:00","20:00"]], "2": [...], ... } (1 = lunes ... 7 = domingo)
  opening_hours jsonb not null default '{
    "1": [["09:00","14:00"],["16:00","20:00"]],
    "2": [["09:00","14:00"],["16:00","20:00"]],
    "3": [["09:00","14:00"],["16:00","20:00"]],
    "4": [["09:00","14:00"],["16:00","20:00"]],
    "5": [["09:00","14:00"],["16:00","20:00"]],
    "6": [],
    "7": []
  }'::jsonb,
  slot_minutes int not null default 15 check (slot_minutes between 5 and 120),
  -- Minutos de antelación de cada recordatorio
  reminder_offsets int[] not null default '{1440,120}',
  remind_only_unconfirmed boolean not null default false,
  send_creation_message boolean not null default true,
  google_calendar_id text not null default 'primary',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------- Servicios ----------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  duration_minutes int not null default 30 check (duration_minutes between 5 and 600),
  price_cents int,
  color text not null default 'teal',
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Clientes ----------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique, -- E.164, p.ej. +34600111222
  email text,
  notes text,
  whatsapp_opt_in boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_full_name_idx on public.clients using gin (to_tsvector('spanish', full_name));
create index clients_phone_idx on public.clients (phone);
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------- Citas ----------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  staff_id uuid references public.profiles(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'pending',
  source public.appointment_source not null default 'panel',
  google_event_id text unique,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_starts_at_idx on public.appointments (starts_at);
create index appointments_client_idx on public.appointments (client_id, starts_at desc);
create index appointments_active_idx on public.appointments (starts_at, ends_at)
  where status in ('pending', 'confirmed');
create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- ---------- Historial de eventos de cita ----------
create table public.appointment_events (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  type public.event_type not null,
  actor public.event_actor not null default 'system',
  actor_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index appointment_events_appointment_idx on public.appointment_events (appointment_id, created_at desc);

-- ---------- Cola de recordatorios ----------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  offset_minutes int not null,
  send_at timestamptz not null,
  status public.reminder_status not null default 'pending',
  wa_message_id text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (appointment_id, offset_minutes)
);
create index reminders_due_idx on public.reminders (send_at) where status = 'pending';

-- Reclama recordatorios vencidos de forma atómica (evita envíos duplicados entre ejecuciones del cron).
create or replace function public.claim_due_reminders(batch_size int default 50)
returns setof public.reminders
language sql security definer set search_path = public as $$
  update public.reminders r
  set status = 'processing'
  where r.id in (
    select id from public.reminders
    where status = 'pending' and send_at <= now()
    order by send_at
    limit batch_size
    for update skip locked
  )
  returning r.*;
$$;

-- ---------- Mensajes de WhatsApp ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  direction public.message_direction not null,
  wa_message_id text unique,
  template_name text,
  body text,
  status text not null default 'sent', -- sent | delivered | read | failed | received
  error text,
  created_at timestamptz not null default now()
);
create index messages_client_idx on public.messages (client_id, created_at desc);
create index messages_wa_id_idx on public.messages (wa_message_id);

-- ---------- Google Calendar ----------
create table public.google_tokens (
  id int primary key default 1 check (id = 1),
  account_email text,
  refresh_token_enc text not null,
  access_token text,
  expires_at timestamptz,
  sync_token text,
  channel_id text,
  resource_id text,
  channel_expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger google_tokens_updated_at before update on public.google_tokens
  for each row execute function public.set_updated_at();

-- Eventos externos de Google que bloquean huecos
create table public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  google_event_id text not null unique,
  title text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  created_at timestamptz not null default now()
);
create index blocked_slots_range_idx on public.blocked_slots (starts_at, ends_at);

-- ---------- Enlaces de reprogramación ----------
create table public.reschedule_tokens (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Vista de estado de conexión (sin secretos) ----------
create view public.google_connection with (security_invoker = false) as
  select account_email, channel_expires_at, updated_at, (sync_token is not null) as synced
  from public.google_tokens;

-- =====================================================================
-- RLS
-- =====================================================================
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.services enable row level security;
alter table public.clients enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_events enable row level security;
alter table public.reminders enable row level security;
alter table public.messages enable row level security;
alter table public.google_tokens enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.reschedule_tokens enable row level security;

create policy "staff read profiles" on public.profiles for select to authenticated using (public.is_staff());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid());

create policy "staff all settings" on public.settings for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all services" on public.services for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all clients" on public.clients for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all appointments" on public.appointments for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all appointment_events" on public.appointment_events for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all reminders" on public.reminders for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all messages" on public.messages for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff read blocked_slots" on public.blocked_slots for select to authenticated using (public.is_staff());
-- google_tokens y reschedule_tokens: solo service role (sin políticas para authenticated).
grant select on public.google_connection to authenticated;

-- =====================================================================
-- Datos de ejemplo
-- =====================================================================
insert into public.services (name, duration_minutes, price_cents, color, sort_order) values
  ('Consulta', 30, 4000, 'teal', 1),
  ('Revisión', 15, 2000, 'blue', 2),
  ('Tratamiento completo', 60, 8000, 'violet', 3);
