-- Bloqueos manuales de huecos (además de los que vienen de Google Calendar)
alter table public.blocked_slots alter column google_event_id drop not null;
alter table public.blocked_slots add column source text not null default 'google' check (source in ('google', 'manual'));
alter table public.blocked_slots add column created_by uuid references public.profiles(id) on delete set null;

create policy "staff insert manual blocks" on public.blocked_slots for insert to authenticated
  with check (public.is_staff() and source = 'manual');
create policy "staff update manual blocks" on public.blocked_slots for update to authenticated
  using (public.is_staff() and source = 'manual') with check (public.is_staff() and source = 'manual');
create policy "staff delete manual blocks" on public.blocked_slots for delete to authenticated
  using (public.is_staff() and source = 'manual');
