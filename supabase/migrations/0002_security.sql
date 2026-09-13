-- Endurecimiento de permisos (recomendaciones del linter de Supabase)

-- Funciones SECURITY DEFINER: solo el service role (crons/webhooks) o triggers internos
revoke execute on function public.claim_due_reminders(int) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_staff() from public, anon; -- authenticated la necesita para RLS

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Estado de conexión con Google sin exponer secretos:
-- permisos por columna + RLS + vista con security_invoker.
drop view if exists public.google_connection;
revoke all on public.google_tokens from anon, authenticated;
grant select (account_email, channel_expires_at, updated_at, sync_token) on public.google_tokens to authenticated;
create policy "staff read google status" on public.google_tokens for select to authenticated using (public.is_staff());

create view public.google_connection with (security_invoker = true) as
  select account_email, channel_expires_at, updated_at, (sync_token is not null) as synced
  from public.google_tokens;
grant select on public.google_connection to authenticated;

-- reschedule_tokens: solo service role (política explícita de denegación documental)
create policy "no client access" on public.reschedule_tokens for select to authenticated using (false);
