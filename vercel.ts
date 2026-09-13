import type { VercelConfig } from "@vercel/config/v1";

/**
 * Crons de respaldo (el plan Hobby de Vercel solo permite ejecuciones diarias).
 * La cadencia real (recordatorios cada 5 min, sync de Google cada 15 min) la marca
 * pg_cron en Supabase: ver supabase/migrations/0003_pg_cron.sql.
 */
export const config: VercelConfig = {
  framework: "nextjs",
  crons: [
    { path: "/api/cron/reminders", schedule: "0 6 * * *" },
    { path: "/api/cron/calendar-sync", schedule: "30 6 * * *" },
  ],
};
