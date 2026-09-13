-- Cadencia real de los crons (Vercel Hobby solo permite crons diarios).
-- pg_cron ejecuta la llamada HTTP con pg_net cada pocos minutos.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Secreto del cron guardado en Vault (no aparece en texto plano en cron.job)
select vault.create_secret('<CRON_SECRET>', 'cron_secret', 'Bearer token para /api/cron/* del panel de citas');
select vault.create_secret('https://agenda-citas-nine.vercel.app', 'app_url', 'URL pública del panel de citas');

create or replace function public.call_app_cron(path text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  base_url text;
  secret text;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
  return net.http_get(
    url := base_url || path,
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000
  );
end $$;
revoke execute on function public.call_app_cron(text) from public, anon, authenticated;

select cron.schedule('app-reminders', '*/5 * * * *', $$select public.call_app_cron('/api/cron/reminders')$$);
select cron.schedule('app-calendar-sync', '*/15 * * * *', $$select public.call_app_cron('/api/cron/calendar-sync')$$);
