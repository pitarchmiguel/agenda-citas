-- Marcas de tiempo de entrega/lectura de los mensajes de WhatsApp
alter table public.messages add column delivered_at timestamptz;
alter table public.messages add column read_at timestamptz;

-- Tiempo real: el panel se actualiza solo cuando cambian estas tablas
alter publication supabase_realtime add table public.appointments;
alter publication supabase_realtime add table public.appointment_events;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.blocked_slots;
alter publication supabase_realtime add table public.clients;
