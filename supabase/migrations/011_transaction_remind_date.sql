-- Fecha completa de recordatorio (YYYY-MM-DD) para recurrentes
alter table public.transactions
  add column if not exists remind_date date;
